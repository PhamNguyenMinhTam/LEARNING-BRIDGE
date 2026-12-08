export function createSubjectsRepository(pool) {
  return {
    async list() {
      const [rows] = await pool.execute(
        'SELECT CAST(s.id AS CHAR) AS id, s.title FROM subjects AS s ORDER BY s.title, s.id'
      );
      return rows;
    }
  };
}
