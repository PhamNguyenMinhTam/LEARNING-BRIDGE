import { healthData, readinessData } from "@mindora/shared";
import type { HealthResponse, ReadinessResponse } from "@mindora/shared";
import { Router } from "express";
import type { Response } from "express";

export function createApiRouter(checkDatabase?: () => Promise<void>) {
  const router = Router();
  router.get("/health", (_request, response: Response<HealthResponse>) => {
    response.status(200).json({ success: true, data: healthData, error: null });
  });
  router.get(
    "/ready",
    async (_request, response: Response<ReadinessResponse>) => {
      try {
        if (!checkDatabase) throw new Error("Database is unconfigured.");
        await checkDatabase();
        response
          .status(200)
          .json({ success: true, data: readinessData, error: null });
      } catch {
        response.status(503).json({
          success: false,
          data: null,
          error: {
            code: "DATABASE_UNAVAILABLE",
            message: "Database is unavailable.",
          },
        });
      }
    },
  );
  return router;
}
