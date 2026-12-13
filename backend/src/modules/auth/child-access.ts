import type { Request, RequestHandler } from "express";
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import { query } from "../../database/query.js";
import { denied, unauthenticated } from "./auth-error.js";

const guardian = { role: "PARENT", kind: "GUARDIAN" } as const;
const specialist = { role: "SPECIALIST", kind: "SPECIALIST" } as const;
const operationRules = {
  readProfile: { guardian: true, specialist: true, archived: true },
  grantSpecialist: { guardian: true, specialist: false, archived: false },
  revokeSpecialist: { guardian: true, specialist: false, archived: false },
  manageSensory: { guardian: true, specialist: true, archived: false },
  startChildMode: { guardian: true, specialist: false, archived: false },
  managePrivateMedia: { guardian: true, specialist: true, archived: false },
  readPrivateMedia: { guardian: true, specialist: true, archived: false },
  guardianAuthority: { guardian: true, specialist: false, archived: false },
  writeEducationalNote: { guardian: true, specialist: true, archived: false },
  specialistAccess: { guardian: false, specialist: true, archived: false },
} as const;

export type ChildOperation = keyof typeof operationRules;
const isId = (value: string) =>
  /^[1-9][0-9]{0,19}$/.test(value) && BigInt(value) <= 18446744073709551615n;

export function createChildAccess(pool: Pool) {
  async function canAccessChild(
    userId: string,
    childId: string,
    operation: ChildOperation,
    connection?: PoolConnection,
  ) {
    if (
      !isId(userId) ||
      !isId(childId) ||
      !Object.hasOwn(operationRules, operation)
    )
      return false;
    const rule = operationRules[operation];
    const sql = `SELECT 1 FROM child_access_links l
      JOIN users u ON u.id = l.user_id
      JOIN child_profiles c ON c.id = l.child_id
      WHERE l.user_id = ? AND l.child_id = ? AND l.status = 'ACTIVE' AND u.status = 'ACTIVE'
        AND l.granted_by IS NOT NULL AND l.accepted_at IS NOT NULL AND l.granted_at IS NOT NULL AND l.consent_version IS NOT NULL
        AND (
          (? AND u.role = ? AND l.kind = ? AND (c.status = 'ACTIVE' OR (? AND c.status = 'ARCHIVED')))
          OR (? AND u.role = ? AND l.kind = ? AND c.status = 'ACTIVE' AND EXISTS (
            SELECT 1 FROM child_access_links g JOIN users grantor ON grantor.id = g.user_id
            WHERE g.user_id = l.granted_by AND g.child_id = l.child_id
              AND grantor.role = 'PARENT' AND g.kind = 'GUARDIAN' AND g.status IN ('ACTIVE','REVOKED')
              AND g.granted_at <= l.granted_at AND (g.closed_at IS NULL OR g.closed_at > l.granted_at)
          ))
        )`;
    const parameters = [
      userId,
      childId,
      rule.guardian,
      guardian.role,
      guardian.kind,
      rule.archived,
      rule.specialist,
      specialist.role,
      specialist.kind,
    ];
    // A writer must first lock the owning child and relevant accounts in the domain transaction.
    const rows = connection
      ? (
          await connection.execute<RowDataPacket[]>(
            sql + " FOR UPDATE",
            parameters,
          )
        )[0]
      : await query<RowDataPacket[]>(pool, sql, parameters);
    return rows.length > 0;
  }

  function requireChildAccess(
    operation: ChildOperation,
    resolveChildId: (
      request: Request,
    ) => string | undefined | Promise<string | undefined>,
  ): RequestHandler {
    return async (request, _response, next) => {
      if (!request.auth) throw unauthenticated();
      const childId = await resolveChildId(request);
      if (
        !childId ||
        !(await canAccessChild(request.auth.user.id, childId, operation))
      )
        throw denied();
      next();
    };
  }
  return {
    canAccessChild,
    requireChildAccess,
    requireGuardianAuthority: (
      resolve: Parameters<typeof requireChildAccess>[1],
    ) => requireChildAccess("guardianAuthority", resolve),
    requireSpecialistAccess: (
      resolve: Parameters<typeof requireChildAccess>[1],
    ) => requireChildAccess("specialistAccess", resolve),
  };
}
