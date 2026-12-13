import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyLessonStudio } from "./lesson-studio.database-workflow.js";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { matchingDemos } from "@mindora/shared";
import { config } from "dotenv";
import type { Pool, RowDataPacket } from "mysql2/promise";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { databaseOptions } from "../src/config/database.js";
import { readEnv } from "../src/config/env.js";
import { verifyTarget } from "../src/database/admin.js";
import { createDatabasePool } from "../src/database/pool.js";
import { inTransaction } from "../src/database/transaction.js";

describe.skipIf(process.env.RUN_AUTH_DB_TESTS !== "1")(
  "authorized Matching against dedicated MySQL",
  () => {
    let pool: Pool;
    let verified = false;
    let storage: string;
    const originalStorage = process.env.MEDIA_STORAGE_DIR;
    const originalLimit = process.env.MEDIA_IMAGE_MAX_BYTES;
    const env = readEnv({
      NODE_ENV: "test",
      FRONTEND_URL: "http://localhost:5187",
    });
    let app: ReturnType<typeof createApp>;
    const prefix = "matching-" + randomUUID();
    const password = "Synthetic Matching test passphrase";
    const actors: string[] = [];
    const children: string[] = [];

    beforeAll(async () => {
      const source = {} as NodeJS.ProcessEnv;
      config({
        path: fileURLToPath(new URL("../.env.test", import.meta.url)),
        processEnv: source as Record<string, string>,
        quiet: true,
      });
      const options = databaseOptions(source);
      if (
        source.NODE_ENV !== "test" ||
        options.database !== "mindora_test" ||
        !["127.0.0.1", "localhost", "::1"].includes(options.host ?? "")
      )
        throw new Error("Configure the dedicated local mindora_test database.");
      pool = createDatabasePool(options);
      await inTransaction(pool, (c) => verifyTarget(c, "mindora_test", "test"));
      verified = true;
      storage = await mkdtemp(join(tmpdir(), "mindora-studio-"));
      process.env.MEDIA_STORAGE_DIR = storage;
      process.env.MEDIA_IMAGE_MAX_BYTES = "1048576";
      app = createApp(env, undefined, pool);
    });

    afterAll(async () => {
      if (!pool) return;
      try {
        if (verified)
          await inTransaction(pool, async (c) => {
            for (const child of children) {
              await c.execute(
                "DELETE r FROM trial_results r JOIN learning_sessions s ON s.id = r.session_id WHERE s.child_id = ?",
                [child],
              );
              await c.execute(
                "DELETE e FROM lesson_version_media e JOIN lesson_versions v ON v.id=e.lesson_version_id WHERE v.child_id=?",
                [child],
              );
              for (const table of [
                "media_assets",
                "activity_events",
                "learning_sessions",
                "assignments",
                "lesson_versions",
                "lessons",
                "learning_goals",
                "sensory_profiles",
                "child_access_links",
              ])
                await c.execute(
                  "DELETE FROM " + table + " WHERE child_id = ?",
                  [child],
                );
              await c.execute("DELETE FROM child_profiles WHERE id = ?", [
                child,
              ]);
            }
            for (const actor of actors) {
              await c.execute(
                "DELETE FROM activity_events WHERE actor_id = ?",
                [actor],
              );
              await c.execute("DELETE FROM auth_sessions WHERE user_id = ?", [
                actor,
              ]);
              await c.execute("DELETE FROM users WHERE id = ?", [actor]);
            }
          });
      } finally {
        if (originalStorage === undefined) delete process.env.MEDIA_STORAGE_DIR;
        else process.env.MEDIA_STORAGE_DIR = originalStorage;
        if (originalLimit === undefined)
          delete process.env.MEDIA_IMAGE_MAX_BYTES;
        else process.env.MEDIA_IMAGE_MAX_BYTES = originalLimit;
        if (storage) await rm(storage, { recursive: true, force: true });
        await pool.end();
      }
    });

    it("pins a published assignment, scores and deduplicates interactions, and enforces live access", async () => {
      type Agent = ReturnType<typeof request.agent>;
      const csrf = new WeakMap<Agent, string>();
      const post = async (agent: Agent, path: string, body?: object) => {
        let token = csrf.get(agent);
        if (!token) {
          token = (await agent.get("/api/v1/auth/csrf").expect(200)).body.data
            .csrfToken as string;
          csrf.set(agent, token);
        }
        return agent
          .post("/api/v1" + path)
          .set("Origin", env.frontendOrigin)
          .set("X-CSRF-Token", token)
          .send(body ?? {});
      };
      async function account(name: string, role: string) {
        const agent = request.agent(app);
        const email = prefix + "-" + name + "@mindora.invalid";
        const created = await post(agent, "/auth/register", {
          email,
          password,
          displayName: name,
          role,
        });
        expect(created.status, JSON.stringify(created.body)).toBe(201);
        const id = created.body.data.user.id as string;
        actors.push(id);
        expect(
          (await post(agent, "/auth/login", { email, password })).status,
        ).toBe(200);
        csrf.delete(agent);
        return { agent, id, email };
      }
      const guardian = await account("Guardian", "PARENT");
      const owner = await account("Owner", "PARENT");
      const colleague = await account("Colleague", "PARENT");
      const stranger = await account("Stranger", "PARENT");
      const specialist = await account("Specialist", "SPECIALIST");
      const fixture = await inTransaction(pool, async (c) => {
        async function lastId() {
          const [r] = await c.query<RowDataPacket[]>(
            "SELECT CAST(LAST_INSERT_ID() AS CHAR) id",
          );
          return r[0]!.id as string;
        }
        async function child() {
          await c.execute(
            "INSERT INTO child_profiles (display_name, created_by, enrollment_key, enrollment_digest) VALUES (?, ?, UUID_TO_BIN(?), UNHEX(SHA2(?,256)))",
            [prefix, guardian.id, randomUUID(), randomUUID()],
          );
          const id = await lastId();
          children.push(id);
          return id;
        }
        const childId = await child();
        const otherChild = await child();
        async function link(user: string, kind: string, child: string) {
          await c.execute(
            `INSERT INTO child_access_links (child_id, user_id, kind, status, created_by, accepted_at, granted_by, granted_at, consent_version)
          VALUES (?, ?, ?, 'ACTIVE', ?, UTC_TIMESTAMP(6), ?, UTC_TIMESTAMP(6), 'test')`,
            [child, user, kind, guardian.id, guardian.id],
          );
          return lastId();
        }
        await link(guardian.id, "GUARDIAN", childId);
        const specialistLink = await link(specialist.id, "SPECIALIST", childId);
        const accessId = await link(owner.id, "GUARDIAN", childId);
        await link(colleague.id, "GUARDIAN", childId);
        await link(guardian.id, "GUARDIAN", otherChild);
        await link(stranger.id, "GUARDIAN", otherChild);
        await c.execute(
          "INSERT INTO learning_goals (child_id, created_by, title, category) VALUES (?, ?, 'Matching test goal', 'test')",
          [childId, specialist.id],
        );
        const goal = await lastId();
        await c.execute(
          "INSERT INTO learning_goals (child_id, created_by, title, category) VALUES (?, ?, 'Unrelated goal', 'test')",
          [otherChild, specialist.id],
        );
        const otherGoal = await lastId();
        const demo = matchingDemos(goal)[0]!;
        await c.execute(
          `INSERT INTO lessons (child_id, goal_id, template_id, created_by, title)
        SELECT ?, ?, id, ?, ? FROM game_templates WHERE engine_key = 'MATCHING'`,
          [childId, goal, specialist.id, demo.title],
        );
        const lesson = await lastId();
        await c.execute(
          `INSERT INTO lesson_versions (lesson_id, child_id, version_number, schema_version, configuration,
        publication_snapshot, status, created_by, published_by, published_at)
        VALUES (?, ?, 1, 2, ?, JSON_OBJECT(), 'PUBLISHED', ?, ?, UTC_TIMESTAMP(6))`,
          [lesson, childId, JSON.stringify(demo), specialist.id, specialist.id],
        );
        const version = await lastId();
        await c.execute(
          "INSERT INTO assignments (child_id, lesson_version_id, assigned_by) VALUES (?, ?, ?)",
          [childId, version, specialist.id],
        );
        return {
          childId,
          otherChild,
          accessId,
          specialistLink,
          goal,
          otherGoal,
          version,
          assignment: await lastId(),
          demo,
        };
      });
      const base = "/children/" + fixture.childId;
      const startPath =
        base + "/matching-assignments/" + fixture.assignment + "/sessions";
      const sensoryPath = base + "/sensory-profile";
      async function freshWrite(
        agent: Agent,
        method: "post" | "patch",
        path: string,
        body: object = {},
      ) {
        const token = (await agent.get("/api/v1/auth/csrf").expect(200)).body
          .data.csrfToken;
        return agent[method]("/api/v1" + path)
          .set("Origin", env.frontendOrigin)
          .set("X-CSRF-Token", token)
          .send(body);
      }
      const defaults = (
        await specialist.agent.get("/api/v1" + sensoryPath).expect(200)
      ).body.data;
      expect(defaults).toMatchObject({
        revision: 0,
        settings: {
          instructionAudio: false,
          reducedMotion: true,
          mascotVisible: false,
        },
      });
      const update = {
        revision: 0,
        settings: {
          ...defaults.settings,
          theme: "ocean",
          imageScale: 1.5,
          mascotVisible: true,
        },
      };
      expect(
        (await freshWrite(stranger.agent, "patch", sensoryPath, update)).status,
      ).toBe(403);
      expect(
        (
          await freshWrite(
            specialist.agent,
            "patch",
            sensoryPath.replace(fixture.childId, fixture.otherChild),
            update,
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await freshWrite(specialist.agent, "patch", sensoryPath, {
            ...update,
            settings: { ...update.settings, motionLevel: "spin" },
          })
        ).status,
      ).toBe(400);
      expect(
        (await freshWrite(specialist.agent, "patch", sensoryPath, update))
          .status,
      ).toBe(200);
      expect(
        (await freshWrite(specialist.agent, "patch", sensoryPath, update))
          .status,
      ).toBe(409);
      expect(
        (await guardian.agent.get("/api/v1" + sensoryPath).expect(200)).body
          .data,
      ).toEqual({ revision: 1, settings: update.settings });
      expect(
        (await freshWrite(stranger.agent, "post", base + "/child-mode")).status,
      ).toBe(403);
      expect(
        (await freshWrite(specialist.agent, "post", base + "/child-mode"))
          .status,
      ).toBe(403);
      const restricted = request.agent(app);
      expect(
        (
          await freshWrite(restricted, "post", "/auth/login", {
            email: guardian.email,
            password,
          })
        ).status,
      ).toBe(200);
      const adultCookie = (
        await freshWrite(restricted, "post", "/auth/login", {
          email: guardian.email,
          password,
        })
      )
        .get("set-cookie")?.[0]
        ?.split(";")[0];
      expect(adultCookie).toBeTruthy();
      expect(
        (await freshWrite(restricted, "post", base + "/child-mode")).status,
      ).toBe(200);
      await request(app)
        .get("/api/v1/auth/me")
        .set("Cookie", adultCookie!)
        .expect(401);
      await restricted.get("/api/v1/auth/me").expect(401);
      await restricted.get("/api/v1/children").expect(401);
      await restricted.get("/api/v1" + sensoryPath).expect(401);
      await restricted.get("/api/v1" + base + "/media-assets").expect(401);
      await restricted.get("/api/v1" + base + "/learning-journey").expect(401);
      await restricted
        .get("/api/v1/children/" + fixture.otherChild + "/matching-assignments")
        .expect(403);
      await restricted
        .get("/api/v1" + base + "/matching-assignments")
        .expect(200);
      expect(
        (await restricted.get("/api/v1/child-mode/me").expect(200)).body.data,
      ).toMatchObject({ id: fixture.childId, settings: update.settings });
      expect(
        (await freshWrite(restricted, "post", "/child-mode/exit")).status,
      ).toBe(200);
      await restricted.get("/api/v1/child-mode/me").expect(401);
      await restricted.get("/api/v1/auth/me").expect(401);
      expect(
        (
          await freshWrite(restricted, "post", "/auth/login", {
            email: guardian.email,
            password,
          })
        ).status,
      ).toBe(200);
      expect(
        (await freshWrite(restricted, "post", base + "/child-mode")).status,
      ).toBe(200);
      await pool.execute(
        "UPDATE auth_sessions SET created_at = TIMESTAMPADD(HOUR,-3,CURRENT_TIMESTAMP(6)), expires_at = TIMESTAMPADD(HOUR,-1,CURRENT_TIMESTAMP(6)) WHERE user_id = ? AND learning_child_id = ? AND revoked_at IS NULL",
        [guardian.id, fixture.childId],
      );
      await restricted.get("/api/v1/child-mode/me").expect(401);
      await restricted
        .get("/api/v1" + base + "/matching-assignments")
        .expect(401);
      const begin = { key: randomUUID() };
      expect((await post(stranger.agent, startPath, begin)).status).toBe(403);
      expect((await post(specialist.agent, startPath, begin)).status).toBe(403);
      expect(
        (
          await post(
            stranger.agent,
            startPath.replace(fixture.childId, fixture.otherChild),
            begin,
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await post(owner.agent, startPath, {
            ...begin,
            configuration: fixture.demo,
          })
        ).status,
      ).toBe(400);
      const listed = await owner.agent
        .get("/api/v1" + base + "/matching-assignments")
        .expect(200);
      expect(listed.body.data).toEqual([
        expect.objectContaining({ id: fixture.assignment }),
      ]);
      const started = await post(owner.agent, startPath, begin);
      expect(started.status, JSON.stringify(started.body)).toBe(201);
      const session = started.body.data;
      expect(session).toMatchObject({
        assignmentId: fixture.assignment,
        lessonVersionId: fixture.version,
        count: 3,
      });
      expect(JSON.stringify(session)).not.toContain("correctOptionId");
      expect((await post(owner.agent, startPath, begin)).body.data.id).toBe(
        session.id,
      );
      expect(
        (await post(owner.agent, startPath, { key: randomUUID() })).status,
      ).toBe(409);
      const path = base + "/matching-sessions/" + session.id;
      const trialPath = path + "/trials";
      const wrong = {
        key: randomUUID(),
        kind: "answer",
        trialId: "trial-1",
        optionId: "option-2",
        priorAttempts: 0,
      };
      await colleague.agent.get("/api/v1" + path).expect(404);
      expect((await post(colleague.agent, trialPath, wrong)).status).toBe(404);
      expect((await post(owner.agent, path + "/complete")).status).toBe(409);
      expect(
        (await post(owner.agent, trialPath, { ...wrong, trialId: "missing" }))
          .status,
      ).toBe(409);
      expect(
        (await post(owner.agent, trialPath, { ...wrong, optionId: "missing" }))
          .status,
      ).toBe(400);
      expect(
        (await post(owner.agent, trialPath, { ...wrong, correct: true }))
          .status,
      ).toBe(400);
      expect((await post(owner.agent, path + "/pause")).body.data.status).toBe(
        "PAUSED",
      );
      expect((await post(owner.agent, trialPath, wrong)).status).toBe(409);
      expect((await post(owner.agent, path + "/resume")).body.data.status).toBe(
        "IN_PROGRESS",
      );
      const attempts = await Promise.all([
        post(owner.agent, trialPath, wrong),
        post(owner.agent, trialPath, wrong),
      ]);
      for (const result of attempts) {
        expect(result.status, JSON.stringify(result.body)).toBe(200);
        expect(result.body.data.outcome).toMatchObject({
          attempts: 1,
          correct: false,
          finalized: false,
        });
      }
      expect(
        (await post(owner.agent, trialPath, { ...wrong, key: randomUUID() }))
          .status,
      ).toBe(400);
      expect(
        (await post(owner.agent, trialPath, { ...wrong, optionId: "option-1" }))
          .status,
      ).toBe(409);
      const hint = { key: randomUUID(), kind: "hint", trialId: "trial-1" };
      expect(
        (await post(owner.agent, trialPath, hint)).body.data.outcome
          .hintOptionId,
      ).toBe("option-1");
      expect(
        (await post(owner.agent, trialPath, hint)).body.data.outcome.attempts,
      ).toBe(1);
      const accepted = await post(owner.agent, trialPath, {
        ...wrong,
        key: randomUUID(),
        optionId: "option-1",
        priorAttempts: 1,
      });
      expect(accepted.body.data.outcome).toMatchObject({
        correct: true,
        attempts: 2,
        finalized: true,
      });
      for (const trial of fixture.demo.trials.slice(1)) {
        const answer = await post(owner.agent, trialPath, {
          ...wrong,
          key: randomUUID(),
          trialId: trial.id,
          optionId: trial.correctOptionId,
        });
        expect(answer.body.data.outcome.correct).toBe(true);
      }
      expect(
        (await post(owner.agent, path + "/complete")).body.data.status,
      ).toBe("COMPLETED");
      expect(
        (await post(owner.agent, path + "/complete")).body.data.status,
      ).toBe("COMPLETED");
      expect(
        (await post(owner.agent, trialPath, { ...wrong, key: randomUUID() }))
          .status,
      ).toBe(409);
      expect(
        (await post(owner.agent, trialPath, wrong)).body.data.outcome.attempts,
      ).toBe(1);
      const [stored] = await pool.execute<RowDataPacket[]>(
        `SELECT status, attempt_count, first_correct, final_correct,
      system_assisted, max_prompt_level, external_assistance, last_answer FROM trial_results WHERE session_id = ? ORDER BY sequence_no`,
        [session.id],
      );
      expect(stored).toHaveLength(3);
      expect(stored[0]).toMatchObject({
        status: "COMPLETED",
        attempt_count: 2,
        first_correct: 0,
        final_correct: 1,
        system_assisted: 1,
        max_prompt_level: 1,
        external_assistance: "UNKNOWN",
        last_answer: { kind: "OPTION", selected: "option-1" },
      });

      const earlyId = (
        await post(owner.agent, startPath, { key: randomUUID() })
      ).body.data.id;
      const early = base + "/matching-sessions/" + earlyId;
      expect(
        (
          await post(owner.agent, early + "/trials", {
            ...wrong,
            optionId: "option-1",
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await post(owner.agent, early + "/trials", {
            ...wrong,
            key: randomUUID(),
            trialId: "trial-2",
            optionId: "option-1",
          })
        ).status,
      ).toBe(200);
      expect((await post(owner.agent, early + "/end")).body.data.status).toBe(
        "TERMINATED",
      );
      const [earlyResults] = await pool.execute<RowDataPacket[]>(
        "SELECT sequence_no, status, first_correct FROM trial_results WHERE session_id = ? ORDER BY sequence_no",
        [earlyId],
      );
      expect(earlyResults).toEqual([
        { sequence_no: 1, status: "COMPLETED", first_correct: 1 },
        { sequence_no: 2, status: "INCOMPLETE", first_correct: 0 },
      ]);
      const journey = "/api/v1" + base + "/learning-journey";
      const parentHistory = await guardian.agent.get(journey).expect(200);
      const specialistHistory = await specialist.agent.get(journey).expect(200);
      expect(specialistHistory.body.data).toEqual(parentHistory.body.data);
      const detail = (
        await guardian.agent.get(journey + "/" + session.id).expect(200)
      ).body.data;
      expect(detail.metrics).toMatchObject({
        planned: 3,
        attempted: 3,
        firstCorrect: 2,
        completed: 3,
        independentEligible: 3,
        independentCorrect: 2,
        assisted: 1,
        unassisted: 2,
        hintsRequested: 1,
        hintTelemetryTrials: 3,
      });
      expect(detail.trials[0]).toMatchObject({
        attempts: 2,
        firstCorrect: false,
        finalCorrect: true,
        assisted: true,
      });
      expect(
        parentHistory.body.data.find(
          ({ id }: { id: string }) => id === earlyId,
        ),
      ).toMatchObject({
        status: "TERMINATED",
        metrics: {
          planned: 3,
          completed: 1,
          attempted: 2,
          firstCorrect: 1,
          independentEligible: 1,
        },
      });
      await stranger.agent.get(journey).expect(403);
      await specialist.agent.get(journey + "/9999999999").expect(404);
      await guardian.agent.get(journey + "?versionId=invalid").expect(404);

      if (process.env.RUN_MATCH_BROWSER === "1") {
        const { verifyMatchingInBrowser } =
          await import("./matching.browser.js");
        await verifyMatchingInBrowser(app, pool, {
          origin: env.frontendOrigin,
          specialistEmail: specialist.email,
          guardianEmail: owner.email,
          otherGuardianEmail: guardian.email,
          otherChild: fixture.otherChild,
          password,
          childId: fixture.childId,
        });
      }
      await verifyLessonStudio(
        pool,
        env.frontendOrigin,
        fixture,
        specialist.agent,
        guardian.agent,
        stranger.agent,
        storage,
      );
      const revokedId = (
        await post(owner.agent, startPath, { key: randomUUID() })
      ).body.data.id;
      const revoked = base + "/matching-sessions/" + revokedId;
      const scopedOwner = request.agent(app);
      expect(
        (
          await freshWrite(scopedOwner, "post", "/auth/login", {
            email: owner.email,
            password,
          })
        ).status,
      ).toBe(200);
      expect(
        (await freshWrite(scopedOwner, "post", base + "/child-mode")).status,
      ).toBe(200);
      await pool.execute(
        "UPDATE child_access_links SET status='REVOKED', closed_by=?, closed_at=UTC_TIMESTAMP(6) WHERE id=?",
        [guardian.id, fixture.accessId],
      );
      await scopedOwner.get("/api/v1/child-mode/me").expect(401);
      await owner.agent.get("/api/v1" + revoked).expect(403);
      const denied = await post(
        guardian.agent,
        "/children/" + fixture.childId + "/archive",
      );
      expect(denied.status, JSON.stringify(denied.body)).toBe(200);
      await scopedOwner.get("/api/v1/child-mode/me").expect(401);
      await owner.agent.get("/api/v1" + revoked).expect(403);
      expect((await post(owner.agent, revoked + "/trials", wrong)).status).toBe(
        403,
      );
      expect((await post(owner.agent, path + "/trials", wrong)).status).toBe(
        403,
      );
      expect((await post(owner.agent, startPath, begin)).status).toBe(403);
      const [revokedRows] = await pool.execute<RowDataPacket[]>(
        "SELECT status FROM learning_sessions WHERE id = ?",
        [revokedId],
      );
      expect(revokedRows[0]?.status).toBe("TERMINATED");
    }, 120000);
  },
);
