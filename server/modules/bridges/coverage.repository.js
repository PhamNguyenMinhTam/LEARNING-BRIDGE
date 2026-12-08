import { writeGuideChild } from './bridges.repository.js';
import { readOwnedGuideSnapshot } from './bridge-snapshot.js';

const pair = `guide_id = CAST(? AS UNSIGNED) AND requirement_id = CAST(? AS UNSIGNED)
  AND resource_id = CAST(? AS UNSIGNED)`;

export async function listMappings(db, guideId) {
  const [rows] = await db.execute(
    `SELECT CAST(m.requirement_id AS CHAR) AS requirementId, CAST(m.resource_id AS CHAR) AS resourceId,
            m.coverage_level AS coverageLevel, m.reading_location AS readingLocation, m.explanation
     FROM coverage_mappings AS m
     JOIN learning_requirements AS lr ON lr.guide_id = m.guide_id AND lr.id = m.requirement_id
     WHERE m.guide_id = CAST(? AS UNSIGNED)
     ORDER BY lr.position, m.resource_id`, [guideId]
  );
  return rows;
}

function editPair(pool, actorId, guideId, requirementId, resourceId, write) {
  return writeGuideChild(pool, actorId, guideId, async db => {
    const [children] = await db.execute(
      `SELECT 1 FROM learning_requirements AS lr
       JOIN resources AS r ON r.guide_id = lr.guide_id
       WHERE lr.guide_id = CAST(? AS UNSIGNED) AND lr.id = CAST(? AS UNSIGNED)
         AND r.id = CAST(? AS UNSIGNED) FOR SHARE`, [guideId, requirementId, resourceId]
    );
    if (!children.length) return { denial: 404 };
    return write(db, [guideId, requirementId, resourceId]);
  });
}

export function createCoverageRepository(pool) {
  return {
    read(actor, guideId, matrix = false) {
      return readOwnedGuideSnapshot(pool, actor, guideId, async (db, guide) => {
        const mappings = await listMappings(db, guideId);
        if (!matrix) return { data: { mappings } };

        const [requirements] = await db.execute(
          `SELECT CAST(id AS CHAR) AS id, position, description FROM learning_requirements
           WHERE guide_id = CAST(? AS UNSIGNED) ORDER BY position`, [guideId]
        );
        const [resources] = await db.execute(
          `SELECT CAST(r.id AS CHAR) AS id, r.title, r.resource_role AS resourceRole,
                  r.resource_type AS resourceType FROM resources AS r
           WHERE r.guide_id = CAST(? AS UNSIGNED) ORDER BY r.id`, [guideId]
        );

        return { data: { guide, requirements, resources, mappings } };
      });
    },

    put(actorId, guideId, requirementId, resourceId, input) {
      return editPair(pool, actorId, guideId, requirementId, resourceId, async (db, ids) => {
        const { coverageLevel, readingLocation, explanation } = input;
        const fields = [coverageLevel, readingLocation, explanation];
        const [[existing]] = await db.execute(
          `SELECT coverage_level AS coverageLevel, reading_location AS readingLocation, explanation
           FROM coverage_mappings WHERE ${pair}`, ids
        );
        const changed = !existing || existing.coverageLevel !== coverageLevel
          || existing.readingLocation !== readingLocation || existing.explanation !== explanation;
        if (!existing) {
          await db.execute(
            `INSERT INTO coverage_mappings
             (guide_id, requirement_id, resource_id, coverage_level, reading_location, explanation)
             VALUES (CAST(? AS UNSIGNED), CAST(? AS UNSIGNED), CAST(? AS UNSIGNED), ?, ?, ?)`,
            [...ids, ...fields]
          );
        } else if (changed) {
          await db.execute(
            `UPDATE coverage_mappings SET coverage_level = ?, reading_location = ?, explanation = ?
             WHERE ${pair}`, [...fields, ...ids]
          );
        }

        return { created: !existing, changed, data: { mapping: { requirementId, resourceId, ...input } } };
      });
    },

    remove(actorId, guideId, requirementId, resourceId) {
      return editPair(pool, actorId, guideId, requirementId, resourceId, async (db, ids) => {
        const [result] = await db.execute(`DELETE FROM coverage_mappings WHERE ${pair}`, ids);
        return { changed: result.affectedRows > 0 };
      });
    }
  };
}
