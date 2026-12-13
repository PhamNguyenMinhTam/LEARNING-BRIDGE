import { Router } from "express";
import type { Pool } from "mysql2/promise";
import type { SpecialistOverview } from "@mindora/shared";
import { inTransaction } from "../../database/transaction.js";
import {
  requireRole,
  type createAuthMiddleware,
} from "../auth/auth.middleware.js";
import { authorizedProfilesSql } from "../children/authorized-profiles.js";
import { profile } from "../children/children.routes.js";
import { patientActivity } from "../activities/activities.repository.js";
import { ok, rows } from "./patient-access.js";

export function createSpecialistWorkspaceRouter(
  pool: Pool,
  auth: ReturnType<typeof createAuthMiddleware>,
) {
  const router = Router();
  router.use(auth.requireAuthentication, requireRole("SPECIALIST"));
  router.get("/overview", async (req, res) => {
    const actor = req.auth!.user.id;
    const accessParams = [actor, "1", "0"];
    const data = await inTransaction<SpecialistOverview>(
      pool,
      async (connection) => {
        const records = await rows(
          connection,
          `
        SELECT p.*, (SELECT COUNT(*) FROM learning_goals g WHERE g.child_id = p.id AND g.status = 'ACTIVE') AS active_count
        FROM (${authorizedProfilesSql}) p ORDER BY p.display_name, p.id`,
          accessParams,
        );
        const patients = records.map((row) => ({
          ...profile(row),
          activeGoalCount: Number(row.active_count),
        }));
        const [invitations] = await rows(
          connection,
          `
        SELECT COUNT(*) AS total FROM child_access_links l JOIN child_profiles c ON c.id = l.child_id
        WHERE l.user_id = ? AND l.kind = 'SPECIALIST' AND l.status = 'PENDING' AND c.status = 'ACTIVE'
          AND l.expires_at > CURRENT_TIMESTAMP(6)`,
          [actor],
        );
        return {
          patients,
          patientCount: patients.length,
          activeGoalCount: patients.reduce(
            (total, patient) => total + patient.activeGoalCount,
            0,
          ),
          pendingInvitationCount: Number(invitations!.total),
          activity: await patientActivity(
            connection,
            `e.child_id IN (SELECT p.id FROM (${authorizedProfilesSql}) p)`,
            accessParams,
            actor,
          ),
        };
      },
    );
    ok(res, data);
  });
  return router;
}
