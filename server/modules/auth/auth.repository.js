export function createAuthRepository(pool) {
  return {
    async findByLoginName(loginName) {
      const [rows] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id, display_name AS displayName, role,
                is_active AS isActive, password_hash AS passwordHash
         FROM users WHERE login_name = ? LIMIT 1`,
        [loginName]
      );
      return rows[0];
    },

    async findById(userId) {
      const [rows] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id, display_name AS displayName, role, is_active AS isActive
         FROM users WHERE id = CAST(? AS UNSIGNED) LIMIT 1`,
        [userId]
      );
      return rows[0];
    },

    async createInitialAdmin({ loginName, displayName, passwordHash }) {
      const connection = await pool.getConnection();
      try {
        // Serialize initial provisioning against other runs targeting the same database.
        const [[lock]] = await connection.execute(
          "SELECT GET_LOCK(SHA2(CONCAT(DATABASE(), ':learning-bridge:initial-admin'), 256), 5) AS acquired"
        );
        if (lock.acquired !== 1) return 'busy';

        const [admins] = await connection.execute("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1");
        if (admins.length) return 'admin_exists';

        const [accounts] = await connection.execute('SELECT 1 FROM users WHERE login_name = ? LIMIT 1', [loginName]);
        if (accounts.length) return 'login_in_use';

        try {
          await connection.execute(
            `INSERT INTO users (login_name, display_name, password_hash, role, is_active, created_at)
             VALUES (?, ?, ?, 'admin', 1, UTC_TIMESTAMP(6))`,
            [loginName, displayName, passwordHash]
          );
        } catch (error) {
          if (error.code === 'ER_DUP_ENTRY') return 'login_in_use';
          throw error;
        }
        return 'created';
      } finally {
        // A destroyed connection releases any advisory lock even if SQL cleanup fails.
        connection.destroy();
      }
    }
  };
}
