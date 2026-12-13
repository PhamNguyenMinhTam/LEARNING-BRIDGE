import { createLearningGoalsRouter } from "../learning-goals/learning-goals.routes.js";
import { createNotesRouter } from "../notes/notes.routes.js";
import { createActivitiesRouter } from "../activities/activities.routes.js";
import { recordPatientEvent } from "../activities/activities.repository.js";
import { authorizedProfilesSql } from "./authorized-profiles.js";
import { randomBytes, createHash } from "node:crypto";
import { Router, type Request, type Response } from "express";
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import { Ajv } from "ajv";
import { inTransaction } from "../../database/transaction.js";
import { query } from "../../database/query.js";
import { AuthError } from "../auth/auth-error.js";
import { createChildAccess } from "../auth/child-access.js";
import type { createAuthMiddleware } from "../auth/auth.middleware.js";
import { rateLimit } from "../auth/auth.middleware.js";

const ajv = new Ajv();
const createSchema = {
  type: "object",
  additionalProperties: false,
  required: ["displayName", "guardianDeclaration"],
  properties: {
    displayName: { type: "string", minLength: 1, maxLength: 100 },
    guardianDeclaration: { const: true },
  },
} as const;
const updateSchema = {
  type: "object",
  additionalProperties: false,
  required: ["displayName"],
  properties: { displayName: { type: "string", minLength: 1, maxLength: 100 } },
} as const;
const validCreate = ajv.compile(createSchema);
const validUpdate = ajv.compile(updateSchema);
const id = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[1-9][0-9]{0,19}$/.test(value) &&
  BigInt(value) <= 18446744073709551615n;
const fail = (
  status: number,
  code: ConstructorParameters<typeof AuthError>[1],
  message: string,
) => new AuthError(status, code, message);
const ok = (res: Response, data: unknown, status = 200) =>
  res.status(status).json({ success: true, data, error: null });
export const profile = (r: RowDataPacket) => ({
  id: String(r.id),
  displayName: r.display_name,
  status: r.status,
  createdAt: new Date(r.created_at).toISOString(),
  updatedAt: new Date(r.updated_at).toISOString(),
});
// The schema deliberately uses DECLINED for both closure actions. Only trusted
// security events can distinguish them; absent or conflicting evidence is unknown.
const historyStatus = `CASE WHEN l.status <> 'DECLINED' THEN l.status
  WHEN EXISTS (SELECT 1 FROM activity_events e WHERE e.child_id=l.child_id AND e.target_kind='CHILD_ACCESS_LINK' AND e.target_id=l.id AND e.channel='SECURITY' AND e.event_type='INVITATION_CANCEL')
   AND NOT EXISTS (SELECT 1 FROM activity_events e WHERE e.child_id=l.child_id AND e.target_kind='CHILD_ACCESS_LINK' AND e.target_id=l.id AND e.channel='SECURITY' AND e.event_type='INVITATION_DECLINE') THEN 'CANCELLED'
  WHEN EXISTS (SELECT 1 FROM activity_events e WHERE e.child_id=l.child_id AND e.target_kind='CHILD_ACCESS_LINK' AND e.target_id=l.id AND e.channel='SECURITY' AND e.event_type='INVITATION_DECLINE')
   AND NOT EXISTS (SELECT 1 FROM activity_events e WHERE e.child_id=l.child_id AND e.target_kind='CHILD_ACCESS_LINK' AND e.target_id=l.id AND e.channel='SECURITY' AND e.event_type='INVITATION_CANCEL') THEN 'DECLINED'
  ELSE 'CLOSED_UNSPECIFIED' END`;
const timestamp = (value: unknown) =>
  value == null ? null : new Date(value as string | Date).toISOString();

export function createChildrenRouter(
  pool: Pool,
  middleware: ReturnType<typeof createAuthMiddleware>,
) {
  const router = Router();
  const auth = middleware.requireAuthentication;
  const access = createChildAccess(pool);
  const lockGuardian = async (req: Request, c: PoolConnection) => {
    if (!id(req.params.childId))
      throw fail(404, "CHILD_PROFILE_NOT_FOUND", "Child profile not found.");
    await c.execute("SELECT id FROM child_profiles WHERE id=? FOR UPDATE", [
      req.params.childId,
    ]);
    if (
      !(await access.canAccessChild(
        req.auth!.user.id,
        req.params.childId,
        "guardianAuthority",
        c,
      ))
    )
      throw fail(403, "ACCESS_DENIED", "Guardian access is required.");
  };
  const event = (
    c: PoolConnection,
    actor: string,
    child: string,
    type: string,
    kind: string,
    target: string,
  ) =>
    c.execute(
      "INSERT INTO activity_events (actor_id,child_id,channel,event_type,target_kind,target_id,metadata) VALUES (?,?,'SECURITY',?,?,?,JSON_OBJECT())",
      [actor, child, type, kind, target],
    );
  router.use(auth);
  router.use("/:childId/goals", createLearningGoalsRouter(pool));
  router.use("/:childId/notes", createNotesRouter(pool));
  router.use("/:childId/activities", createActivitiesRouter(pool));
  router.post(
    "/invitations/:invitationId/:decision",
    async (req, res, next) => {
      if (
        !["accept", "decline", "approve", "cancel"].includes(
          req.params.decision,
        )
      )
        return next();
      if (!id(req.params.invitationId))
        throw fail(404, "INVITATION_NOT_FOUND", "Invitation unavailable.");
      const result = await inTransaction(pool, async (c) => {
        const [initial] = await c.execute<RowDataPacket[]>(
          "SELECT child_id FROM child_access_links WHERE id=?",
          [req.params.invitationId],
        );
        if (!initial[0])
          throw fail(404, "INVITATION_NOT_FOUND", "Invitation unavailable.");
        const childId = String(initial[0].child_id);
        await c.execute("SELECT id FROM child_profiles WHERE id=? FOR UPDATE", [
          childId,
        ]);
        const [rows] = await c.execute<RowDataPacket[]>(
          "SELECT *, expires_at <= CURRENT_TIMESTAMP(6) expired FROM child_access_links WHERE id=? FOR UPDATE",
          [req.params.invitationId],
        );
        const link = rows[0]!;
        const decision = req.params.decision;
        if (link.kind !== "SPECIALIST")
          throw fail(404, "INVITATION_NOT_FOUND", "Invitation unavailable.");
        if (decision === "approve" || decision === "cancel") {
          if (
            !(await access.canAccessChild(
              req.auth!.user.id,
              childId,
              "guardianAuthority",
              c,
            ))
          )
            throw fail(403, "ACCESS_DENIED", "Guardian access is required.");
        } else if (
          req.auth!.user.role !== "SPECIALIST" ||
          String(link.user_id) !== req.auth!.user.id
        )
          throw fail(404, "INVITATION_NOT_FOUND", "Invitation unavailable.");
        if (link.status !== "PENDING" || Number(link.expired) === 1)
          throw fail(
            409,
            "INVALID_INVITATION_STATE",
            "Invitation is no longer available.",
          );
        if (
          (decision === "accept" || decision === "approve") &&
          !(await access.canAccessChild(
            String(link.created_by),
            childId,
            "guardianAuthority",
            c,
          ))
        )
          throw fail(
            403,
            "ACCESS_DENIED",
            "Inviting guardian authority is no longer valid.",
          );
        const [eligible] = await c.execute<RowDataPacket[]>(
          "SELECT id FROM users WHERE id=? AND role='SPECIALIST' AND status='ACTIVE' FOR UPDATE",
          [link.user_id],
        );
        if (
          (decision === "accept" || decision === "approve") &&
          !eligible.length
        )
          throw fail(
            409,
            "INVALID_INVITATION_STATE",
            "Recipient is unavailable.",
          );
        if (decision === "accept") {
          if (!link.accepted_at)
            await c.execute(
              "UPDATE child_access_links SET accepted_at=CURRENT_TIMESTAMP(6) WHERE id=?",
              [link.id],
            );
          else return { status: "PENDING", accepted: true };
        } else if (decision === "approve") {
          if (!link.accepted_at)
            throw fail(
              409,
              "INVALID_INVITATION_STATE",
              "Specialist acceptance is required.",
            );
          await c.execute(
            "UPDATE child_access_links SET status='ACTIVE', granted_by=?, granted_at=CURRENT_TIMESTAMP(6),consent_version='guardian-declaration-v1' WHERE id=?",
            [req.auth!.user.id, link.id],
          );
        } else
          await c.execute(
            "UPDATE child_access_links SET status='DECLINED',closed_by=?,closed_at=CURRENT_TIMESTAMP(6) WHERE id=?",
            [req.auth!.user.id, link.id],
          );
        await c.execute(
          "INSERT INTO activity_events (actor_id,child_id,channel,event_type,target_kind,target_id,metadata) VALUES (?,?,'SECURITY',?,'CHILD_ACCESS_LINK',?,JSON_OBJECT())",
          [
            req.auth!.user.id,
            childId,
            "INVITATION_" + decision.toUpperCase(),
            link.id,
          ],
        );
        return {
          status:
            decision === "approve"
              ? "ACTIVE"
              : decision === "accept"
                ? "PENDING"
                : decision === "cancel"
                  ? "CANCELLED"
                  : "DECLINED",
          accepted: decision === "accept",
        };
      });
      return ok(res, result);
    },
  );
  router.get("/", async (req, res) => {
    const specialist = req.auth!.user.role === "SPECIALIST";
    const rows = await query<RowDataPacket[]>(
      pool,
      authorizedProfilesSql + " ORDER BY c.display_name, c.id",
      [req.auth!.user.id, specialist, !specialist],
    );
    return ok(res, rows.map(profile));
  });
  router.post("/", async (req, res) => {
    if (req.auth!.user.role !== "PARENT")
      throw fail(403, "ACCESS_DENIED", "Parent access is required.");
    if (!validCreate(req.body) || !req.body.displayName.trim())
      throw fail(
        400,
        "VALIDATION_ERROR",
        "A guardian declaration and display name are required.",
      );
    const result = await inTransaction(pool, async (c) => {
      const [accounts] = await c.execute<RowDataPacket[]>(
        "SELECT id FROM users WHERE id=? AND role='PARENT' AND status='ACTIVE' FOR UPDATE",
        [req.auth!.user.id],
      );
      if (!accounts.length)
        throw fail(403, "ACCESS_DENIED", "Parent access is required.");
      const [child] = await c.execute(
        "INSERT INTO child_profiles (enrollment_key,enrollment_digest,display_name,created_by) VALUES (?,?,?,?)",
        [
          randomBytes(16),
          createHash("sha256").update(randomBytes(32)).digest(),
          req.body.displayName.trim(),
          req.auth!.user.id,
        ],
      );
      const childId = String((child as { insertId: number }).insertId);
      await c.execute(
        "INSERT INTO child_access_links (child_id,user_id,kind,status,created_by,accepted_at,granted_by,granted_at,consent_version) VALUES (?, ?, 'GUARDIAN','ACTIVE',?,CURRENT_TIMESTAMP(6),?,CURRENT_TIMESTAMP(6),'guardian-declaration-v1')",
        [childId, req.auth!.user.id, req.auth!.user.id, req.auth!.user.id],
      );
      await c.execute(
        "INSERT INTO sensory_profiles (child_id,settings,updated_by) VALUES (?, ?, ?)",
        [
          childId,
          JSON.stringify({
            theme: "botanical",
            backgroundPalette: "neutral",
            contrast: "clear",
            decorationLevel: "low",
            audioVolume: 0,
            motionLevel: "reduced",
            instructionAudio: false,
            mascotVisible: false,
            reducedMotion: true,
          }),
          req.auth!.user.id,
        ],
      );
      await event(
        c,
        req.auth!.user.id,
        childId,
        "CHILD_PROFILE_CREATED",
        "CHILD_PROFILE",
        childId,
      );
      await recordPatientEvent(
        c,
        req.auth!.user.id,
        childId,
        "CHILD_PROFILE_CREATED",
        "CHILD_PROFILE",
        childId,
      );
      const [rows] = await c.execute<RowDataPacket[]>(
        "SELECT * FROM child_profiles WHERE id=?",
        [childId],
      );
      return profile(rows[0]!);
    });
    return ok(res, result, 201);
  });
  router.get("/access-history", async (req, res) => {
    if (req.auth!.user.role !== "SPECIALIST")
      throw fail(403, "ACCESS_DENIED", "Specialist access is required.");
    const rows = await query<RowDataPacket[]>(
      pool,
      `SELECT l.id, ${historyStatus} history_status, l.created_at, l.accepted_at, l.granted_at, l.closed_at FROM child_access_links l WHERE l.user_id=? AND l.kind='SPECIALIST' ORDER BY l.created_at DESC, l.id DESC`,
      [req.auth!.user.id],
    );
    return ok(
      res,
      rows.map((row) => ({
        id: String(row.id),
        status: row.history_status,
        createdAt: timestamp(row.created_at),
        acceptedAt: timestamp(row.accepted_at),
        grantedAt: timestamp(row.granted_at),
        closedAt: timestamp(row.closed_at),
      })),
    );
  });
  router.get("/:childId", async (req, res) => {
    if (
      !id(req.params.childId) ||
      !(await access.canAccessChild(
        req.auth!.user.id,
        req.params.childId,
        "readProfile",
      ))
    )
      throw fail(404, "CHILD_PROFILE_NOT_FOUND", "Child profile not found.");
    const rows = await query<RowDataPacket[]>(
      pool,
      "SELECT * FROM child_profiles WHERE id=?",
      [req.params.childId],
    );
    return ok(res, profile(rows[0]!));
  });
  router.patch("/:childId", async (req, res) => {
    if (!validUpdate(req.body) || !req.body.displayName.trim())
      throw fail(400, "VALIDATION_ERROR", "Enter a valid display name.");
    const result = await inTransaction(pool, async (c) => {
      await lockGuardian(req, c);
      await c.execute("UPDATE child_profiles SET display_name=? WHERE id=?", [
        req.body.displayName.trim(),
        req.params.childId,
      ]);
      await event(
        c,
        req.auth!.user.id,
        req.params.childId,
        "CHILD_PROFILE_UPDATED",
        "CHILD_PROFILE",
        req.params.childId,
      );
      await recordPatientEvent(
        c,
        req.auth!.user.id,
        req.params.childId,
        "CHILD_PROFILE_UPDATED",
        "CHILD_PROFILE",
        req.params.childId,
      );
      const [rows] = await c.execute<RowDataPacket[]>(
        "SELECT * FROM child_profiles WHERE id=?",
        [req.params.childId],
      );
      return profile(rows[0]!);
    });
    return ok(res, result);
  });
  router.post("/:childId/archive", async (req, res) => {
    await inTransaction(pool, async (c) => {
      await lockGuardian(req, c);
      await c.execute(
        "UPDATE child_profiles SET status='ARCHIVED' WHERE id=?",
        [req.params.childId],
      );
      await c.execute(
        "UPDATE learning_sessions SET status='TERMINATED', ended_at=CURRENT_TIMESTAMP(6) WHERE child_id=? AND status IN ('IN_PROGRESS','PAUSED')",
        [req.params.childId],
      );
      await event(
        c,
        req.auth!.user.id,
        req.params.childId,
        "CHILD_PROFILE_ARCHIVED",
        "CHILD_PROFILE",
        req.params.childId,
      );
    });
    return ok(res, null);
  });
  router.post(
    "/:childId/invitations",
    rateLimit(20, (req) => req.auth?.user.id),
    async (req, res) => {
      if (
        !req.body ||
        Object.keys(req.body).length !== 1 ||
        !id(req.body.specialistId)
      )
        throw fail(
          400,
          "VALIDATION_ERROR",
          "A valid Specialist account is required.",
        );
      const result = await inTransaction(pool, async (c) => {
        await lockGuardian(req, c);
        const [users] = await c.execute<RowDataPacket[]>(
          "SELECT id,display_name FROM users WHERE id=? AND role='SPECIALIST' AND status='ACTIVE' FOR UPDATE",
          [req.body.specialistId],
        );
        if (!users[0])
          throw fail(
            404,
            "INVITATION_NOT_FOUND",
            "Specialist account unavailable.",
          );
        const [expired] = await c.execute<RowDataPacket[]>(
          "SELECT id FROM child_access_links WHERE child_id=? AND user_id=? AND status='PENDING' AND expires_at<=CURRENT_TIMESTAMP(6) FOR UPDATE",
          [req.params.childId, req.body.specialistId],
        );
        for (const old of expired) {
          await c.execute(
            "UPDATE child_access_links SET status='EXPIRED', closed_at=CURRENT_TIMESTAMP(6) WHERE id=?",
            [old.id],
          );
          await event(
            c,
            req.auth!.user.id,
            req.params.childId,
            "INVITATION_EXPIRED",
            "CHILD_ACCESS_LINK",
            String(old.id),
          );
        }
        const [existing] = await c.execute<RowDataPacket[]>(
          "SELECT id FROM child_access_links WHERE child_id=? AND user_id=? AND status IN ('PENDING','ACTIVE') FOR UPDATE",
          [req.params.childId, req.body.specialistId],
        );
        if (existing.length)
          throw fail(
            409,
            "RELATIONSHIP_ALREADY_EXISTS",
            "An open relationship already exists.",
          );
        const [invite] = await c.execute(
          "INSERT INTO child_access_links (child_id,user_id,kind,status,created_by,expires_at) VALUES (?,?,'SPECIALIST','PENDING',?,DATE_ADD(CURRENT_TIMESTAMP(6),INTERVAL 7 DAY))",
          [req.params.childId, req.body.specialistId, req.auth!.user.id],
        );
        const invitationId = String((invite as { insertId: number }).insertId);
        await event(
          c,
          req.auth!.user.id,
          req.params.childId,
          "INVITATION_CREATED",
          "CHILD_ACCESS_LINK",
          invitationId,
        );
        return { invitationId, status: "PENDING" };
      });
      return ok(res, result, 201);
    },
  );
  router.get("/invitations/incoming", async (req, res) => {
    if (req.auth!.user.role !== "SPECIALIST")
      throw fail(403, "ACCESS_DENIED", "Specialist access is required.");
    return ok(
      res,
      await query(
        pool,
        "SELECT l.id,c.display_name,l.status,l.created_at,l.expires_at,l.accepted_at FROM child_access_links l JOIN child_profiles c ON c.id=l.child_id WHERE l.user_id=? AND l.kind='SPECIALIST' AND l.status='PENDING' AND l.expires_at>CURRENT_TIMESTAMP(6) AND c.status='ACTIVE' ORDER BY l.created_at DESC,l.id DESC",
        [req.auth!.user.id],
      ),
    );
  });
  router.get("/:childId/access", async (req, res) => {
    if (
      req.auth!.user.role !== "PARENT" ||
      !(await access.canAccessChild(
        req.auth!.user.id,
        req.params.childId,
        "readProfile",
      ))
    )
      throw fail(403, "ACCESS_DENIED", "Guardian access is required.");
    return ok(
      res,
      await query(
        pool,
        `SELECT l.id,l.child_id,l.user_id,u.display_name user_display_name,l.kind,l.status,${historyStatus} history_status,l.created_at,l.accepted_at,l.granted_at,l.closed_at FROM child_access_links l JOIN users u ON u.id=l.user_id WHERE l.child_id=? AND l.kind='SPECIALIST' ORDER BY l.created_at DESC,l.id DESC`,
        [req.params.childId],
      ),
    );
  });
  router.post("/:childId/access/:linkId/revoke", async (req, res) => {
    if (!id(req.params.linkId))
      throw fail(404, "INVITATION_NOT_FOUND", "Relationship unavailable.");
    await inTransaction(pool, async (c) => {
      await lockGuardian(req, c);
      const [result] = await c.execute(
        "UPDATE child_access_links SET status='REVOKED',closed_by=?,closed_at=CURRENT_TIMESTAMP(6) WHERE id=? AND child_id=? AND kind='SPECIALIST' AND status='ACTIVE'",
        [req.auth!.user.id, req.params.linkId, req.params.childId],
      );
      if (!(result as { affectedRows: number }).affectedRows)
        throw fail(
          409,
          "INVALID_INVITATION_STATE",
          "Relationship is not active.",
        );
      await event(
        c,
        req.auth!.user.id,
        req.params.childId,
        "ACCESS_REVOKED",
        "CHILD_ACCESS_LINK",
        req.params.linkId,
      );
    });
    return ok(res, null);
  });
  return router;
}
