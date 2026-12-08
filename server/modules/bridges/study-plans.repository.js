import { writeGuideChild } from './bridges.repository.js';
import { readOwnedGuideSnapshot } from './bridge-snapshot.js';
import { listRequirements } from './requirements.repository.js';
import { matchesOrder, maxChildPosition, setPositions } from './guide-order.js';
import { maxStudySteps } from './bridge-validation.js';

const columns = {
  resourceId: 'resource_id', purpose: 'purpose',
  readingInstruction: 'reading_instruction', prerequisiteNote: 'prerequisite_note'
};
const projection = `CAST(id AS CHAR) AS id, CAST(resource_id AS CHAR) AS resourceId, position,
    purpose, reading_instruction AS readingInstruction, prerequisite_note AS prerequisiteNote`;
const inGuide = 'guide_id = CAST(? AS UNSIGNED)';
const byId = `${inGuide} AND id = CAST(? AS UNSIGNED)`;
const qualifyingMapping = `EXISTS (SELECT 1 FROM coverage_mappings AS m
  WHERE m.guide_id = r.guide_id AND m.resource_id = r.id AND m.coverage_level IN ('covered', 'partial'))`;

export async function listSteps(db, guideId) {
  const [rows] = await db.execute(
    `SELECT ${projection} FROM study_steps WHERE ${inGuide} ORDER BY position`, [guideId]
  );
  return rows;
}

async function stepById(db, guideId, id) {
  const [[row]] = await db.execute(`SELECT ${projection} FROM study_steps WHERE ${byId}`, [guideId, id]);
  return row;
}

async function resourceDenial(db, guideId, resourceId) {
  const [[row]] = await db.execute(
    `SELECT ${qualifyingMapping} AS eligible FROM resources AS r
     WHERE r.guide_id = CAST(? AS UNSIGNED) AND r.id = CAST(? AS UNSIGNED) FOR SHARE`,
    [guideId, resourceId]
  );
  if (!row) return { denial: 404 };
  if (!row.eligible) return { denial: 409, reason: 'unmapped' };
  return null;
}

function moveSteps(db, guideId, current, ids) {
  return setPositions(current, ids, (position, id) => db.execute(
    `UPDATE study_steps SET position = ? WHERE ${byId}`, [position, guideId, id]
  ));
}

export function planIssues(requirements, steps, resources) {
  const issues = [];
  for (const row of requirements) {
    const context = { requirementId: row.id };
    if (!['none', 'unresolved'].includes(row.gapStatus)) issues.push({
      code: 'REQUIREMENT_NOT_ASSESSED', message: 'Record an overall gap status.', ...context
    });
    if (!row.overallAssessment?.trim()) issues.push({
      code: 'ASSESSMENT_EXPLANATION_MISSING', message: 'Explain how the resources address the requirement.', ...context
    });
    if (row.gapStatus === 'unresolved' && !row.unresolvedGap?.trim()) issues.push({
      code: 'GAP_EXPLANATION_MISSING', message: 'Explain the remaining gap.', ...context
    });
    if (row.gapStatus === 'none' && row.unresolvedGap?.trim()) issues.push({
      code: 'GAP_STATUS_CONFLICT', message: 'Reconcile the gap status with the remaining-gap text.', ...context
    });
  }
  if (!steps.length) issues.push({ code: 'NO_STUDY_STEPS', message: 'Add an ordered study step.' });
  const byId = new Map(resources.map(row => [row.id, row]));
  for (const step of steps) {
    const row = byId.get(step.resourceId);
    if (row?.eligible) continue;
    issues.push({
      code: row?.mapped ? 'STEP_RESOURCE_NOT_COVERING' : 'STEP_RESOURCE_NOT_MAPPED',
      message: row?.mapped ? 'This step uses a resource assessed only as not covered.'
        : 'This step uses a resource with no mapping.',
      stepId: step.id, resourceId: step.resourceId
    });
  }
  return issues;
}

export function createStudyPlansRepository(pool) {
  return {
    read(actor, guideId, plan = false) {
      return readOwnedGuideSnapshot(pool, actor, guideId, async (db, guide) => {
        const steps = await listSteps(db, guideId);
        if (!plan) return { data: { steps } };
        const requirements = await listRequirements(db, guideId);
        const [rows] = await db.execute(
          `SELECT CAST(r.id AS CHAR) AS id, r.title, r.resource_type AS resourceType,
                  r.resource_role AS resourceRole, ${qualifyingMapping} AS eligible,
                  EXISTS (SELECT 1 FROM coverage_mappings AS m
                    WHERE m.guide_id = r.guide_id AND m.resource_id = r.id) AS mapped
           FROM resources AS r WHERE r.guide_id = CAST(? AS UNSIGNED) ORDER BY r.id`, [guideId]
        );
        const resources = rows.map(({ id, title, resourceType, resourceRole }) =>
          ({ id, title, resourceType, resourceRole }));
        return { data: { guide, requirements, steps, resources, issues: planIssues(requirements, steps, rows) } };
      });
    },

    create(actorId, guideId, input) {
      return writeGuideChild(pool, actorId, guideId, async db => {
        const denial = await resourceDenial(db, guideId, input.resourceId);
        if (denial) return denial;
        const steps = await listSteps(db, guideId);
        if (steps.length >= maxStudySteps) return { denial: 409, reason: 'limit' };
        let position = (steps.at(-1)?.position ?? 0) + 1;
        if (position > maxChildPosition) {
          await moveSteps(db, guideId, steps, steps.map(step => step.id));
          position = steps.length + 1;
        }
        await db.execute(
          `INSERT INTO study_steps (guide_id, resource_id, position, purpose, reading_instruction, prerequisite_note)
           VALUES (CAST(? AS UNSIGNED), CAST(? AS UNSIGNED), ?, ?, ?, ?)`,
          [guideId, input.resourceId, position, input.purpose, input.readingInstruction, input.prerequisiteNote ?? null]
        );
        const [[step]] = await db.execute(
          `SELECT ${projection} FROM study_steps WHERE ${inGuide} AND id = LAST_INSERT_ID()`, [guideId]
        );
        return { data: { step } };
      });
    },

    update(actorId, guideId, id, input) {
      return writeGuideChild(pool, actorId, guideId, async db => {
        const current = await stepById(db, guideId, id);
        if (!current) return { denial: 404 };
        if (input.resourceId !== undefined && input.resourceId !== current.resourceId) {
          const denial = await resourceDenial(db, guideId, input.resourceId);
          if (denial) return denial;
        }
        const fields = Object.entries(columns).filter(([key]) => Object.hasOwn(input, key));
        await db.execute(`UPDATE study_steps SET ${fields.map(([, column]) =>
          column === 'resource_id' ? 'resource_id = CAST(? AS UNSIGNED)' : `${column} = ?`).join(', ')}
          WHERE ${byId}`, [...fields.map(([key]) => input[key]), guideId, id]);
        return { data: { step: await stepById(db, guideId, id) } };
      });
    },

    remove(actorId, guideId, id) {
      return writeGuideChild(pool, actorId, guideId, async db => {
        const [result] = await db.execute(`DELETE FROM study_steps WHERE ${byId}`, [guideId, id]);
        return result.affectedRows ? {} : { denial: 404 };
      });
    },

    reorder(actorId, guideId, ids) {
      return writeGuideChild(pool, actorId, guideId, async db => {
        const current = await listSteps(db, guideId);
        if (!matchesOrder(current, ids)) return { denial: 400, reason: 'order' };
        await moveSteps(db, guideId, current, ids);
        return { data: { steps: await listSteps(db, guideId) } };
      });
    }
  };
}
