import express from "express";
import helmet from "helmet";
import { configureCors } from "./config/cors.js";
import type { Environment } from "./config/env.js";
import { handleError, notFound } from "./middleware/errors.js";
import { requestContext } from "./middleware/request-context.js";
import { apiRouter } from "./routes/index.js";

export function createApp(environment: Environment) {
  const app = express();

  app.disable("x-powered-by");
  app.use(requestContext(environment.mode !== "test"));
  app.use(helmet());
  app.use(configureCors(environment.frontendOrigin));
  app.use("/api/v1", express.json({ limit: "100kb" }), apiRouter);
  app.use(notFound);
  app.use(handleError);

  return app;
}
