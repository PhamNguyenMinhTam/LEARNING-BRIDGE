import { writeLockedGuide } from './bridges.repository.js';
import { readGuideSnapshot } from './bridge-snapshot.js';
import { loadGuideAggregate } from './guide-preview.repository.js';
import { validateGuideReadiness } from './guide-readiness.js';

export async function transitionGuide(db, guide, actorId, action, status, {
  reason = null, subjectMatterReview = null, checks = null
} = {}) {
  const [update] = await db.execute(
    'UPDATE guides SET status = ? WHERE id = CAST(? AS UNSIGNED) AND status = ?',
    [status, guide.id, guide.status]
  );
  if (update.affectedRows !== 1) throw new Error('Could not transition the locked guide.');

  await db.execute(
    `INSERT INTO guide_lifecycle_events
     (guide_id, actor_id, action, previous_status, next_status, reason,
      subject_review_performed, subject_reviewer, admin_review_checks, occurred_at)
     VALUES (CAST(? AS UNSIGNED), CAST(? AS UNSIGNED), ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(6))`,
    [guide.id, actorId, action, guide.status, status, reason,
      subjectMatterReview ? Number(subjectMatterReview.performed) : null,
      subjectMatterReview?.reviewer ?? null, checks ? JSON.stringify(checks) : null]
  );
  const [[timestamps]] = await db.execute(
    `SELECT g.updated_at AS updatedAt, e.occurred_at AS occurredAt
     FROM guide_lifecycle_events AS e JOIN guides AS g ON g.id = e.guide_id
     WHERE e.id = LAST_INSERT_ID() AND g.id = CAST(? AS UNSIGNED)`, [guide.id]
  );
  return { guideId: guide.id, action, previousStatus: guide.status, status,
    updatedAt: timestamps.updatedAt, occurredAt: timestamps.occurredAt };
}

export function readGuideHistory(pool, actor, guideId, { page, pageSize }, action) {
  return readGuideSnapshot(pool, actor, guideId, async db => {
    const [rows] = await db.execute(
      `SELECT CAST(e.id AS CHAR) AS id, e.action, e.previous_status AS previousStatus,
              e.next_status AS nextStatus, e.reason, e.occurred_at AS occurredAt,
              e.subject_review_performed AS performed, e.subject_reviewer AS reviewer,
              e.admin_review_checks AS checks, u.display_name AS actorName, u.role AS actorRole
       FROM guide_lifecycle_events AS e JOIN users AS u ON u.id = e.actor_id
       WHERE e.guide_id = CAST(? AS UNSIGNED)
       ORDER BY e.occurred_at, e.id LIMIT ? OFFSET ?`, [guideId, pageSize + 1, (page - 1) * pageSize]
    );
    const events = rows.slice(0, pageSize).map(({ actorName, actorRole, performed, reviewer, checks, ...event }) => ({
      ...event, actor: { displayName: actorName, role: actorRole },
      ...(event.action === 'approve' ? { checks, subjectMatterReview: { performed: performed === 1, reviewer } } : {})
    }));
    return { data: { events, pagination: { page, pageSize, hasNextPage: rows.length > pageSize } } };
  }, action);
}

export function createGuideLifecycleRepository(pool, checkPdf) {
  return {
    submit(actorId, guideId) {
      return writeLockedGuide(pool, actorId, guideId, 'submit', async (db, guide) => {
        // The account and parent locking reads precede the first consistent content read.
        const aggregate = await loadGuideAggregate(db, guideId);
        const readiness = await validateGuideReadiness(aggregate, { checkPdf });
        if (!readiness.contentValid) return { denial: 422, readiness };
        const action = guide.status === 'draft' ? 'submit' : 'resubmit';
        return { data: { ...await transitionGuide(db, guide, actorId, action, 'pending_review'),
          warnings: readiness.warnings } };
      });
    },

    startRevision(actorId, guideId) {
      return writeLockedGuide(pool, actorId, guideId, 'startRevision', async (db, guide) =>
        ({ data: await transitionGuide(db, guide, actorId, 'start_revision', 'draft') }));
    },

    history(actor, guideId, pagination) {
      return readGuideHistory(pool, actor, guideId, pagination);
    }
  };
}
