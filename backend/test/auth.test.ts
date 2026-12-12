import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { readEnv } from "../src/config/env.js";

const origin = "http://localhost:5173";
const environment = readEnv({ NODE_ENV: "test" });
const api = "/api/v1/auth";

describe("authentication HTTP boundary", () => {
  it("rejects a missing session, an invalid cookie and a child credential", async () => {
    const app = request(createApp(environment));
    await app.get(api + "/me").expect(401);
    await app
      .get(api + "/me")
      .set("Cookie", "mindora_session=invalid")
      .expect(401);
    await app
      .get(api + "/me")
      .set("X-Child-Capability", "synthetic")
      .expect(401);
  });
  it("restricts credentialed CORS and verifies CSRF origin, token and cookie", async () => {
    const app = request(createApp(environment));
    const response = await app
      .get(api + "/csrf")
      .set("Origin", origin)
      .expect(200)
      .expect("Access-Control-Allow-Origin", origin)
      .expect("Access-Control-Allow-Credentials", "true")
      .expect("Cache-Control", "no-store");
    const csrf = response.body.data.csrfToken as string;
    const cookie = (
      response.headers["set-cookie"] as unknown as string[]
    )[0]!.split(";")[0]!;
    const logOut = () => app.post(api + "/logout");
    await app
      .get(api + "/csrf")
      .set("Origin", "http://localhost:5174")
      .expect(403)
      .expect((res) =>
        expect(res.headers["access-control-allow-origin"]).toBeUndefined(),
      );
    await logOut().set("Cookie", cookie).set("Origin", origin).expect(403);
    await logOut()
      .set("Cookie", cookie)
      .set("Origin", origin)
      .set("X-CSRF-Token", "x".repeat(43))
      .expect(403);
    await logOut().set("Cookie", cookie).set("X-CSRF-Token", csrf).expect(403);
    await logOut().set("Origin", origin).set("X-CSRF-Token", csrf).expect(403);
    await logOut()
      .set("Cookie", cookie)
      .set("Origin", origin)
      .set("X-CSRF-Token", csrf)
      .expect(200);
    await logOut()
      .set("Cookie", cookie)
      .set("Origin", origin)
      .set("X-CSRF-Token", csrf)
      .expect(200);
    await app.patch("/api/v1/future").set("Origin", origin).expect(403);
  });
  it("requires HTTPS and a persistent CSRF key in production", async () => {
    expect(() =>
      readEnv({ NODE_ENV: "production", FRONTEND_URL: origin }),
    ).toThrow("FRONTEND_URL");
    expect(() =>
      readEnv({
        NODE_ENV: "production",
        FRONTEND_URL: "https://app.example.test",
      }),
    ).toThrow("AUTH_CSRF_SECRET");
    const production = readEnv({
      NODE_ENV: "production",
      FRONTEND_URL: "https://app.example.test",
      AUTH_CSRF_SECRET: "0123456789abcdef".repeat(4),
    });
    const reply = await request(createApp({ ...production, mode: "test" }))
      .get(api + "/csrf")
      .expect(200);
    expect(reply.headers["set-cookie"]?.[0]).toMatch(
      /^__Host-mindora_csrf=.*; Path=\/;.*; HttpOnly; Secure; SameSite=Strict$/,
    );
  });
  it("rate limits authentication even when callers vary forwarding headers", async () => {
    const app = request(createApp(environment));
    const response = await app.get(api + "/csrf").expect(200);
    const cookie = (
      response.headers["set-cookie"] as unknown as string[]
    )[0]!.split(";")[0]!;
    for (let index = 0; index < 10; index += 1) {
      await app
        .post(api + "/register")
        .set("Origin", origin)
        .set("Cookie", cookie)
        .set("X-CSRF-Token", response.body.data.csrfToken as string)
        .set("X-Forwarded-For", "192.0.2." + index)
        .send({})
        .expect(400);
    }
    await app
      .post(api + "/register")
      .set("Origin", origin)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", response.body.data.csrfToken as string)
      .set("X-Forwarded-For", "192.0.2.60")
      .send({})
      .expect(429)
      .expect("Retry-After", /^\d+$/);
  });
  it("throttles normalized login accounts within the IP budget", async () => {
    const app = request(createApp(environment));
    const response = await app.get(api + "/csrf").expect(200);
    const cookie = (
      response.headers["set-cookie"] as unknown as string[]
    )[0]!.split(";")[0]!;
    const login = (email: string) =>
      app
        .post(api + "/login")
        .set("Origin", origin)
        .set("Cookie", cookie)
        .set("X-CSRF-Token", response.body.data.csrfToken as string)
        .send({ email, password: "synthetic login password" });
    for (let index = 0; index < 20; index += 1) {
      await login(" Demo.Account@Mindora.Invalid ").expect(503);
    }
    await login("demo.account@mindora.invalid").expect(429);
    await login("other.account@mindora.invalid").expect(503);
  });
});
