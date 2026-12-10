import { readSnapshot } from '../../config/database-snapshot.js';
import { loadGuideAggregate } from '../bridges/guide-preview.repository.js';

const published = "g.status = 'published'";
const catalog = `FROM guides AS g
  JOIN lessons AS l ON l.id = g.lesson_id
  JOIN subjects AS s ON s.id = l.subject_id`;

function pageResults(pool, countSql, rowsSql, values, { page, pageSize }) {
  return readSnapshot(pool, async db => {
    const [[{ total }]] = await db.execute(countSql, values);
    const offset = (page - 1) * pageSize;
    if (offset >= total) return { rows: [], total };
    const [rows] = await db.execute(rowsSql, [...values, pageSize, offset]);
    return { rows, total };
  });
}

export function createDiscoveryRepository(pool) {
  return {
    detail(guideId) {
      return readSnapshot(pool, db => loadGuideAggregate(db, guideId, { publishedOnly: true }));
    },

    subjects(pagination) {
      const source = `${catalog} WHERE ${published}`;
      return pageResults(pool,
        `SELECT COUNT(DISTINCT s.id) AS total ${source}`,
        `SELECT CAST(s.id AS CHAR) AS id, s.title, COUNT(*) AS publishedGuideCount
         ${source} GROUP BY s.id, s.title ORDER BY s.title, s.id LIMIT ? OFFSET ?`, [], pagination);
    },

    lessons(subjectId, pagination) {
      const source = `${catalog} WHERE ${published} AND s.id = CAST(? AS UNSIGNED)`;
      return pageResults(pool,
        `SELECT COUNT(DISTINCT l.id) AS total ${source}`,
        `SELECT CAST(l.id AS CHAR) AS id, l.title, COUNT(*) AS publishedGuideCount
         ${source} GROUP BY l.id, l.title ORDER BY l.title, l.id LIMIT ? OFFSET ?`, [subjectId], pagination);
    },

    guides({ keyword, subjectId, lessonId, page, pageSize }) {
      const filters = [published];
      const values = [];
      if (subjectId !== undefined) {
        filters.push('s.id = CAST(? AS UNSIGNED)');
        values.push(subjectId);
      }
      if (lessonId !== undefined) {
        filters.push('l.id = CAST(? AS UNSIGNED)');
        values.push(lessonId);
      }
      if (keyword) {
        const pattern = '%' + keyword.replace(/[!%_]/g, '!$&') + '%';
        const fields = ['g.title', 'g.audience', 'g.scope_note', 'g.primary_title'];
        filters.push(`(${fields.map(field => field + " LIKE ? ESCAPE '!'").join(' OR ')})`);
        values.push(...fields.map(() => pattern));
      }
      const source = `FROM guides AS g JOIN users AS u ON u.id = g.owner_id
        LEFT JOIN lessons AS l ON l.id = g.lesson_id LEFT JOIN subjects AS s ON s.id = l.subject_id
        WHERE ${filters.join(' AND ')}`;
      return pageResults(pool,
        `SELECT COUNT(*) AS total ${source}`,
        `SELECT CAST(g.id AS CHAR) AS id, g.title, g.audience, g.scope_note AS scope,
                CAST(s.id AS CHAR) AS subjectId, s.title AS subjectTitle,
                CAST(l.id AS CHAR) AS lessonId, l.title AS lessonTitle,
                g.primary_title AS primaryTitle, g.primary_edition AS primaryEdition,
                u.display_name AS instructorName, g.updated_at AS updatedAt
         ${source} ORDER BY g.id DESC LIMIT ? OFFSET ?`, values, { page, pageSize });
    }
  };
}
