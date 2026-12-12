import { once } from "node:events";
import { healthData } from "@mindora/shared";
import { expect, it, vi } from "vitest";
import { createApp } from "../../../backend/src/app";
import { readEnv } from "../../../backend/src/config/env";

it("reads the live Express health response through the frontend client", async () => {
  const app = createApp(readEnv({ NODE_ENV: "test" }));
  const server = app.listen(0, "127.0.0.1");

  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected a local TCP address.");
    }
    vi.stubEnv("VITE_API_BASE_URL", `http://127.0.0.1:${address.port}/api/v1`);
    const { checkHealth } = await import("./health");
    await expect(checkHealth(new AbortController().signal)).resolves.toEqual({
      success: true,
      data: healthData,
      error: null,
    });
  } finally {
    vi.unstubAllEnvs();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
