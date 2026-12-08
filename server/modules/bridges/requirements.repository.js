import { maxRequirements } from './bridge-validation.js';

const columns = {
  description: 'description',
  overallAssessment: 'overall_assessment',
  gapStatus: 'gap_status',
  unresolvedGap: 'unresolved_gap'
};
const projection = `CAST(id AS CHAR) AS id, position, description, overall_assessment AS overallAssessment,
    gap_status AS gapStatus, unresolved_gap AS unresolvedGap`;
const maxPosition = 4_294_967_295;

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

async function setPositions(db, guideId, current, ids) {
  const occupied = new Set(current.map(row => row.position));
  const assign = (position, id) => db.execute(
    `UPDATE learning_requirements SET position = ?
     WHERE guide_id = CAST(? AS UNSIGNED) AND id = CAST(? AS UNSIGNED)`,
    [position, guideId, id]
  );

  // Find temporary slots outside both occupied positions and the final range.
  let temporary = ids.length + 1;
  for (const id of ids) {
    while (occupied.has(temporary)) temporary++;
    await assign(temporary++, id);
  }
  for (const [index, id] of ids.entries()) await assign(index + 1, id);
}

export async function insertRequirement(db, guideId, input) {
  const current = await listRequirements(db, guideId);
  if (current.length >= maxRequirements) return { denial: 409, reason: 'limit' };
  let position = (current.at(-1)?.position ?? 0) + 1;
  if (position > maxPosition) {
    await setPositions(db, guideId, current, current.map(row => row.id));
    position = current.length + 1;
  }

  await db.execute(
    `INSERT INTO learning_requirements
     (guide_id, position, description, overall_assessment, gap_status, unresolved_gap)
     VALUES (CAST(? AS UNSIGNED), ?, ?, ?, ?, ?)`,
    [guideId, position, input.description, input.overallAssessment ?? null,
      input.gapStatus ?? null, input.unresolvedGap ?? null]
  );
  const [[requirement]] = await db.execute(
    `SELECT ${projection} FROM learning_requirements
     WHERE guide_id = CAST(? AS UNSIGNED) AND id = LAST_INSERT_ID()`, [guideId]
  );
  return { data: { requirement } };
}

export async function updateRequirement(db, guideId, id, input) {
  if (!await findRequirement(db, guideId, id)) return { denial: 404 };

  const fields = Object.entries(columns).filter(([key]) => Object.hasOwn(input, key));
  await db.execute(
    `UPDATE learning_requirements SET ${fields.map(([, column]) => `${column} = ?`).join(', ')}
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
  const currentIds = new Set(current.map(row => row.id));
  if (ids.length !== current.length || new Set(ids).size !== ids.length || !ids.every(id => currentIds.has(id))) {
    return { denial: 400, reason: 'order' };
  }
  await setPositions(db, guideId, current, ids);
  return { data: { requirements: await listRequirements(db, guideId) } };
}
