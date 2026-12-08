export function createResourcesRepository(pool) {
  return {
    async findAuthorizationResource(resourceId) {
      const [rows] = await pool.execute(
        `SELECT CAST(r.id AS CHAR) AS id, CAST(g.id AS CHAR) AS guideId,
                CAST(g.owner_id AS CHAR) AS ownerId, g.status
         FROM resources AS r
         JOIN guides AS g ON g.id = r.guide_id
         WHERE r.id = CAST(? AS UNSIGNED) LIMIT 1`,
        [resourceId]
      );
      return rows[0];
    }
  };
}
