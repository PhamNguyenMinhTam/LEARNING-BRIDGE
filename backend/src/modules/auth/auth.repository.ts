import type { PublicUser } from "@mindora/shared";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";

export interface UserRow extends RowDataPacket, PublicUser {
  passwordHash?: string | null;
}

export const publicFields =
  "CAST(u.id AS CHAR) AS id, u.display_name AS displayName, u.email_normalized AS email, u.role, u.status";

export function publicUser({
  id,
  displayName,
  email,
  role,
  status,
}: PublicUser): PublicUser {
  return { id, displayName, email, role, status };
}

export async function audit(
  connection: PoolConnection,
  actorId: string,
  event:
    "ACCOUNT_REGISTERED" | "AUTH_LOGIN" | "AUTH_LOGOUT" | "AUTH_LOGOUT_ALL",
) {
  await connection.execute(
    "INSERT INTO activity_events (actor_id, channel, event_type, metadata) VALUES (?, 'SECURITY', ?, JSON_OBJECT())",
    [actorId, event],
  );
}
