import { healthData } from "@mindora/shared";
import type { HealthResponse } from "@mindora/shared";
import { Router } from "express";
import type { Response } from "express";

export const apiRouter = Router();

apiRouter.get("/health", (_request, response: Response<HealthResponse>) => {
  response.status(200).json({ success: true, data: healthData, error: null });
});
