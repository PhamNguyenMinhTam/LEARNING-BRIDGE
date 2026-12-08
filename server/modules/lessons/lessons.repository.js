export function createLessonsRepository(pool) {
  return {
    async listForSubject(subjectId) {
      const [rows] = await pool.execute(
        `SELECT CAST(s.id AS CHAR) AS subjectId, s.title AS subjectTitle,
                CAST(l.id AS CHAR) AS lessonId, l.title AS lessonTitle
         FROM subjects AS s LEFT JOIN lessons AS l ON l.subject_id = s.id
         WHERE s.id = CAST(? AS UNSIGNED)
         ORDER BY l.title, l.id`,
        [subjectId]
      );
      if (!rows.length) return null;
      return {
        subject: { id: rows[0].subjectId, title: rows[0].subjectTitle },
        lessons: rows.filter(row => row.lessonId !== null)
          .map(row => ({ id: row.lessonId, subjectId: row.subjectId, title: row.lessonTitle }))
      };
    }
  };
}
