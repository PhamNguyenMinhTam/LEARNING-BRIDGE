import { bridgeAccessDenial, bridgeActorDenial } from './bridge-policy.js';
import {
  deleteRequirement, insertRequirement, listRequirements, reorderRequirements, updateRequirement
} from './requirements.repository.js';

const guideColumns = {
  title: 'title', lessonId: 'lesson_id', audience: 'audience',
  priorKnowledge: 'prior_knowledge', scopeNote: 'scope_note', primaryTitle: 'primary_title',
  primaryCreator: 'primary_creator', primaryEdition: 'primary_edition',
  primarySection: 'primary_section', primaryUrl: 'primary_url'
};
const basicGuideProjection = `CAST(g.id AS CHAR) AS id, CAST(g.owner_id AS CHAR) AS ownerId,
    CAST(g.lesson_id AS CHAR) AS lessonId, g.title, g.status,
    g.created_at AS createdAt, g.updated_at AS updatedAt`;
const detailProjection = `${basicGuideProjection}, g.audience, g.prior_knowledge AS priorKnowledge,
    g.scope_note AS scopeNote, g.primary_title AS primaryTitle, g.primary_creator AS primaryCreator,
    g.primary_edition AS primaryEdition, g.primary_section AS primarySection, g.primary_url AS primaryUrl`;
const byGuideId = 'g.id = CAST(? AS UNSIGNED)';

async function selectGuide(db, guideId, lock = false) {
  const [[guide]] = await db.execute(
    `SELECT CAST(g.id AS CHAR) AS id, CAST(g.owner_id AS CHAR) AS ownerId, g.status
     FROM guides AS g WHERE ${byGuideId}${lock ? ' FOR UPDATE' : ''}`, [guideId]
  );
  return guide;
}

async function selectableLesson(db, lessonId) {
  if (lessonId === undefined || lessonId === null) return true;
  const [rows] = await db.execute(
    'SELECT id FROM lessons WHERE id = CAST(? AS UNSIGNED) FOR SHARE', [lessonId]
  );
  return rows.length === 1;
}

async function writeAsActor(pool, userId, action, write, beforeCommit) {
  const connection = await pool.getConnection();
  let discard = false;
  try {
    await connection.beginTransaction();
    const [[account]] = await connection.execute(
      'SELECT role, is_active AS active FROM users WHERE id = CAST(? AS UNSIGNED) FOR UPDATE', [userId]
    );
    const actor = account?.active === 1 ? { id: userId, role: account.role } : null;
    const denial = bridgeActorDenial(action, actor);
    const result = denial ? { denial } : await write(connection, actor);
    if (result.denial) await connection.rollback();
    else {
      beforeCommit?.();
      await connection.commit();
    }
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    if (discard) connection.destroy();
    else connection.release();
  }
}

export function writeLockedGuide(pool, userId, guideId, action, operation, beforeCommit) {
  return writeAsActor(pool, userId, action, async (connection, actor) => {
    const guide = await selectGuide(connection, guideId, true);
    const denial = bridgeAccessDenial(action, actor, guide);
    if (denial) return { denial };
    return operation(connection, guide);
  }, beforeCommit);
}

function edit(pool, userId, guideId, operation, beforeCommit) {
  return writeLockedGuide(pool, userId, guideId, 'edit', operation, beforeCommit);
}

export function writeGuideChild(pool, userId, guideId, operation, beforeCommit) {
  return edit(pool, userId, guideId, async connection => {
    const result = await operation(connection);
    if (!result.denial && result.changed !== false) {
      await connection.execute(
        'UPDATE guides SET updated_at = UTC_TIMESTAMP(6) WHERE id = CAST(? AS UNSIGNED)', [guideId]
      );
    }
    return result;
  }, beforeCommit);
}

export function createBridgesRepository(pool) {
  return {
    findAuthorizationGuide(guideId) {
      return selectGuide(pool, guideId);
    },

    async list(ownerId, { status, lessonId, page, pageSize }) {
      const filters = ['g.owner_id = CAST(? AS UNSIGNED)'];
      const values = [ownerId];
      if (status !== undefined) {
        filters.push('g.status = ?');
        values.push(status);
      }
      if (lessonId !== undefined) {
        filters.push('g.lesson_id = CAST(? AS UNSIGNED)');
        values.push(lessonId);
      }
      values.push(String(pageSize + 1), String((page - 1) * pageSize));
      const [rows] = await pool.execute(
        `SELECT ${basicGuideProjection} FROM guides AS g WHERE ${filters.join(' AND ')}
         ORDER BY g.updated_at DESC, g.id DESC LIMIT ? OFFSET ?`, values
      );
      return {
        guides: rows.slice(0, pageSize),
        pagination: { page, pageSize, hasNextPage: rows.length > pageSize }
      };
    },

    async detail(actor, guideId) {
      const [[guide]] = await pool.execute(
        `SELECT ${detailProjection} FROM guides AS g
         WHERE ${byGuideId} AND g.owner_id = CAST(? AS UNSIGNED)`, [guideId, actor.id]
      );
      const denial = bridgeAccessDenial('readInternal', actor, guide);
      if (denial) return { denial };
      return { data: { guide, requirements: await listRequirements(pool, guideId) } };
    },

    create(userId, input) {
      return writeAsActor(pool, userId, 'edit', async connection => {
        if (!await selectableLesson(connection, input.lessonId)) return { denial: 400, reason: 'lesson' };
        const fields = Object.entries(guideColumns).filter(([key]) => Object.hasOwn(input, key));
        await connection.execute(
          `INSERT INTO guides (owner_id, status, created_at, updated_at, ${fields.map(([, column]) => column).join(', ')})
           VALUES (CAST(? AS UNSIGNED), 'draft', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
             ${fields.map(() => '?').join(', ')})`, [userId, ...fields.map(([key]) => input[key])]
        );
        const [[guide]] = await connection.execute(
          `SELECT ${detailProjection} FROM guides AS g WHERE g.id = LAST_INSERT_ID()`
        );
        return { data: { guide } };
      });
    },

    update(userId, guideId, input) {
      return edit(pool, userId, guideId, async connection => {
        if (!await selectableLesson(connection, input.lessonId)) return { denial: 400, reason: 'lesson' };
        const fields = Object.entries(guideColumns).filter(([key]) => Object.hasOwn(input, key));
        await connection.execute(
          `UPDATE guides SET ${fields.map(([, column]) => `${column} = ?`).join(', ')},
             updated_at = UTC_TIMESTAMP(6)
           WHERE id = CAST(? AS UNSIGNED)`, [...fields.map(([key]) => input[key]), guideId]
        );
        const [[guide]] = await connection.execute(
          `SELECT ${detailProjection} FROM guides AS g WHERE ${byGuideId}`, [guideId]
        );
        return { data: { guide } };
      });
    },

    insertRequirement(userId, guideId, input) {
      return writeGuideChild(pool, userId, guideId, db => insertRequirement(db, guideId, input));
    },

    updateRequirement(userId, guideId, id, input) {
      return writeGuideChild(pool, userId, guideId, db => updateRequirement(db, guideId, id, input));
    },

    deleteRequirement(userId, guideId, id) {
      return writeGuideChild(pool, userId, guideId, db => deleteRequirement(db, guideId, id));
    },

    reorderRequirements(userId, guideId, ids) {
      return writeGuideChild(pool, userId, guideId, db => reorderRequirements(db, guideId, ids));
    }
  };
}
