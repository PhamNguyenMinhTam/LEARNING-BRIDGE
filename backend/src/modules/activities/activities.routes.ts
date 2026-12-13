import { Router } from "express";
import type { Pool } from "mysql2/promise";
import { ok, withPatient } from "../specialist-workspace/patient-access.js";
import { patientActivity } from "./activities.repository.js";

export function createActivitiesRouter(pool: Pool) {
  const router = Router({ mergeParams: true });
  const patient = withPatient(pool);
  router.get("/", async (req, res) => {
    ok(
      res,
      await patient(req, "readProfile", (connection, child, actor) =>
        patientActivity(connection, "e.child_id = ?", [child], actor),
      ),
    );
  });
  return router;
}
