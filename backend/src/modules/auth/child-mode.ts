import { Router, type RequestHandler } from "express";
import type { Pool } from "mysql2/promise";
import { denied, unauthenticated } from "./auth-error.js";
import { requireRole, type createAuthMiddleware } from "./auth.middleware.js";
import type { AuthService } from "./auth.service.js";
import {
  ok,
  rows,
  withPatient,
} from "../specialist-workspace/patient-access.js";
import { sensoryProfile } from "../children/sensory.routes.js";

export const requireChildMode: RequestHandler = (req, _res, next) => {
  if (
    !req.auth?.learningChildId ||
    (req.params.childId && req.params.childId !== req.auth.learningChildId)
  )
    throw denied();
  next();
};

export function createChildModeRouter(
  pool: Pool,
  auth: ReturnType<typeof createAuthMiddleware>,
  service: AuthService,
  cookieName: string,
) {
  const router = Router();
  const patient = withPatient(pool);
  router.post(
    "/children/:childId/child-mode",
    auth.requireAuthentication,
    requireRole("PARENT"),
    async (req, res) => {
      const token = await patient(
        req,
        "startChildMode",
        (connection, child, actor) =>
          service.launchChildMode(
            connection,
            auth.sessionToken(req)!,
            child,
            actor,
          ),
      );
      if (!token) throw unauthenticated();
      res.cookie(cookieName, token, { ...auth.cookieOptions, maxAge: 7200000 });
      ok(res, null);
    },
  );
  router.get(
    "/child-mode/me",
    auth.learningAccess(false, false),
    requireChildMode,
    async (req: import("express").Request, res) => {
      req.params.childId = req.auth!.learningChildId!;
      ok(
        res,
        await patient(req, "startChildMode", async (connection, child) => {
          const [profile] = await rows(
            connection,
            "SELECT display_name AS displayName FROM child_profiles WHERE id = ?",
            [child],
          );
          return {
            id: child,
            displayName: profile!.displayName,
            expiresAt: req.auth!.expiresAt,
            ...(await sensoryProfile(connection, child)),
          };
        }),
      );
    },
  );
  router.post("/child-mode/exit", async (req, res) => {
    const token = auth.sessionToken(req);
    if (token && (await service.logout(token, true)))
      res.clearCookie(cookieName, auth.cookieOptions);
    ok(res.set("Cache-Control", "no-store"), null);
  });
  return router;
}
