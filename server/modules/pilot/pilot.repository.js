import { readSnapshot } from '../../config/database-snapshot.js';
import { writeTransaction } from '../../config/database-transaction.js';
import { lockPublishedTarget } from '../bridges/lock-published-target.js';

export const maxExportRows = 2000;
const utcDay = "DATE_FORMAT(e.occurred_at, '%Y-%m-%d')";
const eventCounts = `SUM(e.event_type = 'guide_view') AS guideViews,
  SUM(e.event_type = 'resource_open') AS resourceOpens`;

function filters(input) {
  const clauses = ['e.occurred_at >= ?', 'e.occurred_at < ?'];
  const values = [input.from, input.endExclusive];
  if (input.guideId !== undefined) {
    clauses.push('e.guide_id = CAST(? AS UNSIGNED)');
    values.push(input.guideId);
  }
  if (input.eventType !== undefined) {
    clauses.push('e.event_type = ?');
    values.push(input.eventType);
  }
  return { where: 'WHERE ' + clauses.join(' AND '), values };
}

export function createPilotRepository(pool) {
  return {
    record({ eventType, guideId, resourceId }) {
      return writeTransaction(pool, async db => {
        const denial = await lockPublishedTarget(db, guideId, resourceId);
        if (denial) return { denial };
        await db.execute(
          `INSERT INTO pilot_events (guide_id, resource_id, event_type, occurred_at)
           VALUES (CAST(? AS UNSIGNED), CAST(? AS UNSIGNED), ?, UTC_TIMESTAMP(6))`,
          [guideId, resourceId, eventType]
        );
        return {};
      });
    },

    summary(input) {
      const { where, values } = filters(input);
      const page = [input.pageSize, (input.page - 1) * input.pageSize];
      return readSnapshot(pool, async db => {
        const [daily] = await db.execute(
          `SELECT ${utcDay} AS utcDate, ${eventCounts}
           FROM pilot_events AS e ${where} GROUP BY utcDate ORDER BY utcDate`, values
        );
        const [[{ totalGuides, totalResources }]] = await db.execute(
          `SELECT COUNT(DISTINCT e.guide_id) AS totalGuides, COUNT(DISTINCT e.resource_id) AS totalResources
           FROM pilot_events AS e ${where}`, values
        );
        const [guides] = await db.execute(
          `SELECT CAST(g.id AS CHAR) AS guideId, g.title, g.status, counts.guideViews, counts.resourceOpens
           FROM (SELECT e.guide_id, ${eventCounts} FROM pilot_events AS e ${where}
                 GROUP BY e.guide_id ORDER BY e.guide_id LIMIT ? OFFSET ?) AS counts
           JOIN guides AS g ON g.id = counts.guide_id ORDER BY g.id`, [...values, ...page]
        );
        const [resources] = await db.execute(
          `SELECT CAST(r.guide_id AS CHAR) AS guideId, CAST(r.id AS CHAR) AS resourceId, r.title, counts.resourceOpens
           FROM (SELECT e.guide_id, e.resource_id, COUNT(*) AS resourceOpens
                 FROM pilot_events AS e ${where} AND e.event_type = 'resource_open'
                 GROUP BY e.guide_id, e.resource_id ORDER BY e.guide_id, e.resource_id LIMIT ? OFFSET ?) AS counts
           JOIN resources AS r ON r.guide_id = counts.guide_id AND r.id = counts.resource_id
           ORDER BY r.guide_id, r.id`, [...values, ...page]
        );
        return { daily, guides, resources, totalGuides, totalResources };
      });
    },

    async exportRows(input) {
      const { where, values } = filters(input);
      const [rows] = await pool.execute(
        `SELECT counts.utcDate, counts.eventType, CAST(g.id AS CHAR) AS guideId, g.title AS guideTitle,
                CAST(r.id AS CHAR) AS resourceId, r.title AS resourceTitle, counts.eventCount
         FROM (SELECT ${utcDay} AS utcDate, e.event_type AS eventType, e.guide_id, e.resource_id, COUNT(*) AS eventCount
               FROM pilot_events AS e ${where}
               GROUP BY utcDate, eventType, e.guide_id, e.resource_id
               ORDER BY utcDate, eventType, e.guide_id, e.resource_id LIMIT ?) AS counts
         JOIN guides AS g ON g.id = counts.guide_id
         LEFT JOIN resources AS r ON r.guide_id = counts.guide_id AND r.id = counts.resource_id
         ORDER BY counts.utcDate, counts.eventType, g.id, r.id`, [...values, maxExportRows + 1]
      );
      return rows;
    }
  };
}
