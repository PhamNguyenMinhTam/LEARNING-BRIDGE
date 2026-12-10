import { readSnapshot } from '../../config/database-snapshot.js';
import { writeTransaction } from '../../config/database-transaction.js';
import { bridgeAccessDenial } from '../bridges/bridge-policy.js';
import { lockGuide } from '../bridges/bridges.repository.js';

const fromFeedback = `FROM feedback AS f
  JOIN guides AS g ON g.id = f.guide_id
  LEFT JOIN resources AS r ON r.guide_id = f.guide_id AND r.id = f.resource_id
  LEFT JOIN users AS u ON u.id = f.resolved_by`;
const fields = `CAST(f.id AS CHAR) AS id, f.category, f.status, f.message,
  CAST(g.id AS CHAR) AS guideId, g.title AS guideTitle, g.status AS guideStatus,
  CAST(f.resource_id AS CHAR) AS resourceId, r.title AS resourceTitle,
  f.created_at AS createdAt, f.resolved_at AS resolvedAt, u.display_name AS resolverName`;

async function detail(db, id) {
  const [[row]] = await db.execute(
    `SELECT ${fields} ${fromFeedback} WHERE f.id = CAST(? AS UNSIGNED)`, [id]
  );
  return row ?? null;
}

export function createFeedbackRepository(pool) {
  return {
    submit(guideId, { category, message, resourceId }) {
      return writeTransaction(pool, async db => {
        const guide = await lockGuide(db, guideId);
        const denial = bridgeAccessDenial('readPublic', null, guide);
        if (denial) return { denial };
        if (resourceId !== null) {
          const [[resource]] = await db.execute(
            'SELECT id FROM resources WHERE guide_id = CAST(? AS UNSIGNED) AND id = CAST(? AS UNSIGNED) FOR SHARE',
            [guideId, resourceId]
          );
          if (!resource) return { denial: 404 };
        }
        await db.execute(
          `INSERT INTO feedback (guide_id, resource_id, category, message, status, created_at)
           VALUES (CAST(? AS UNSIGNED), CAST(? AS UNSIGNED), ?, ?, 'open', UTC_TIMESTAMP(6))`,
          [guideId, resourceId, category, message]
        );
        return {};
      });
    },

    detail(id) {
      return detail(pool, id);
    },

    list({ status, category, guideId, resourceId, page, pageSize }) {
      const filters = ['f.status = ?'];
      const values = [status];
      for (const [value, predicate] of [[category, 'f.category = ?'],
        [guideId, 'f.guide_id = CAST(? AS UNSIGNED)'], [resourceId, 'f.resource_id = CAST(? AS UNSIGNED)']]) {
        if (value !== undefined) {
          filters.push(predicate);
          values.push(value);
        }
      }
      const where = 'WHERE ' + filters.join(' AND ');
      return readSnapshot(pool, async db => {
        const [[{ total }]] = await db.execute(`SELECT COUNT(*) AS total FROM feedback AS f ${where}`, values);
        const offset = (page - 1) * pageSize;
        if (offset >= total) return { rows: [], total };
        const [rows] = await db.execute(
          `SELECT ${fields} ${fromFeedback} ${where} ORDER BY f.created_at DESC, f.id DESC LIMIT ? OFFSET ?`,
          [...values, pageSize, offset]
        );
        return { rows, total };
      });
    },

    resolve(adminId, id) {
      return writeTransaction(pool, async db => {
        const [[account]] = await db.execute(
          'SELECT role, is_active AS active FROM users WHERE id = CAST(? AS UNSIGNED) FOR SHARE', [adminId]
        );
        if (account?.active !== 1) return { denial: 401 };
        if (account.role !== 'admin') return { denial: 403 };
        const [[row]] = await db.execute(
          'SELECT status FROM feedback WHERE id = CAST(? AS UNSIGNED) FOR UPDATE', [id]
        );
        if (!row) return { denial: 404 };
        if (row.status === 'open') {
          await db.execute(
            `UPDATE feedback SET status = 'resolved', resolved_by = CAST(? AS UNSIGNED), resolved_at = UTC_TIMESTAMP(6)
             WHERE id = CAST(? AS UNSIGNED) AND status = 'open'`, [adminId, id]
          );
        }
        return { row: await detail(db, id) };
      });
    }
  };
}
