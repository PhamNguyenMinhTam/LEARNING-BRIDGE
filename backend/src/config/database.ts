import { readFileSync } from "node:fs";
import type { PoolOptions } from "mysql2/promise";

export function databaseOptions(
  source: NodeJS.ProcessEnv,
  prefix = "DB",
): PoolOptions {
  function required(key: string, fallback?: string) {
    const name = prefix + "_" + key;
    const value = source[name] ?? fallback;
    if (!value?.trim()) throw new Error(name + " is required.");
    return value;
  }

  function integer(key: string, fallback: string, max: number) {
    const value = required(key, fallback);
    if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > max) {
      throw new Error(
        prefix + "_" + key + " must be an integer from 1 to " + max + ".",
      );
    }
    return Number(value);
  }

  const production = source.NODE_ENV === "production";
  const publicKeyFile = source[prefix + "_SERVER_PUBLIC_KEY_FILE"];
  const caFile = source[prefix + "_TLS_CA_FILE"];
  // Read trust material from an explicitly configured local file.
  function readTrustFile(file: string) {
    try {
      return readFileSync(file, "utf8");
    } catch {
      throw new Error(prefix + " trust file could not be read.");
    }
  }
  return {
    host: required("HOST", production ? undefined : "127.0.0.1"),
    port: integer("PORT", "3306", 65535),
    database: required(
      "NAME",
      prefix === "DB" && !production ? "mindora_dev" : undefined,
    ),
    user: required(
      "USER",
      prefix === "DB" && !production ? "mindora_app" : undefined,
    ),
    password: required("PASSWORD"),
    connectionLimit: integer("CONNECTION_LIMIT", "10", 1000),
    connectTimeout: integer("CONNECT_TIMEOUT", "10000", 120000),
    charset: "utf8mb4",
    timezone: "Z",
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
    ...(publicKeyFile && { serverPublicKey: readTrustFile(publicKeyFile) }),
    ...(caFile && {
      ssl: {
        ca: readTrustFile(caFile),
        rejectUnauthorized: true,
        verifyIdentity: true,
      },
    }),
    multipleStatements: false,
  };
}
