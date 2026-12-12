import { createHash, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import express from "express";
import type { Pool, RowDataPacket } from "mysql2/promise";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { databaseOptions } from "../src/config/database.js";
import { readEnv } from "../src/config/env.js";
import { verifyTarget } from "../src/database/admin.js";
import { createDatabasePool } from "../src/database/pool.js";
import { query } from "../src/database/query.js";
import { inTransaction } from "../src/database/transaction.js";
import { handleError } from "../src/middleware/errors.js";
import {
  createAuthMiddleware,
  requireRole,
} from "../src/modules/auth/auth.middleware.js";
import { createAuthService } from "../src/modules/auth/auth.service.js";
import { createChildAccess } from "../src/modules/auth/child-access.js";
import { requireChildMode } from "../src/modules/auth/child-mode.js";
import { hashPassword } from "../src/modules/auth/password.service.js";

const enabled = process.env.RUN_AUTH_DB_TESTS === "1";
const environment = readEnv({ NODE_ENV: "test" });
const mount = "/api/v1/auth";
const namespace = "auth-test-" + randomUUID();
const password = "  A long synthetic passphrase  ";
const parent = namespace + ".parent@mindora.invalid";
const specialist = namespace + ".specialist@mindora.invalid";
const admin = namespace + ".admin@mindora.invalid";
type Agent = ReturnType<typeof request.agent>;

function cookies(reply: { headers: Record<string, unknown> }) {
  return (reply.headers["set-cookie"] as string[]) ?? [];
}
function sessionCookie(reply: { headers: Record<string, unknown> }) {
  return cookies(reply)
    .find((value) => value.startsWith("mindora_session="))!
    .split(";")[0]!;
}
function credentialDigest(cookie: string) {
  return createHash("sha256").update(cookie.split("=")[1]!).digest();
}
async function post(browser: Agent, path: string, input?: object) {
  const csrf = await browser.get(mount + "/csrf").expect(200);
  const action = browser
    .post(mount + path)
    .set("Origin", environment.frontendOrigin)
    .set("X-CSRF-Token", csrf.body.data.csrfToken as string);
  return input === undefined ? action : action.send(input);
}

describe.skipIf(!enabled)(
  "authentication and authorization on dedicated MySQL",
  () => {
    let pool: Pool;
    let app: ReturnType<typeof createApp>;
    let verified = false;
    beforeAll(async () => {
      const source: NodeJS.ProcessEnv = {};
      config({
        path: fileURLToPath(new URL("../.env.test", import.meta.url)),
        processEnv: source as Record<string, string>,
        quiet: true,
      });
      if (source.NODE_ENV !== "test" || source.DB_NAME !== "mindora_test")
        throw new Error(
          "Configure the dedicated mindora_test runtime account.",
        );
      const options = databaseOptions(source);
      if (!["localhost", "127.0.0.1", "::1"].includes(options.host ?? ""))
        throw new Error("The test database must be local.");
      pool = createDatabasePool(options);
      await inTransaction(pool, (connection) =>
        verifyTarget(connection, "mindora_test", "test"),
      );
      verified = true;
      app = createApp(environment, undefined, pool);
    });
    afterAll(async () => {
      if (!pool) return;
      try {
        if (verified)
          await inTransaction(pool, async (connection) => {
            const email = namespace + ".%@mindora.invalid";
            await connection.execute(
              "DELETE l FROM child_access_links l JOIN users u ON u.id = l.user_id WHERE u.email_normalized LIKE ?",
              [email],
            );
            await connection.execute(
              "DELETE a FROM activity_events a JOIN users u ON u.id = a.actor_id WHERE u.email_normalized LIKE ?",
              [email],
            );
            await connection.execute(
              "DELETE s FROM auth_sessions s JOIN users u ON u.id = s.user_id WHERE u.email_normalized LIKE ?",
              [email],
            );
            await connection.execute(
              "DELETE FROM users WHERE email_normalized LIKE ?",
              [email],
            );
          });
      } finally {
        await pool.end();
      }
    });

    it("registers eligible roles using an allowlist and stores a salted Argon2id verifier", async () => {
      const browser = request.agent(app);
      const input = {
        displayName: " Synthetic Person ",
        email: " " + parent.toUpperCase() + " ",
        password,
        role: "PARENT",
      };
      const registered = await post(browser, "/register", input);
      expect(registered.status).toBe(201);
      expect(registered.body.data.user).toEqual({
        id: expect.stringMatching(/^\d+$/),
        email: parent,
        displayName: "Synthetic Person",
        role: "PARENT",
        status: "ACTIVE",
      });
      expect(cookies(registered)).toHaveLength(0);
      expect(
        (
          await post(browser, "/register", {
            ...input,
            email: specialist,
            role: "SPECIALIST",
          })
        ).status,
      ).toBe(201);
      expect((await post(browser, "/register", input)).status).toBe(409);
      for (const patch of [
        { email: "bad-email" },
        { password: "too short" },
        { role: "ADMIN" },
        { role: "CHILD" },
        { status: "SUSPENDED" },
        { permissions: ["all"] },
        { childId: "1" },
      ]) {
        const result = await post(browser, "/register", { ...input, ...patch });
        expect(result.status).toBe(400);
      }
      const users = await query<RowDataPacket[]>(
        pool,
        "SELECT password_hash FROM users WHERE email_normalized IN (?, ?)",
        [parent, specialist],
      );
      expect(users.map((row) => row.password_hash)).toEqual([
        expect.stringMatching(/^\$argon2id\$/),
        expect.stringMatching(/^\$argon2id\$/),
      ]);
      expect(users[0]?.password_hash).not.toBe(users[1]?.password_hash);
    });

    it("rotates tokens, resumes on a fresh app and revokes sessions on both logout routes", async () => {
      const browser = request.agent(app);
      const secondBrowser = request.agent(app);
      const login = await post(browser, "/login", { email: parent, password });
      expect(login.status).toBe(200);
      const first = sessionCookie(login);
      expect(cookies(login).join(" ")).toMatch(
        /Path=\/;.*HttpOnly; SameSite=Strict/,
      );
      expect(cookies(login).join(" ")).not.toContain("Secure");
      expect(JSON.stringify(login.body)).not.toMatch(/password|token|session/i);
      const stored = await query<RowDataPacket[]>(
        pool,
        "SELECT token_digest FROM auth_sessions WHERE token_digest = ?",
        [credentialDigest(first)],
      );
      expect(stored[0]?.token_digest).toEqual(credentialDigest(first));
      expect(first.split("=")[1]).toMatch(/^[a-zA-Z0-9_-]{43}$/);
      await request(createApp(environment, undefined, pool))
        .get(mount + "/me")
        .set("Cookie", first)
        .expect(200);
      const changed = sessionCookie(
        await post(browser, "/login", { email: parent, password }),
      );
      expect(changed).not.toBe(first);
      await request(app)
        .get(mount + "/me")
        .set("Cookie", first)
        .expect(401);
      const other = sessionCookie(
        await post(secondBrowser, "/login", { email: parent, password }),
      );
      expect((await post(browser, "/logout-all")).status).toBe(200);
      for (const cookie of [changed, other])
        await request(app)
          .get(mount + "/me")
          .set("Cookie", cookie)
          .expect(401);

      const active = sessionCookie(
        await post(browser, "/login", { email: parent, password }),
      );
      const logout = await post(browser, "/logout");
      expect(logout.status).toBe(200);
      expect(cookies(logout).join(" ")).toMatch(
        /mindora_session=; Path=\/;.*HttpOnly; SameSite=Strict/,
      );
      expect((await post(browser, "/logout")).status).toBe(200);
      await request(app)
        .get(mount + "/me")
        .set("Cookie", active)
        .expect(401);
    });

    it("rejects invalid credentials, idle and absolute expiry, and disabled accounts", async () => {
      const browser = request.agent(createApp(environment, undefined, pool));
      const wrong = await post(browser, "/login", {
        email: parent,
        password: password.trim(),
      });
      const absent = await post(browser, "/login", {
        email: "unknown@mindora.invalid",
        password,
      });
      expect(wrong.status).toBe(401);
      expect(wrong.body).toEqual(absent.body);
      expect(
        (
          await post(browser, "/login", {
            email: "x' OR 1=1 --@mindora.invalid",
            password,
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await post(browser, "/login", {
            email: "x'or1=1--@mindora.invalid",
            password,
          })
        ).body,
      ).toEqual(absent.body);
      const login = () => post(browser, "/login", { email: parent, password });
      const assertExpired = async (mutation: string) => {
        const cookie = sessionCookie(await login());
        await query(pool, mutation, [credentialDigest(cookie)]);
        await browser.get(mount + "/me").expect(401);
        await browser.get(mount + "/me").expect(401);
      };
      await assertExpired(
        "UPDATE auth_sessions SET last_active_at = DATE_SUB(NOW(6), INTERVAL 1 HOUR) WHERE token_digest = ?",
      );
      await assertExpired(
        "UPDATE auth_sessions SET created_at = DATE_SUB(NOW(6), INTERVAL 2 HOUR), expires_at = DATE_SUB(NOW(6), INTERVAL 1 HOUR) WHERE token_digest = ?",
      );
      await login();
      await query(
        pool,
        "UPDATE users SET status = 'DISABLED' WHERE email_normalized = ?",
        [parent],
      );
      try {
        expect((await login()).body).toEqual(absent.body);
        await browser.get(mount + "/me").expect(401);
      } finally {
        await query(
          pool,
          "UPDATE users SET status = 'ACTIVE' WHERE email_normalized = ?",
          [parent],
        );
      }
    });

    it("enforces live role, guardian and child scope after relationship revocation", async () => {
      const childAccess = createChildAccess(pool);
      const guard = createAuthMiddleware(
        environment,
        createAuthService(pool, environment.auth),
      ).requireAuthentication;
      const isolated = express();
      isolated.get(
        "/specialist",
        guard,
        requireRole("SPECIALIST"),
        (_req, res) => res.sendStatus(204),
      );
      isolated.get("/parent", guard, requireRole("PARENT"), (_req, res) =>
        res.sendStatus(204),
      );
      isolated.get("/admin", guard, requireRole("ADMIN"), (_req, res) =>
        res.sendStatus(204),
      );
      isolated.get(
        "/child/:id",
        guard,
        childAccess.requireChildAccess("readProfile", (req) =>
          String(req.params.id),
        ),
        (_req, res) => res.sendStatus(204),
      );
      isolated.get(
        "/guardian/:id",
        guard,
        childAccess.requireGuardianAuthority((req) => String(req.params.id)),
        (_req, res) => res.sendStatus(204),
      );
      isolated.get("/run/:id", requireChildMode);
      isolated.use(handleError);

      const childRows = await query<RowDataPacket[]>(
        pool,
        "SELECT CAST(id AS CHAR) id, CAST(created_by AS CHAR) guardian, display_name FROM child_profiles WHERE display_name IN ('Juniper Example', 'Robin Example')",
      );
      const child = childRows.find(
        (row) => row.display_name === "Juniper Example",
      );
      const unrelated = childRows.find(
        (row) => row.display_name === "Robin Example",
      );
      expect(child).toBeDefined();
      expect(unrelated).toBeDefined();
      await query(
        pool,
        "INSERT INTO users (display_name, email_normalized, password_hash, role) VALUES ('Test Admin', ?, ?, 'ADMIN')",
        [admin, await hashPassword(password)],
      );
      for (const [email, kind] of [
        [parent, "GUARDIAN"],
        [specialist, "SPECIALIST"],
      ]) {
        await query(
          pool,
          `INSERT INTO child_access_links
        (child_id, user_id, kind, status, created_by, accepted_at, granted_by, granted_at, consent_version)
        SELECT ?, id, ?, 'ACTIVE', ?, NOW(6), ?, NOW(6), 'auth-test' FROM users WHERE email_normalized = ?`,
          [child!.id, kind!, child!.guardian, child!.guardian, email!],
        );
      }
      const getCookie = async (email: string) =>
        sessionCookie(
          await post(request.agent(app), "/login", { email, password }),
        );
      const parentCookie = await getCookie(parent);
      const specialistCookie = await getCookie(specialist);
      const adminCookie = await getCookie(admin);
      const read = (path: string, cookie: string) =>
        request(isolated).get(path).set("Cookie", cookie);
      const path = "/child/" + child!.id;
      await request(isolated).get("/admin").expect(401);
      await read("/admin", adminCookie).expect(204);
      await read("/admin", parentCookie).expect(403);
      await read("/specialist", parentCookie).expect(403);
      await read("/parent", specialistCookie).expect(403);
      await read(path, parentCookie).expect(204);
      await read(path, specialistCookie).expect(204);
      await read("/guardian/" + child!.id, parentCookie).expect(204);
      await read("/guardian/" + child!.id, specialistCookie).expect(403);
      await read(path, adminCookie).expect(403);
      await read("/child/" + unrelated!.id, parentCookie).expect(403);
      await read("/child/" + unrelated!.id, specialistCookie).expect(403);
      await read("/child/18446744073709551616", parentCookie).expect(403);
      await read("/run/" + child!.id, parentCookie).expect(403);
      await read("/parent", parentCookie)
        .set("X-Child-Capability", "synthetic")
        .expect(401);
      await query(
        pool,
        `UPDATE child_access_links l JOIN users u ON u.id = l.user_id
      SET l.status = 'REVOKED', l.closed_by = ?, l.closed_at = NOW(6)
      WHERE l.child_id = ? AND u.email_normalized = ?`,
        [child!.guardian, child!.id, specialist],
      );
      await read(path, specialistCookie).expect(403);
      await request(app)
        .get(mount + "/me")
        .set("Cookie", specialistCookie)
        .expect(200);
    }, 15000);
  },
);
