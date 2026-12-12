import { readAuthConfig } from "../modules/auth/auth-config.js";
import { Ajv } from "ajv";

const validateEnvironment = new Ajv().compile<{
  NODE_ENV: "development" | "test" | "production";
}>({
  type: "object",
  properties: { NODE_ENV: { enum: ["development", "test", "production"] } },
  required: ["NODE_ENV"],
});

export function readEnv(source: NodeJS.ProcessEnv = process.env) {
  const environment = { NODE_ENV: source.NODE_ENV ?? "development" };
  if (!validateEnvironment(environment)) {
    throw new Error("NODE_ENV must be development, test, or production.");
  }

  const production = environment.NODE_ENV === "production";
  const portValue = source.PORT ?? "3000";
  const port = Number(portValue);
  if (
    !/^\d+$/.test(portValue) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error("PORT must be an integer from 1 to 65535.");
  }

  const frontendUrl =
    source.FRONTEND_URL ?? (production ? "" : "http://localhost:5173");
  const url = URL.parse(frontendUrl);
  if (
    !url ||
    !["http:", "https:"].includes(url.protocol) ||
    (production && url.protocol !== "https:") ||
    ![url.origin, url.origin + "/"].includes(frontendUrl)
  ) {
    throw new Error("FRONTEND_URL must specify one HTTP or HTTPS origin.");
  }

  return {
    mode: environment.NODE_ENV,
    port,
    frontendOrigin: url.origin,
    auth: readAuthConfig(source, {
      production,
      secure: url.protocol === "https:",
    }),
  };
}

export type Environment = ReturnType<typeof readEnv>;
