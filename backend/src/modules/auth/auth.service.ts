import type {
  LoginRequest,
  PublicUser,
  RegisterRequest,
} from "@mindora/shared";
import { createHash, randomBytes } from "node:crypto";
import type { Pool, PoolConnection, ResultSetHeader } from "mysql2/promise";
import { query } from "../../database/query.js";
import { inTransaction } from "../../database/transaction.js";
import type { AuthConfig } from "./auth-config.js";
import { AuthError } from "./auth-error.js";
import {
  audit,
  publicFields,
  publicUser,
  type UserRow,
} from "./auth.repository.js";
import { hashPassword, passwordVerifier } from "./password.service.js";

export const tokenPattern = /^[\w-]{43}$/;
const digest = (token: string) => createHash("sha256").update(token).digest();

export interface AuthContext {
  user: PublicUser;
  sessionId: string;
  learningChildId?: string;
  expiresAt?: Date;
}

export async function revokeUserSessions(
  connection: PoolConnection,
  userId: string,
) {
  // Call under the users row lock, also held during login.
  await connection.execute(
    "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP(6) WHERE user_id = ? AND revoked_at IS NULL",
    [userId],
  );
}

export function createAuthService(pool: Pool, config: AuthConfig) {
  const verifyPassword = passwordVerifier();
  const eligible = `s.revoked_at IS NULL AND s.expires_at > CURRENT_TIMESTAMP(6)
    AND s.last_active_at > TIMESTAMPADD(SECOND, ?, CURRENT_TIMESTAMP(6)) AND u.status = 'ACTIVE'`;

  return {
    async register(input: RegisterRequest): Promise<PublicUser> {
      const encoded = await hashPassword(input.password);
      try {
        return await inTransaction(pool, async (connection) => {
          await connection.execute(
            "INSERT INTO users (display_name, email_normalized, password_hash, role) VALUES (?, ?, ?, ?)",
            [input.displayName, input.email, encoded, input.role],
          );
          const [rows] = await connection.execute<UserRow[]>(
            `SELECT ${publicFields} FROM users u WHERE u.id = LAST_INSERT_ID()`,
          );
          const user = publicUser(rows[0]!);
          await audit(connection, user.id, "ACCOUNT_REGISTERED");
          return user;
        });
      } catch (error) {
        if ((error as { code?: string }).code === "ER_DUP_ENTRY")
          throw new AuthError(
            409,
            "EMAIL_UNAVAILABLE",
            "This email cannot be used to register.",
          );
        throw error;
      }
    },

    async login(input: LoginRequest, previous?: string) {
      const invalid = () =>
        new AuthError(
          401,
          "INVALID_CREDENTIALS",
          "Email or password is incorrect.",
        );
      const [candidate] = await query<UserRow[]>(
        pool,
        `SELECT ${publicFields}, u.password_hash AS passwordHash FROM users u WHERE u.email_normalized = ?`,
        [input.email],
      );
      if (
        !(await verifyPassword(candidate?.passwordHash, input.password)) ||
        candidate?.status !== "ACTIVE"
      )
        throw invalid();

      const token = randomBytes(32).toString("base64url");
      const user = await inTransaction(pool, async (connection) => {
        const [rows] = await connection.execute<UserRow[]>(
          `SELECT ${publicFields}, u.password_hash AS passwordHash FROM users u WHERE u.id = ? FOR UPDATE`,
          [candidate.id],
        );
        const current = rows[0];
        if (
          current?.status !== "ACTIVE" ||
          current.passwordHash !== candidate.passwordHash
        )
          throw invalid();
        if (previous) {
          // Rotate the credential in the initiating browser, including account switches.
          await connection.execute(
            "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP(6) WHERE token_digest = ? AND revoked_at IS NULL",
            [digest(previous)],
          );
        }
        await connection.execute(
          "INSERT INTO auth_sessions (user_id, token_digest, expires_at) VALUES (?, ?, TIMESTAMPADD(SECOND, ?, CURRENT_TIMESTAMP(6)))",
          [current.id, digest(token), config.absoluteSeconds],
        );
        await audit(connection, current.id, "AUTH_LOGIN");
        return publicUser(current);
      });
      return { token, user };
    },

    async launchChildMode(
      connection: PoolConnection,
      previous: string,
      child: string,
      userId: string,
    ) {
      const token = randomBytes(32).toString("base64url");
      const [result] = await connection.execute<ResultSetHeader>(
        `UPDATE auth_sessions s JOIN users u ON u.id = s.user_id
         SET s.token_digest = ?, s.learning_child_id = ?, s.expires_at = LEAST(s.expires_at, TIMESTAMPADD(HOUR, 2, CURRENT_TIMESTAMP(6)))
         WHERE s.user_id = ? AND s.token_digest = ? AND s.learning_child_id IS NULL AND ${eligible}`,
        [digest(token), child, userId, digest(previous), -config.idleSeconds],
      );
      return result.affectedRows ? token : undefined;
    },

    async resolve(
      token: string,
      learning = false,
      touch = true,
    ): Promise<AuthContext | undefined> {
      const scope = learning
        ? "s.learning_child_id IS NOT NULL"
        : "s.learning_child_id IS NULL";
      const parameters = [digest(token), -config.idleSeconds];
      if (touch) {
        const result = await query<ResultSetHeader>(
          pool,
          `UPDATE auth_sessions s JOIN users u ON u.id = s.user_id
         SET s.last_active_at = GREATEST(s.last_active_at, CURRENT_TIMESTAMP(6)) WHERE s.token_digest = ? AND ${scope} AND ${eligible}`,
          parameters,
        );
        if (!result.affectedRows) return;
      }
      const [row] = await query<
        (UserRow & {
          sessionId: string;
          learningChildId: string | null;
          expiresAt: string;
        })[]
      >(
        pool,
        `SELECT ${publicFields}, CAST(s.id AS CHAR) AS sessionId, CAST(s.learning_child_id AS CHAR) AS learningChildId, UNIX_TIMESTAMP(s.expires_at) * 1000 AS expiresAt
         FROM auth_sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_digest = ? AND ${scope} AND ${eligible}`,
        parameters,
      );
      if (row)
        return {
          user: publicUser(row),
          sessionId: row.sessionId,
          learningChildId: row.learningChildId ?? undefined,
          expiresAt: new Date(Number(row.expiresAt)),
        };
    },

    async logout(token: string, learningOnly = false) {
      const scope = learningOnly ? " AND learning_child_id IS NOT NULL" : "";
      return inTransaction(pool, async (connection) => {
        const [rows] = await connection.execute<UserRow[]>(
          "SELECT CAST(user_id AS CHAR) AS id FROM auth_sessions WHERE token_digest = ?" +
            scope,
          [digest(token)],
        );
        if (!rows[0]) return false;
        await connection.execute(
          "SELECT id FROM users WHERE id = ? FOR UPDATE",
          [rows[0].id],
        );
        const [result] = await connection.execute<ResultSetHeader>(
          "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP(6) WHERE token_digest = ? AND revoked_at IS NULL" +
            scope,
          [digest(token)],
        );
        if (result.affectedRows)
          await audit(connection, rows[0].id, "AUTH_LOGOUT");
        return true;
      });
    },

    async logoutAll(userId: string) {
      await inTransaction(pool, async (connection) => {
        await connection.execute(
          "SELECT id FROM users WHERE id = ? FOR UPDATE",
          [userId],
        );
        await revokeUserSessions(connection, userId);
        await audit(connection, userId, "AUTH_LOGOUT_ALL");
      });
    },
  };
}
export type AuthService = ReturnType<typeof createAuthService>;
