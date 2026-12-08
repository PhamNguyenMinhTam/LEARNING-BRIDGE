import { maxRequirements } from './bridge-validation.js';
import { matchesOrder, maxChildPosition, setPositions } from './guide-order.js';

const columns = {
  description: 'description',
  overallAssessment: 'overall_assessment',
  gapStatus: 'gap_status',
  unresolvedGap: 'unresolved_gap',
  supplementResourceId: 'supplement_resource_id'
};
const projection = `CAST(id AS CHAR) AS id, position, description, overall_assessment AS overallAssessment,
    gap_status AS gapStatus, unresolved_gap AS unresolvedGap,
    CAST(supplement_resource_id AS CHAR) AS supplementResourceId`;

export async function listRequirements(db, guideId) {
  const [rows] = await db.execute(
    `SELECT ${projection} FROM learning_requirements WHERE guide_id = CAST(? AS UNSIGNED)
     ORDER BY position`, [guideId]
  );
  return rows;
}

async function findRequirement(db, guideId, id) {
  const [[row]] = await db.execute(
    `SELECT ${projection} FROM learning_requirements
     WHERE guide_id = CAST(? AS UNSIGNED) AND id = CAST(? AS UNSIGNED)`, [guideId, id]
  );
  return row;
}

function moveRequirements(db, guideId, current, ids) {
  return setPositions(current, ids, (position, id) => db.execute(
    `UPDATE learning_requirements SET position = ?
     WHERE guide_id = CAST(? AS UNSIGNED) AND id = CAST(? AS UNSIGNED)`,
    [position, guideId, id]
  ));
}

async function validateSummary(db, guideId, input, current = {}) {
  if (Object.hasOwn(input, 'gapStatus') || Object.hasOwn(input, 'unresolvedGap')) {
    const { gapStatus, unresolvedGap } = { ...current, ...input };
    const hasGap = Boolean(unresolvedGap?.trim());
    if ((gapStatus === 'none' && hasGap) || (gapStatus === 'unresolved' && !hasGap)) {
      return { denial: 400, reason: 'gapSummary' };
    }
  }
  if (input.supplementResourceId) {
    const [rows] = await db.execute(
      'SELECT id FROM resources WHERE guide_id = CAST(? AS UNSIGNED) AND id = CAST(? AS UNSIGNED) FOR SHARE',
      [guideId, input.supplementResourceId]
    );
    if (!rows.length) return { denial: 404 };
  }
  return null;
}

export async function insertRequirement(db, guideId, input) {
  const denial = await validateSummary(db, guideId, input);
  if (denial) return denial;
  const current = await listRequirements(db, guideId);
  if (current.length >= maxRequirements) return { denial: 409, reason: 'limit' };
  let position = (current.at(-1)?.position ?? 0) + 1;
  if (position > maxChildPosition) {
    await moveRequirements(db, guideId, current, current.map(row => row.id));
    position = current.length + 1;
  }

  await db.execute(
    `INSERT INTO learning_requirements
     (guide_id, position, description, overall_assessment, gap_status, unresolved_gap, supplement_resource_id)
     VALUES (CAST(? AS UNSIGNED), ?, ?, ?, ?, ?, CAST(? AS UNSIGNED))`,
    [guideId, position, input.description, input.overallAssessment ?? null,
      input.gapStatus ?? null, input.unresolvedGap ?? null, input.supplementResourceId ?? null]
  );
  const [[requirement]] = await db.execute(
    `SELECT ${projection} FROM learning_requirements
     WHERE guide_id = CAST(? AS UNSIGNED) AND id = LAST_INSERT_ID()`, [guideId]
  );
  return { data: { requirement } };
}

export async function updateRequirement(db, guideId, id, input) {
  const current = await findRequirement(db, guideId, id);
  if (!current) return { denial: 404 };
  const denial = await validateSummary(db, guideId, input, current);
  if (denial) return denial;

  const fields = Object.entries(columns).filter(([key]) => Object.hasOwn(input, key));
  await db.execute(
    `UPDATE learning_requirements SET ${fields.map(([, column]) =>
      column === 'supplement_resource_id' ? 'supplement_resource_id = CAST(? AS UNSIGNED)' : `${column} = ?`).join(', ')}
     WHERE guide_id = CAST(? AS UNSIGNED) AND id = CAST(? AS UNSIGNED)`,
    [...fields.map(([key]) => input[key]), guideId, id]
  );
  return { data: { requirement: await findRequirement(db, guideId, id) } };
}

export async function deleteRequirement(db, guideId, id) {
  try {
    const [result] = await db.execute(
      'DELETE FROM learning_requirements WHERE guide_id = CAST(? AS UNSIGNED) AND id = CAST(? AS UNSIGNED)',
      [guideId, id]
    );
    return result.affectedRows === 1 ? {} : { denial: 404 };
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2') return { denial: 409, reason: 'referenced' };
    throw error;
  }
}

export async function reorderRequirements(db, guideId, ids) {
  const current = await listRequirements(db, guideId);
  if (!matchesOrder(current, ids)) {
    return { denial: 400, reason: 'order' };
  }
  await moveRequirements(db, guideId, current, ids);
  return { data: { requirements: await listRequirements(db, guideId) } };
}
