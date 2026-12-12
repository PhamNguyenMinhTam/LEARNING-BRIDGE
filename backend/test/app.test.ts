import { Server } from "node:net";
import { healthData, isHealthResponse } from "@mindora/shared";
import type { ApiError, HealthResponse } from "@mindora/shared";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { readEnv } from "../src/config/env.js";

const origin = "http://localhost:5173";
const environment = readEnv({ NODE_ENV: "test", FRONTEND_URL: origin });

describe("MINDORA API", () => {
  it("imports and creates the application without listening", async () => {
    const listen = vi.spyOn(Server.prototype, "listen");
    try {
      const { createApp } = await import("../src/app.js");
      expect(createApp(environment)).toBeTypeOf("function");
      expect(listen).not.toHaveBeenCalled();
    } finally {
      listen.mockRestore();
    }
  });

  it("returns the shared health response and allows the configured frontend", async () => {
    const { createApp } = await import("../src/app.js");
    const expected = {
      success: true,
      data: healthData,
      error: null,
    } satisfies HealthResponse;
    const response = await request(createApp(environment))
      .get("/api/v1/health")
      .set("Origin", origin)
      .expect(200)
      .expect("Access-Control-Allow-Origin", origin)
      .expect("X-Request-Id", /^[0-9a-f-]{36}$/);
    expect(response.body).toEqual(expected);
    expect(isHealthResponse(response.body)).toBe(true);
  });

  it("returns a standardized 404 for unknown routes", async () => {
    const { createApp } = await import("../src/app.js");
    const expected = {
      success: false,
      data: null,
      error: { code: "NOT_FOUND", message: "Endpoint not found." },
    } satisfies ApiError;
    await request(createApp(environment))
      .get("/api/v1/unknown")
      .expect(404, expected);
  });

  it("returns a safe standardized error for malformed JSON", async () => {
    const { createApp } = await import("../src/app.js");
    const expected = {
      success: false,
      data: null,
      error: {
        code: "INVALID_JSON",
        message: "Request body must contain valid JSON.",
      },
    } satisfies ApiError;
    await request(createApp(environment))
      .post("/api/v1/unknown")
      .type("json")
      .send("{")
      .expect(400, expected);
  });

  it("limits JSON request bodies", async () => {
    const { createApp } = await import("../src/app.js");
    const response = await request(createApp(environment))
      .post("/api/v1/unknown")
      .send({ text: "a".repeat(103_000) })
      .expect(413);
    expect(response.body.error.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("requires an explicit frontend origin in production", () => {
    expect(() => readEnv({ NODE_ENV: "production" })).toThrow("FRONTEND_URL");
  });
});
