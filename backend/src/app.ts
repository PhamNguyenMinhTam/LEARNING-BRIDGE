import type { Pool } from "mysql2/promise";
import { createAuthMiddleware } from "./modules/auth/auth.middleware.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createAuthService } from "./modules/auth/auth.service.js";
import express from "express";
import helmet from "helmet";
import { configureCors } from "./config/cors.js";
import type { Environment } from "./config/env.js";
import { handleError, notFound } from "./middleware/errors.js";
import { requestContext } from "./middleware/request-context.js";
import { createApiRouter } from "./routes/index.js";

export function createApp(
  environment: Environment,
  checkDatabase?: () => Promise<void>,
  pool?: Pool,
) {
  const app = express();
  const service = pool && createAuthService(pool, environment.auth);
  const auth = createAuthMiddleware(environment, service);

  app.disable("x-powered-by");
  app.use(requestContext(environment.mode !== "test"));
  app.use(helmet());
  app.use(configureCors(environment.frontendOrigin));
  app.use(
    "/api/v1",
    express.json({ limit: "100kb" }),
    auth.protectWrites,
    createApiRouter(checkDatabase),
  );
  app.use("/api/v1/auth", createAuthRouter(environment, auth, service));
  app.use(notFound);
  app.use(handleError);

  return app;
}
