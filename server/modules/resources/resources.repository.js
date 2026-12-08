import { writeGuideChild } from '../bridges/bridges.repository.js';
import { removeSafely } from './pdf-storage.js';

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

function mutateResource(pool, userId, guideId, id, operation) {
  return writeGuideChild(pool, userId, guideId, async db => {
    const [[row]] = await db.execute(
      `SELECT resource_type AS resourceType, storage_key AS storageKey
       FROM resources WHERE ${byId} FOR UPDATE`, [guideId, id]
    );
    if (!row) return { denial: 404 };
    return operation(db, row);
  });
}

export function createResourcesRepository(pool, storage) {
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

    async findFile(id) {
      const [[row]] = await pool.execute(
        `SELECT CAST(r.id AS CHAR) AS id, CAST(g.id AS CHAR) AS guideId,
                CAST(g.owner_id AS CHAR) AS ownerId, g.status, r.resource_type AS resourceType,
                r.storage_key AS storageKey, r.original_filename AS originalFilename,
                CAST(r.file_size_bytes AS CHAR) AS fileSizeBytes
         FROM resources AS r JOIN guides AS g ON g.id = r.guide_id
         WHERE r.id = CAST(? AS UNSIGNED)`, [id]
      );
      return row;
    },

    async referencesStorageKey(key) {
      const [rows] = await pool.execute('SELECT id FROM resources WHERE storage_key = ?', [key]);
      return rows.length > 0;
    },

    async uploadPdf(userId, guideId, file) {
      let promoted = false;
      let commitAttempted = false;
      try {
        return await writeGuideChild(pool, userId, guideId, async db => {
          const [[row]] = await db.execute(
            `SELECT COUNT(*) AS total FROM resources WHERE ${inGuide}`, [guideId]
          );
          if (row.total >= maxResources) return { denial: 409, reason: 'limit' };
          await storage.promote(file.storageKey);
          promoted = true;
          await db.execute(
            `INSERT INTO resources
             (guide_id, resource_type, title, description, attribution, rights_declaration, resource_role,
              language_note, edition_note, storage_key, original_filename, media_type, file_size_bytes)
             VALUES (CAST(? AS UNSIGNED), 'uploaded_pdf', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'application/pdf', ?)`,
            [guideId, file.title, file.description ?? null, file.attribution, file.rightsDeclaration,
              file.resourceRole, file.languageNote ?? null, file.editionNote ?? null,
              file.storageKey, file.originalFilename, file.fileSizeBytes]
          );
          const [[resource]] = await db.execute(
            `SELECT ${projection} FROM resources WHERE ${inGuide} AND id = LAST_INSERT_ID()`, [guideId]
          );
          return { resource };
        }, () => { commitAttempted = true; });
      } catch (error) {
        if (promoted && !commitAttempted) await removeSafely(storage, 'final', file.storageKey);
        if (promoted && commitAttempted) console.warn('PDF commit outcome uncertain. Reconcile storage during maintenance.');
        throw error;
      }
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
      return mutateResource(pool, userId, guideId, id, async (db, row) => {
        if (row.resourceType === 'uploaded_pdf' && Object.hasOwn(input, 'externalUrl')) {
          return { denial: 409, reason: 'type' };
        }
        const fields = Object.entries(columns).filter(([key]) => Object.hasOwn(input, key));
        await db.execute(
          `UPDATE resources SET ${fields.map(([, column]) => `${column} = ?`).join(', ')} WHERE ${byId}`,
          [...fields.map(([key]) => input[key]), guideId, id]
        );
        return { resource: await detail(db, guideId, id) };
      });
    },

    async remove(userId, guideId, id) {
      const result = await mutateResource(pool, userId, guideId, id, async (db, row) => {
        try {
          // Restrictive foreign keys also protect against concurrent references.
          await db.execute(`DELETE FROM resources WHERE ${byId}`, [guideId, id]);
          return { storageKey: row.storageKey };
        } catch (error) {
          if (error.code === 'ER_ROW_IS_REFERENCED_2') return { denial: 409, reason: 'referenced' };
          throw error;
        }
      });
      if (result.denial) return result;
      if (result.storageKey) await removeSafely(storage, 'final', result.storageKey.toString('latin1'));
      return {};
    }
  };
}
