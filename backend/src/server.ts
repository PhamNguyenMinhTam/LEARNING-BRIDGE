import "dotenv/config";
import { createApp } from "./app.js";
import { readEnv } from "./config/env.js";

const environment = readEnv();
createApp(environment).listen(environment.port, "localhost", () => {
  console.info(
    `MINDORA API listening at http://localhost:${environment.port}/api/v1`,
  );
});
