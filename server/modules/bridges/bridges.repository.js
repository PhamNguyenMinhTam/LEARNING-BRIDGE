export function createBridgesRepository(pool) {
  return {
    async findAuthorizationGuide(guideId) {
      const [rows] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id, CAST(owner_id AS CHAR) AS ownerId, status
         FROM guides WHERE id = CAST(? AS UNSIGNED) LIMIT 1`,
        [guideId]
      );
      return rows[0];
    }
  };
}
