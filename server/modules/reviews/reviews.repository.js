import { readGuideSnapshot } from '../bridges/bridge-snapshot.js';
import { writeLockedGuide } from '../bridges/bridges.repository.js';
import { readGuideHistory, transitionGuide } from '../bridges/guide-lifecycle.repository.js';
import { loadGuideAggregate, toGuidePreview } from '../bridges/guide-preview.repository.js';
import { validateGuideReadiness } from '../bridges/guide-readiness.js';
import { readApproval } from './reviews.validation.js';

const moderation = {
  requestChanges: { action: 'request_changes', status: 'changes_requested' },
  hide: { action: 'hide', status: 'hidden' },
  returnToDraft: { action: 'return_to_draft', status: 'draft' }
};

export function createReviewsRepository(pool, checkPdf) {
  return {
    async list({ status, subjectId, lessonId, page, pageSize }) {
      const filters = ['g.status = ?'];
      const values = [status];
      if (subjectId !== undefined) {
        filters.push('s.id = CAST(? AS UNSIGNED)');
        values.push(subjectId);
      }
      if (lessonId !== undefined) {
        filters.push('l.id = CAST(? AS UNSIGNED)');
        values.push(lessonId);
      }
      const order = status === 'pending_review'
        ? 'submitted.occurred_at IS NULL, submitted.occurred_at, g.id'
        : 'g.updated_at DESC, g.id DESC';
      const [rows] = await pool.execute(
        `SELECT CAST(g.id AS CHAR) AS id, g.title, g.status, g.updated_at AS updatedAt,
                CAST(s.id AS CHAR) AS subjectId, s.title AS subjectTitle,
                CAST(l.id AS CHAR) AS lessonId, l.title AS lessonTitle, u.display_name AS authorName,
                submitted.occurred_at AS submittedAt
         FROM guides AS g JOIN users AS u ON u.id = g.owner_id
         LEFT JOIN lessons AS l ON l.id = g.lesson_id LEFT JOIN subjects AS s ON s.id = l.subject_id
         LEFT JOIN guide_lifecycle_events AS submitted ON submitted.id = (
           SELECT e.id FROM guide_lifecycle_events AS e
           WHERE e.guide_id = g.id AND e.action IN ('submit', 'resubmit')
           ORDER BY e.occurred_at DESC, e.id DESC LIMIT 1
         )
         WHERE ${filters.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`,
        [...values, pageSize + 1, (page - 1) * pageSize]
      );
      const guides = rows.slice(0, pageSize).map(({ subjectId, subjectTitle, lessonId, lessonTitle, authorName, ...row }) => ({
        ...row, subject: subjectId ? { id: subjectId, title: subjectTitle } : null,
        lesson: lessonId ? { id: lessonId, title: lessonTitle } : null,
        author: { displayName: authorName }
      }));
      return { data: { guides, pagination: { page, pageSize, hasNextPage: rows.length > pageSize } } };
    },

    detail(actor, guideId) {
      return readGuideSnapshot(pool, actor, guideId, async (db, _guide, accessDenial) => {
        const aggregate = await loadGuideAggregate(db, guideId);
        const readiness = await validateGuideReadiness(aggregate, { checkPdf });
        const permitted = action => !accessDenial(action);
        return { data: { ...toGuidePreview(aggregate), readiness, actions: {
          approve: permitted('approve') && readiness.contentValid,
          requestChanges: permitted('requestChanges'), hide: permitted('hide'),
          returnToDraft: permitted('returnToDraft')
        } } };
      }, 'readReview');
    },

    history(actor, guideId, pagination) {
      return readGuideHistory(pool, actor, guideId, pagination, 'readReview');
    },

    approve(actorId, guideId, body) {
      return writeLockedGuide(pool, actorId, guideId, 'approve', async (db, guide) => {
        const approval = readApproval(body);
        if (!approval) return { invalidInput: true, denial: 400 };
        const aggregate = await loadGuideAggregate(db, guideId);
        const readiness = await validateGuideReadiness(aggregate, { checkPdf });
        if (!readiness.contentValid) return { denial: 422, readiness };
        return { data: { ...await transitionGuide(db, guide, actorId, 'approve', 'published', approval),
          warnings: readiness.warnings } };
      });
    },

    moderate(actorId, guideId, operation, metadata) {
      const { action, status } = moderation[operation];
      return writeLockedGuide(pool, actorId, guideId, operation, async (db, guide) =>
        ({ data: await transitionGuide(db, guide, actorId, action, status, metadata) }));
    }
  };
}
