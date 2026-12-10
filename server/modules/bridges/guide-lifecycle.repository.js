import { writeOwnedGuide } from './bridges.repository.js';
import { readOwnedGuideSnapshot } from './bridge-snapshot.js';
import { loadGuideAggregate } from './guide-preview.repository.js';
import { validateGuideReadiness } from './guide-readiness.js';

async function transition(db, guide, actorId, action, status) {
  const [update] = await db.execute(
    'UPDATE guides SET status = ? WHERE id = CAST(? AS UNSIGNED) AND status = ?',
    [status, guide.id, guide.status]
  );
  if (update.affectedRows !== 1) throw new Error('Could not transition the locked guide.');

  await db.execute(
    `INSERT INTO guide_lifecycle_events
     (guide_id, actor_id, action, previous_status, next_status, occurred_at)
     VALUES (CAST(? AS UNSIGNED), CAST(? AS UNSIGNED), ?, ?, ?, UTC_TIMESTAMP(6))`,
    [guide.id, actorId, action, guide.status, status]
  );
  const [[timestamps]] = await db.execute(
    `SELECT g.updated_at AS updatedAt, e.occurred_at AS occurredAt
     FROM guide_lifecycle_events AS e JOIN guides AS g ON g.id = e.guide_id
     WHERE e.id = LAST_INSERT_ID() AND g.id = CAST(? AS UNSIGNED)`, [guide.id]
  );
  return { guideId: guide.id, action, previousStatus: guide.status, status,
    updatedAt: timestamps.updatedAt, occurredAt: timestamps.occurredAt };
}

export function createGuideLifecycleRepository(pool, checkPdf) {
  return {
    submit(actorId, guideId) {
      return writeOwnedGuide(pool, actorId, guideId, 'submit', async (db, guide) => {
        // The account and parent locking reads precede the first consistent content read.
        const aggregate = await loadGuideAggregate(db, guideId);
        const readiness = await validateGuideReadiness(aggregate, { checkPdf });
        if (!readiness.contentValid) return { denial: 422, readiness };
        const action = guide.status === 'draft' ? 'submit' : 'resubmit';
        return { data: { ...await transition(db, guide, actorId, action, 'pending_review'),
          warnings: readiness.warnings } };
      });
    },

    startRevision(actorId, guideId) {
      return writeOwnedGuide(pool, actorId, guideId, 'startRevision', async (db, guide) =>
        ({ data: await transition(db, guide, actorId, 'start_revision', 'draft') }));
    },

    history(actor, guideId, { page, pageSize }) {
      return readOwnedGuideSnapshot(pool, actor, guideId, async db => {
        const [rows] = await db.execute(
          `SELECT CAST(e.id AS CHAR) AS id, e.action, e.previous_status AS previousStatus,
                  e.next_status AS nextStatus, e.reason, e.occurred_at AS occurredAt,
                  u.display_name AS actorName, u.role AS actorRole
           FROM guide_lifecycle_events AS e JOIN users AS u ON u.id = e.actor_id
           WHERE e.guide_id = CAST(? AS UNSIGNED)
           ORDER BY e.occurred_at, e.id LIMIT ? OFFSET ?`, [guideId, pageSize + 1, (page - 1) * pageSize]
        );
        const events = rows.slice(0, pageSize).map(({ actorName, actorRole, ...event }) =>
          ({ ...event, actor: { displayName: actorName, role: actorRole } }));
        return { data: { events, pagination: { page, pageSize, hasNextPage: rows.length > pageSize } } };
      });
    }
  };
}
