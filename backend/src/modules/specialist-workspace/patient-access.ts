import type { Request, Response } from "express";
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import { inTransaction } from "../../database/transaction.js";
import { AuthError, denied } from "../auth/auth-error.js";
import {
  createChildAccess,
  type ChildOperation,
} from "../auth/child-access.js";

export function recordId(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^[1-9][0-9]{0,19}$/.test(value) ||
    BigInt(value) > 18446744073709551615n
  )
    throw missing();
  return value;
}

export const invalid = (message: string) =>
  new AuthError(400, "VALIDATION_ERROR", message);
export const missing = () =>
  new AuthError(404, "NOT_FOUND", "Record not found.");
export const ok = (res: Response, data: unknown, status = 200) =>
  res.status(status).json({ success: true, data, error: null });
export const iso = (value: string | Date) => new Date(value).toISOString();

export async function rows(
  connection: PoolConnection,
  sql: string,
  parameters: string[] = [],
) {
  const [result] = await connection.execute<RowDataPacket[]>(sql, parameters);
  return result;
}

export function withPatient(pool: Pool) {
  const access = createChildAccess(pool);
  return async function <T>(
    req: Request,
    operation: ChildOperation,
    run: (
      connection: PoolConnection,
      childId: string,
      actor: string,
    ) => Promise<T>,
  ) {
    const child = recordId(req.params.childId);
    const actor = req.auth!.user.id;
    return inTransaction(pool, async (connection) => {
      // Use the same child-first lock as guardian approval and revocation.
      await rows(
        connection,
        "SELECT id FROM child_profiles WHERE id = ? FOR UPDATE",
        [child],
      );
      if (req.auth?.learningChildId && req.auth.learningChildId !== child)
        throw denied();
      if (!(await access.canAccessChild(actor, child, operation, connection))) {
        if (req.auth?.learningChildId)
          throw new AuthError(
            401,
            "CHILD_MODE_REQUIRED",
            "Learning access has ended.",
          );
        throw denied();
      }
      if (req.auth?.learningChildId) {
        const [session] = await rows(
          connection,
          "SELECT id FROM auth_sessions WHERE id = ? AND learning_child_id = ? AND revoked_at IS NULL AND expires_at > CURRENT_TIMESTAMP(6) FOR UPDATE",
          [req.auth.sessionId, child],
        );
        if (!session)
          throw new AuthError(
            401,
            "CHILD_MODE_REQUIRED",
            "Learning access has ended.",
          );
      }
      return run(connection, child, actor);
    });
  };
}
