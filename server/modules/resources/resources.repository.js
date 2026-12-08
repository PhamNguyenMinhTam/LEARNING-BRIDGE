import { writeGuideChild } from '../bridges/bridges.repository.js';

const maxResources = 50;
const columns = {
  title: 'title', description: 'description', externalUrl: 'external_url',
  attribution: 'attribution', rightsDeclaration: 'rights_declaration', resourceRole: 'resource_role',
  languageNote: 'language_note', editionNote: 'edition_note'
};
const projection = `CAST(id AS CHAR) AS id, CAST(guide_id AS CHAR) AS guideId, title,
    description, external_url AS externalUrl, attribution, rights_declaration AS rightsDeclaration,
    resource_role AS resourceRole, resource_type AS resourceType, language_note AS languageNote,
    edition_note AS editionNote`;
const inGuide = 'guide_id = CAST(? AS UNSIGNED)';
const byId = `${inGuide} AND id = CAST(? AS UNSIGNED)`;

async function detail(db, guideId, id) {
  const [[row]] = await db.execute(
    `SELECT ${projection} FROM resources WHERE ${byId}`, [guideId, id]
  );
  return row;
}

function mutateLink(pool, userId, guideId, id, operation) {
  return writeGuideChild(pool, userId, guideId, async db => {
    const [[row]] = await db.execute(
      `SELECT resource_type AS resourceType FROM resources WHERE ${byId} FOR UPDATE`, [guideId, id]
    );
    if (!row) return { denial: 404 };
    if (row.resourceType !== 'external_url') return { denial: 409, reason: 'type' };
    return operation(db);
  });
}

export function createResourcesRepository(pool) {
  return {
    async findAuthorizationResource(resourceId) {
      const [rows] = await pool.execute(
        `SELECT CAST(r.id AS CHAR) AS id, CAST(g.id AS CHAR) AS guideId,
                CAST(g.owner_id AS CHAR) AS ownerId, g.status
         FROM resources AS r
         JOIN guides AS g ON g.id = r.guide_id
         WHERE r.id = CAST(? AS UNSIGNED) LIMIT 1`,
        [resourceId]
      );
      return rows[0];
    },

    async list(guideId) {
      const [rows] = await pool.execute(
        `SELECT ${projection} FROM resources WHERE ${inGuide} ORDER BY resources.id`, [guideId]
      );
      return rows;
    },

    detail(guideId, id) {
      return detail(pool, guideId, id);
    },

    create(userId, guideId, input) {
      return writeGuideChild(pool, userId, guideId, async db => {
        const [[row]] = await db.execute(
          `SELECT COUNT(*) AS total FROM resources WHERE ${inGuide}`, [guideId]
        );
        if (row.total >= maxResources) return { denial: 409, reason: 'limit' };
        const fields = Object.entries(columns).filter(([key]) => Object.hasOwn(input, key));
        await db.execute(
          `INSERT INTO resources (guide_id, resource_type, ${fields.map(([, column]) => column).join(', ')})
           VALUES (CAST(? AS UNSIGNED), 'external_url', ${fields.map(() => '?').join(', ')})`,
          [guideId, ...fields.map(([key]) => input[key])]
        );
        const [[resource]] = await db.execute(
          `SELECT ${projection} FROM resources WHERE ${inGuide} AND id = LAST_INSERT_ID()`, [guideId]
        );
        return { resource };
      });
    },

    update(userId, guideId, id, input) {
      return mutateLink(pool, userId, guideId, id, async db => {
        const fields = Object.entries(columns).filter(([key]) => Object.hasOwn(input, key));
        await db.execute(
          `UPDATE resources SET ${fields.map(([, column]) => `${column} = ?`).join(', ')} WHERE ${byId}`,
          [...fields.map(([key]) => input[key]), guideId, id]
        );
        return { resource: await detail(db, guideId, id) };
      });
    },

    remove(userId, guideId, id) {
      return mutateLink(pool, userId, guideId, id, async db => {
        try {
          // Restrictive foreign keys also protect against concurrent references.
          await db.execute(`DELETE FROM resources WHERE ${byId}`, [guideId, id]);
          return {};
        } catch (error) {
          if (error.code === 'ER_ROW_IS_REFERENCED_2') return { denial: 409, reason: 'referenced' };
          throw error;
        }
      });
    }
  };
}
