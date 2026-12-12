import type {
  Connection,
  ResultSetHeader,
  RowDataPacket,
} from "mysql2/promise";
import { passwordRules } from "@mindora/shared";
import { hashPassword } from "../modules/auth/password.service.js";
import { verifyTarget, withDatabaseLock } from "./admin.js";

const demoAccounts = [
  ["parent.one", "Riley Example", "PARENT"],
  ["parent.two", "Morgan Example", "PARENT"],
  ["specialist.one", "Casey Example", "SPECIALIST"],
  ["specialist.two", "Avery Example", "SPECIALIST"],
] as const;

export async function enableDemoAuth(
  connection: Connection,
  database: string,
  password: string | undefined,
) {
  await verifyTarget(connection, database, process.env.NODE_ENV);
  const length = password ? [...password].length : 0;
  if (
    !password ||
    length < passwordRules.minLength ||
    length > passwordRules.maxLength
  )
    throw new Error(
      "Set DEMO_AUTH_PASSWORD locally to a synthetic password of 15–128 characters.",
    );

  await withDatabaseLock(connection, database + ":migrations", async () => {
    await connection.beginTransaction();
    try {
      for (const [local, name, role] of demoAccounts) {
        const email = "demo." + local + "@mindora.invalid";
        const [rows] = await connection.execute<RowDataPacket[]>(
          `SELECT u.id, u.status, u.password_hash IS NULL AS uninitialized
           FROM users u WHERE u.email_normalized = ? AND u.display_name = ? AND u.role = ?
           AND EXISTS (SELECT 1 FROM child_access_links l WHERE l.user_id = u.id) FOR UPDATE`,
          [email, name, role],
        );
        const account = rows[0];
        if (!account)
          throw new Error(
            "Run db:seed:demo before enabling demo authentication.",
          );
        if (account.status !== "DISABLED" || !account.uninitialized) continue;
        await connection.execute<ResultSetHeader>(
          "UPDATE users SET password_hash = ?, status = 'ACTIVE' WHERE id = ?",
          [await hashPassword(password), account.id],
        );
      }
      const [admin] = await connection.execute<RowDataPacket[]>(
        "SELECT 1 FROM users WHERE email_normalized = 'demo.admin@mindora.invalid' FOR UPDATE",
      );
      if (!admin.length) {
        await connection.execute(
          "INSERT INTO users (display_name, email_normalized, role, password_hash) VALUES ('Jordan Example', 'demo.admin@mindora.invalid', 'ADMIN', ?)",
          [await hashPassword(password)],
        );
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  });
}
