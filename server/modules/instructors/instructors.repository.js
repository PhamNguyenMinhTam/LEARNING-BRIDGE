const projection = `CAST(u.id AS CHAR) AS id, u.login_name AS loginName,
    u.display_name AS displayName, u.is_active AS active, u.created_at AS createdAt`;
const instructor = "u.role = 'instructor'";
const instructorById = `SELECT ${projection}
  FROM users AS u WHERE u.id = CAST(? AS UNSIGNED) AND ${instructor}`;

async function writeAsActiveAdmin(pool, adminId, write) {
  const connection = await pool.getConnection();
  let discard = false;
  try {
    await connection.beginTransaction();
    const [actors] = await connection.execute(
      "SELECT id FROM users WHERE id = CAST(? AS UNSIGNED) AND role = 'admin' AND is_active = 1 FOR UPDATE",
      [adminId]
    );
    const result = actors.length ? await write(connection) : { status: 'unauthenticated' };
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      // A connection with an uncertain transaction state must not be reused.
      discard = true;
    }
    throw error;
  } finally {
    if (discard) connection.destroy();
    else connection.release();
  }
}

export function createInstructorsRepository(pool) {
  return {
    async list({ page, pageSize, search, active }) {
      const filters = [instructor];
      const parameters = [];

      if (search) {
        const pattern = `%${search.replace(/[!%_]/g, '!$&')}%`;
        filters.push("(u.display_name LIKE ? ESCAPE '!' OR u.login_name LIKE ? ESCAPE '!')");
        parameters.push(pattern, pattern);
      }
      if (active !== undefined) {
        filters.push('u.is_active = ?');
        parameters.push(Number(active));
      }

      parameters.push(String(pageSize + 1), String((page - 1) * pageSize));
      const [rows] = await pool.execute(
        `SELECT ${projection} FROM users AS u WHERE ${filters.join(' AND ')}
         ORDER BY u.display_name, u.id LIMIT ? OFFSET ?`,
        parameters
      );
      return rows;
    },

    async findById(id) {
      const [rows] = await pool.execute(instructorById, [id]);
      return rows[0];
    },

    create(adminId, { loginName, displayName, passwordHash }) {
      return writeAsActiveAdmin(pool, adminId, async connection => {
        await connection.execute(
          `INSERT INTO users (login_name, display_name, password_hash, role, is_active, created_at)
           VALUES (?, ?, ?, 'instructor', 1, UTC_TIMESTAMP(6))`,
          [loginName, displayName, passwordHash]
        );
        const [[row]] = await connection.execute(
          `SELECT ${projection} FROM users AS u WHERE u.id = LAST_INSERT_ID() AND ${instructor}`
        );
        if (!row) throw new Error('Inserted instructor record was unavailable.');
        return { status: 'ok', row };
      });
    },

    update(adminId, id, { displayName, active }) {
      return writeAsActiveAdmin(pool, adminId, async connection => {
        const [[row]] = await connection.execute(`${instructorById} FOR UPDATE`, [id]);
        if (!row) return { status: 'not_found' };

        if (displayName !== undefined && displayName !== row.displayName) {
          await connection.execute(
            "UPDATE users SET display_name = ? WHERE id = CAST(? AS UNSIGNED) AND role = 'instructor'",
            [displayName, id]
          );
          row.displayName = displayName;
        }

        if (active !== undefined && Number(active) !== row.active) {
          await connection.execute(
            "UPDATE users SET is_active = ? WHERE id = CAST(? AS UNSIGNED) AND role = 'instructor'",
            [Number(active), id]
          );
          row.active = Number(active);
        }

        return { status: 'ok', row };
      });
    }
  };
}
