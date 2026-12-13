import { createChildModeRouter } from "./modules/auth/child-mode.js";
import { createSensoryRouter } from "./modules/children/sensory.routes.js";
import { createLessonStudioRouter } from "./modules/lessons/lesson-studio.routes.js";
import { createMediaRouter } from "./modules/media/media.routes.js";
import { createMatchingRouter } from "./modules/matching/matching.routes.js";
import type { Pool } from "mysql2/promise";
import { createAuthMiddleware } from "./modules/auth/auth.middleware.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createAuthService } from "./modules/auth/auth.service.js";
import { createSpecialistWorkspaceRouter } from "./modules/specialist-workspace/specialist-workspace.routes.js";
import express from "express";
import helmet from "helmet";
import { configureCors } from "./config/cors.js";
import type { Environment } from "./config/env.js";
import { handleError, notFound } from "./middleware/errors.js";
import { requestContext } from "./middleware/request-context.js";
import { createApiRouter } from "./routes/index.js";
import { createChildrenRouter } from "./modules/children/children.routes.js";
import { createLearningJourneyRouter } from "./modules/children/learning-journey.routes.js";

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
  if (pool)
    app.use(
      "/api/v1",
      createChildModeRouter(pool, auth, service!, environment.auth.cookieName),
      createSensoryRouter(pool, auth),
      createMediaRouter(pool, auth),
      createLessonStudioRouter(pool, auth),
      createMatchingRouter(pool, auth, environment.mode !== "production"),
      createLearningJourneyRouter(pool, auth),
    );
  app.use("/api/v1/auth", createAuthRouter(environment, auth, service));
  if (pool)
    app.use(
      "/api/v1/children",
      auth.protectWrites,
      createChildrenRouter(pool, auth),
    );
  if (pool)
    app.use("/api/v1/specialist", createSpecialistWorkspaceRouter(pool, auth));
  app.use(notFound);
  app.use(handleError);

  return app;
}
