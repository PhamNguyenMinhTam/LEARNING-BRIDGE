import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import type { Pool } from "mysql2/promise";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { databaseOptions } from "../src/config/database.js";
import { readEnv } from "../src/config/env.js";
import { verifyTarget } from "../src/database/admin.js";
import { createDatabasePool } from "../src/database/pool.js";
import { inTransaction } from "../src/database/transaction.js";

const enabled = process.env.RUN_AUTH_DB_TESTS === "1";
const env = readEnv({ NODE_ENV: "test" });
const namespace = `child-test-${randomUUID()}`;
const password = "Synthetic secure passphrase 123";
type Agent = ReturnType<typeof request.agent>;
const tokens = new WeakMap<Agent, Promise<string>>();

const post = (agent: Agent, path: string, body?: object) =>
  write(agent, "post", path, body);
const patch = (agent: Agent, path: string, body: object) =>
  write(agent, "patch", path, body);
async function write(
  agent: Agent,
  method: "post" | "patch",
  path: string,
  body?: object,
) {
  let token = tokens.get(agent);
  if (!token) {
    token = agent
      .get("/api/v1/auth/csrf")
      .expect(200)
      .then((response) => response.body.data.csrfToken as string);
    tokens.set(agent, token);
  }
  const csrf = await token;
  const operation = agent[method](`/api/v1${path}`)
    .set("Origin", env.frontendOrigin)
    .set("X-CSRF-Token", csrf);
  const result = await (body ? operation.send(body) : operation);
  if (path.startsWith("/auth/")) tokens.delete(agent);
  return result;
}

describe.skipIf(!enabled)("child access workflow on dedicated MySQL", () => {
  let pool: Pool;
  let verified = false;
  let app: ReturnType<typeof createApp>;
  beforeAll(async () => {
    const source: NodeJS.ProcessEnv = {};
    config({
      path: fileURLToPath(new URL("../.env.test", import.meta.url)),
      processEnv: source as Record<string, string>,
      quiet: true,
    });
    if (source.NODE_ENV !== "test" || source.DB_NAME !== "mindora_test")
      throw new Error("A dedicated test database is required.");
    const options = databaseOptions(source);
    if (!["localhost", "127.0.0.1", "::1"].includes(options.host ?? ""))
      throw new Error("Test database must be local.");
    pool = createDatabasePool(options);
    await inTransaction(pool, (c) => verifyTarget(c, "mindora_test", "test"));
    verified = true;
    app = createApp(env, undefined, pool);
  });
  afterAll(async () => {
    if (!pool) return;
    try {
      if (verified)
        await inTransaction(pool, async (c) => {
          const email = `${namespace}.%@mindora.invalid`;
          await c.execute(
            "DELETE e FROM activity_events e JOIN users u ON e.actor_id=u.id WHERE u.email_normalized LIKE ?",
            [email],
          );
          for (const table of ["notes", "learning_goals"]) {
            await c.execute(
              `DELETE r FROM ${table} r JOIN child_profiles p ON p.id=r.child_id
              JOIN users u ON u.id=p.created_by WHERE u.email_normalized LIKE ?`,
              [email],
            );
          }
          await c.execute(
            "DELETE s FROM sensory_profiles s JOIN child_profiles p ON p.id=s.child_id JOIN users u ON u.id=p.created_by WHERE u.email_normalized LIKE ?",
            [email],
          );
          await c.execute(
            "DELETE l FROM child_access_links l JOIN child_profiles p ON p.id=l.child_id JOIN users u ON u.id=p.created_by WHERE u.email_normalized LIKE ?",
            [email],
          );
          await c.execute(
            "DELETE p FROM child_profiles p JOIN users u ON u.id=p.created_by WHERE u.email_normalized LIKE ?",
            [email],
          );
          await c.execute(
            "DELETE s FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE u.email_normalized LIKE ?",
            [email],
          );
          await c.execute("DELETE FROM users WHERE email_normalized LIKE ?", [
            email,
          ]);
        });
    } finally {
      await pool.end();
    }
  });
  it("requires guardian approval and removes access immediately on revocation", async () => {
    const parent = request.agent(app),
      specialist = request.agent(app),
      stranger = request.agent(app),
      otherSpecialist = request.agent(app);
    const enroll = async (agent: Agent, suffix: string, role: string) => {
      const email = `${namespace}.${suffix}@mindora.invalid`;
      const registration = await post(agent, "/auth/register", {
        email,
        password,
        displayName: suffix,
        role,
      });
      expect(registration.status).toBe(201);
      expect(
        (await post(agent, "/auth/login", { email, password })).status,
      ).toBe(200);
      return registration.body.data.user.id as string;
    };
    const parentId = await enroll(parent, "parent", "PARENT");
    const specialistId = await enroll(specialist, "specialist", "SPECIALIST");
    const strangerId = await enroll(stranger, "stranger", "PARENT");
    await enroll(otherSpecialist, "other-specialist", "SPECIALIST");
    let failSql = "";
    let beforeChildLock: (() => Promise<void>) | undefined;
    const faultyPool = new Proxy(pool, {
      get(target, key) {
        if (key !== "getConnection") {
          const value = Reflect.get(target, key, target);
          return typeof value === "function" ? value.bind(target) : value;
        }
        return async () => {
          const connection = await target.getConnection();
          return new Proxy(connection, {
            get(conn, prop) {
              if (prop === "execute")
                return (...args: unknown[]) => {
                  if (
                    failSql &&
                    typeof args[0] === "string" &&
                    args[0].includes(failSql)
                  )
                    throw new Error("isolated test failure");
                  if (
                    beforeChildLock &&
                    typeof args[0] === "string" &&
                    args[0].startsWith("SELECT id FROM child_profiles") &&
                    args[0].includes("FOR UPDATE")
                  ) {
                    const pause = beforeChildLock;
                    beforeChildLock = undefined;
                    return pause().then(() =>
                      (conn.execute as (...values: unknown[]) => unknown)(
                        ...args,
                      ),
                    );
                  }
                  return (conn.execute as (...values: unknown[]) => unknown)(
                    ...args,
                  );
                };
              const value = Reflect.get(conn, prop, conn);
              return typeof value === "function" ? value.bind(conn) : value;
            },
          });
        };
      },
    });
    const failApp = createApp(env, undefined, faultyPool);
    const failParent = request.agent(failApp),
      failSpecialist = request.agent(failApp);
    expect(
      (
        await post(failParent, "/auth/login", {
          email: `${namespace}.parent@mindora.invalid`,
          password,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await post(failSpecialist, "/auth/login", {
          email: `${namespace}.specialist@mindora.invalid`,
          password,
        })
      ).status,
    ).toBe(200);
    for (const statement of [
      "INSERT INTO child_profiles",
      "INSERT INTO child_access_links",
      "INSERT INTO sensory_profiles",
      "INSERT INTO activity_events",
    ]) {
      failSql = statement;
      expect(
        (
          await post(failParent, "/children", {
            displayName: "Rollback Synthetic",
            guardianDeclaration: true,
          })
        ).status,
      ).toBe(500);
      failSql = "";
      const [rows] = await pool.execute(
        "SELECT id FROM child_profiles WHERE display_name='Rollback Synthetic' AND created_by=(SELECT id FROM users WHERE email_normalized=?)",
        [`${namespace}.parent@mindora.invalid`],
      );
      expect(rows).toHaveLength(0);
    }
    expect(
      (
        await post(parent, "/children", {
          displayName: "Synthetic",
          guardianDeclaration: false,
        })
      ).status,
    ).toBe(400);
    const created = await post(parent, "/children", {
      displayName: "Synthetic",
      guardianDeclaration: true,
    });
    expect(created.status).toBe(201);
    const child = created.body.data.id as string;
    const otherChild = (
      await post(parent, "/children", {
        displayName: "Second Synthetic",
        guardianDeclaration: true,
      })
    ).body.data.id as string;
    const [defaults] = await pool.execute(
      "SELECT child_id FROM sensory_profiles WHERE child_id=?",
      [child],
    );
    expect(defaults).toHaveLength(1);
    expect(
      (
        await parent
          .post(`/api/v1/children/${child}/archive`)
          .set("Origin", env.frontendOrigin)
      ).status,
    ).toBe(403);
    expect((await stranger.get(`/api/v1/children/${child}`)).status).toBe(404);
    const strangerCsrf = await stranger.get("/api/v1/auth/csrf").expect(200);
    expect(
      (
        await stranger
          .patch(`/api/v1/children/${child}`)
          .set("Origin", env.frontendOrigin)
          .set("X-CSRF-Token", strangerCsrf.body.data.csrfToken as string)
          .send({ displayName: "Forbidden" })
      ).status,
    ).toBe(403);
    expect(
      (
        await parent
          .post(`/api/v1/children/${child}/archive`)
          .set("Origin", env.frontendOrigin)
          .set("X-CSRF-Token", "invalid")
      ).status,
    ).toBe(403);
    expect(
      (
        await post(parent, `/children/${child}/invitations`, {
          specialistId: "1 OR 1=1",
        })
      ).status,
    ).toBe(400);
    expect(
      (await stranger.get(`/api/v1/children/${child}/access`)).status,
    ).toBe(403);
    expect((await post(stranger, `/children/${child}/archive`)).status).toBe(
      403,
    );
    expect(
      (
        await post(specialist, "/children", {
          displayName: "Spoof",
          guardianDeclaration: true,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await post(parent, "/children", {
          displayName: "Spoof",
          guardianDeclaration: true,
          createdBy: specialistId,
        })
      ).status,
    ).toBe(400);
    const attempts = await Promise.all([
      post(parent, `/children/${child}/invitations`, { specialistId }),
      post(parent, `/children/${child}/invitations`, { specialistId }),
    ]);
    expect(attempts.map((reply) => reply.status).sort()).toEqual([201, 409]);
    const invitation = attempts.find((reply) => reply.status === 201)!;
    expect(invitation.status).toBe(201);
    expect(
      (await post(parent, `/children/${child}/invitations`, { specialistId }))
        .status,
    ).toBe(409);
    const invitationId = invitation.body.data.invitationId as string;
    expect(
      (await specialist.get("/api/v1/specialist/overview").expect(200)).body
        .data,
    ).toMatchObject({
      patientCount: 0,
      pendingInvitationCount: 1,
    });
    const incomingHistory = await specialist
      .get("/api/v1/children/access-history")
      .expect(200);
    expect(incomingHistory.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: invitationId,
          status: "PENDING",
          acceptedAt: null,
          grantedAt: null,
        }),
      ]),
    );
    expect(JSON.stringify(incomingHistory.body.data)).not.toContain(
      "Synthetic",
    );
    expect((await parent.get("/api/v1/children/access-history")).status).toBe(
      403,
    );
    const otherHistory = await otherSpecialist
      .get(`/api/v1/children/access-history?specialistId=${specialistId}`)
      .expect(200);
    expect(otherHistory.body.data).toEqual([]);
    expect(
      (
        await post(
          otherSpecialist,
          `/children/invitations/${invitationId}/accept`,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await post(
          otherSpecialist,
          `/children/invitations/${invitationId}/decline`,
        )
      ).status,
    ).toBe(404);
    expect(
      (await otherSpecialist.get(`/api/v1/children/${child}`)).status,
    ).toBe(404);
    expect(
      (await post(stranger, `/children/invitations/${invitationId}/accept`))
        .status,
    ).toBe(404);
    expect(
      (
        await post(
          parent,
          `/children/invitations/999999999999999999999/approve`,
        )
      ).status,
    ).toBe(404);
    failSql = "INSERT INTO activity_events";
    expect(
      (
        await post(
          failSpecialist,
          `/children/invitations/${invitationId}/accept`,
        )
      ).status,
    ).toBe(500);
    failSql = "";
    const [pendingAfterFailure] = await pool.execute(
      "SELECT accepted_at FROM child_access_links WHERE id=?",
      [invitationId],
    );
    expect(
      (pendingAfterFailure as Array<{ accepted_at: unknown }>)[0]?.accepted_at,
    ).toBeNull();
    expect(
      (await post(stranger, `/children/invitations/${invitationId}/cancel`))
        .status,
    ).toBe(403);
    expect(
      (await post(stranger, `/children/${child}/access/${invitationId}/revoke`))
        .status,
    ).toBe(403);
    expect((await specialist.get(`/api/v1/children/${child}`)).status).toBe(
      404,
    );
    const [acceptance, repeatedAcceptance] = await Promise.all([
      post(specialist, `/children/invitations/${invitationId}/accept`),
      post(specialist, `/children/invitations/${invitationId}/accept`),
    ]);
    expect(acceptance.body.error).toBeNull();
    expect(acceptance.status).toBe(200);
    expect(repeatedAcceptance.status).toBe(200);
    const acceptedHistory = await specialist
      .get("/api/v1/children/access-history")
      .expect(200);
    expect(acceptedHistory.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: invitationId,
          status: "PENDING",
          acceptedAt: expect.any(String),
        }),
      ]),
    );
    expect((await specialist.get(`/api/v1/children/${child}`)).status).toBe(
      404,
    );
    expect(
      (await post(stranger, `/children/invitations/${invitationId}/approve`))
        .status,
    ).toBe(403);
    failSql = "INSERT INTO activity_events";
    expect(
      (await post(failParent, `/children/invitations/${invitationId}/approve`))
        .status,
    ).toBe(500);
    failSql = "";
    expect((await specialist.get(`/api/v1/children/${child}`)).status).toBe(
      404,
    );
    expect(
      (await post(parent, `/children/invitations/${invitationId}/approve`))
        .status,
    ).toBe(200);
    expect((await specialist.get(`/api/v1/children/${child}`)).status).toBe(
      200,
    );
    expect(
      (
        await post(
          parent,
          `/children/${otherChild}/access/${invitationId}/revoke`,
        )
      ).status,
    ).toBe(409);
    expect((await specialist.get(`/api/v1/children/${child}`)).status).toBe(
      200,
    );
    expect(
      (await post(parent, `/children/${child}/invitations`, { specialistId }))
        .status,
    ).toBe(409);
    failSql = "INSERT INTO activity_events";
    expect(
      (
        await post(
          failParent,
          `/children/${child}/access/${invitationId}/revoke`,
        )
      ).status,
    ).toBe(500);
    failSql = "";
    expect((await specialist.get(`/api/v1/children/${child}`)).status).toBe(
      200,
    );
    const base = `/children/${child}`;
    const other = `/children/${otherChild}`;
    const goalInput = {
      title: "Match shapes",
      category: "Shapes",
      reviewOn: "2028-02-29",
    };
    const noteInput = {
      body: "Synthetic teaching observation",
      visibility: "AUTHOR_ONLY",
    };
    const overview = () => specialist.get("/api/v1/specialist/overview");
    expect((await overview().expect(200)).body.data).toMatchObject({
      patientCount: 1,
      activeGoalCount: 0,
      pendingInvitationCount: 0,
      patients: [{ id: child }],
    });
    await parent.get("/api/v1/specialist/overview").expect(403);
    await otherSpecialist.get(`/api/v1${base}/goals`).expect(403);
    await otherSpecialist.get(`/api/v1${base}/notes`).expect(403);
    await otherSpecialist.get(`/api/v1${base}/activities`).expect(403);
    expect((await post(parent, `${base}/goals`, goalInput)).status).toBe(403);
    await specialist
      .post(`/api/v1${base}/goals`)
      .set("Origin", env.frontendOrigin)
      .send(goalInput)
      .expect(403);
    expect(
      (
        await post(specialist, `${base}/goals`, {
          ...goalInput,
          createdBy: parentId,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await post(specialist, `${base}/goals`, {
          ...goalInput,
          reviewOn: "2027-02-29",
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await post(specialist, `${base}/notes`, {
          ...noteInput,
          authorId: parentId,
        })
      ).status,
    ).toBe(400);
    failSql = "INSERT INTO activity_events";
    expect(
      (await post(failSpecialist, `${base}/goals`, goalInput)).status,
    ).toBe(500);
    expect(
      (await post(failSpecialist, `${base}/notes`, noteInput)).status,
    ).toBe(500);
    failSql = "";
    expect(
      (await specialist.get(`/api/v1${base}/goals`).expect(200)).body.data,
    ).toEqual([]);
    expect(
      (await specialist.get(`/api/v1${base}/notes`).expect(200)).body.data,
    ).toEqual([]);
    const goal = await post(specialist, `${base}/goals`, goalInput).then(
      (result) => {
        expect(result.status).toBe(201);
        return result.body.data as { id: string; createdBy: string };
      },
    );
    expect(goal.createdBy).toBe(specialistId);
    const goalPath = `${base}/goals/${goal.id}`;
    await specialist.get(`/api/v1${goalPath}`).expect(200);
    await parent.get(`/api/v1${other}/goals/${goal.id}`).expect(404);
    expect((await patch(parent, goalPath, { title: "Forbidden" })).status).toBe(
      403,
    );
    expect(
      (await patch(specialist, goalPath, { title: "Match simple shapes" })).body
        .data.title,
    ).toBe("Match simple shapes");
    expect((await overview().expect(200)).body.data).toMatchObject({
      activeGoalCount: 1,
      patients: [{ activeGoalCount: 1 }],
    });
    expect(
      (await post(specialist, `${goalPath}/archive`)).body.data.status,
    ).toBe("ARCHIVED");
    expect((await post(specialist, `${goalPath}/archive`)).status).toBe(200);
    expect(
      (await patch(specialist, goalPath, { title: "Frozen" })).status,
    ).toBe(409);
    expect(
      (await specialist.get(`/api/v1${base}/goals?status=ARCHIVED`).expect(200))
        .body.data,
    ).toHaveLength(1);
    expect((await overview().expect(200)).body.data.activeGoalCount).toBe(0);

    const createdNote = await post(specialist, `${base}/notes`, noteInput);
    expect(createdNote.status).toBe(201);
    const note = createdNote.body.data as { id: string; authorId: string };
    expect(note.authorId).toBe(specialistId);
    expect(
      (await parent.get(`/api/v1${base}/notes`).expect(200)).body.data,
    ).toEqual([]);
    expect(
      JSON.stringify(
        (await parent.get(`/api/v1${base}/activities`).expect(200)).body.data,
      ),
    ).not.toContain("EDUCATIONAL_NOTE_CREATED");
    expect(
      (await patch(parent, `${base}/notes/${note.id}`, { body: "Forbidden" }))
        .status,
    ).toBe(404);
    expect(
      (await patch(parent, `${other}/notes/${note.id}`, { body: "Forbidden" }))
        .status,
    ).toBe(404);
    expect(
      (
        await patch(specialist, `${base}/notes/${note.id}`, {
          visibility: "CARE_TEAM",
        })
      ).status,
    ).toBe(200);
    expect(
      (await parent.get(`/api/v1${base}/notes`).expect(200)).body.data,
    ).toEqual([expect.objectContaining({ id: note.id, body: noteInput.body })]);
    const timeline = (
      await specialist.get(`/api/v1${base}/activities`).expect(200)
    ).body.data as Array<{ type: string; childId: string }>;
    expect(timeline.map((event) => event.type)).toEqual([
      "EDUCATIONAL_NOTE_CREATED",
      "LEARNING_GOAL_ARCHIVED",
      "LEARNING_GOAL_UPDATED",
      "LEARNING_GOAL_CREATED",
      "CHILD_PROFILE_CREATED",
    ]);
    expect(timeline.every((event) => event.childId === child)).toBe(true);

    const secondInvitation = await post(parent, `${other}/invitations`, {
      specialistId,
    });
    expect(secondInvitation.status).toBe(201);
    const secondLink = secondInvitation.body.data.invitationId as string;
    expect(
      (await post(specialist, `/children/invitations/${secondLink}/accept`))
        .status,
    ).toBe(200);
    expect(
      (await post(parent, `/children/invitations/${secondLink}/approve`))
        .status,
    ).toBe(200);
    expect((await overview().expect(200)).body.data.patientCount).toBe(2);
    await specialist.get(`/api/v1${other}/goals/${goal.id}`).expect(404);
    expect(
      (
        await patch(specialist, `${other}/goals/${goal.id}`, {
          title: "Wrong child",
        })
      ).status,
    ).toBe(404);
    expect(
      (await post(specialist, `${other}/goals/${goal.id}/archive`)).status,
    ).toBe(404);
    expect(
      (
        await patch(specialist, `${other}/notes/${note.id}`, {
          body: "Wrong child",
        })
      ).status,
    ).toBe(404);
    expect(
      (await post(parent, `${other}/access/${secondLink}/revoke`)).status,
    ).toBe(200);

    let signalPaused!: () => void;
    let resumeWrite!: () => void;
    const paused = new Promise<void>((resolve) => {
      signalPaused = resolve;
    });
    const resume = new Promise<void>((resolve) => {
      resumeWrite = resolve;
    });
    beforeChildLock = () => {
      signalPaused();
      return resume;
    };
    const racingWrite = post(failSpecialist, `${base}/goals`, goalInput);
    await paused;
    const revocations = await Promise.all([
      post(parent, `/children/${child}/access/${invitationId}/revoke`),
      post(parent, `/children/${child}/access/${invitationId}/revoke`),
    ]);
    resumeWrite();
    expect((await racingWrite).status).toBe(403);
    await specialist.get(`/api/v1${base}/goals`).expect(403);
    await specialist.get(`/api/v1${base}/notes`).expect(403);
    await specialist.get(`/api/v1${base}/activities`).expect(403);
    expect(
      (await patch(specialist, `${base}/notes/${note.id}`, noteInput)).status,
    ).toBe(403);
    expect((await overview().expect(200)).body.data).toMatchObject({
      patientCount: 0,
      activeGoalCount: 0,
      activity: [],
    });
    expect(revocations.map((reply) => reply.status).sort()).toEqual([200, 409]);
    expect((await specialist.get(`/api/v1/children/${child}`)).status).toBe(
      404,
    );
    expect((await specialist.get("/api/v1/auth/me")).status).toBe(200);
    const revokedHistory = await specialist
      .get("/api/v1/children/access-history")
      .expect(200);
    expect(revokedHistory.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: invitationId,
          status: "REVOKED",
          grantedAt: expect.any(String),
          closedAt: expect.any(String),
        }),
      ]),
    );
    expect(
      Object.keys(
        revokedHistory.body.data.find(
          (entry: { id: string }) => entry.id === invitationId,
        ),
      ).sort(),
    ).toEqual(
      [
        "acceptedAt",
        "closedAt",
        "createdAt",
        "grantedAt",
        "id",
        "status",
      ].sort(),
    );
    const reinvite = await post(parent, `/children/${child}/invitations`, {
      specialistId,
    });
    expect(reinvite.status).toBe(201);
    const secondId = reinvite.body.data.invitationId as string;
    const competing = await Promise.all([
      post(specialist, `/children/invitations/${secondId}/accept`),
      post(parent, `/children/invitations/${secondId}/cancel`),
    ]);
    expect(competing[1]?.status).toBe(200);
    expect(competing[1]?.body.data.status).toBe("CANCELLED");
    expect([200, 409]).toContain(competing[0]?.status);
    expect(
      (await post(parent, `/children/invitations/${secondId}/approve`)).status,
    ).toBe(409);
    let guardianHistory = await parent
      .get(`/api/v1/children/${child}/access`)
      .expect(200);
    expect(guardianHistory.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: secondId,
          status: "DECLINED",
          history_status: "CANCELLED",
        }),
        expect.objectContaining({
          id: invitationId,
          history_status: "REVOKED",
        }),
      ]),
    );
    expect(
      (await stranger.get(`/api/v1/children/${child}/access`)).status,
    ).toBe(403);
    const cancelledHistory = await specialist
      .get("/api/v1/children/access-history")
      .expect(200);
    expect(cancelledHistory.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: secondId, status: "CANCELLED" }),
      ]),
    );
    const declineInvitation = await post(
      parent,
      `/children/${child}/invitations`,
      { specialistId },
    );
    expect(declineInvitation.status).toBe(201);
    const declinedId = declineInvitation.body.data.invitationId as string;
    const declined = await post(
      specialist,
      `/children/invitations/${declinedId}/decline`,
    );
    expect(declined.status).toBe(200);
    expect(declined.body.data.status).toBe("DECLINED");
    guardianHistory = await parent
      .get(`/api/v1/children/${child}/access`)
      .expect(200);
    expect(guardianHistory.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: declinedId, history_status: "DECLINED" }),
      ]),
    );
    const declinedHistory = await specialist
      .get("/api/v1/children/access-history")
      .expect(200);
    expect(declinedHistory.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: declinedId, status: "DECLINED" }),
      ]),
    );
    await pool.execute(
      "DELETE FROM activity_events WHERE target_kind='CHILD_ACCESS_LINK' AND target_id=? AND event_type='INVITATION_DECLINE'",
      [declinedId],
    );
    const unknownHistory = await specialist
      .get("/api/v1/children/access-history")
      .expect(200);
    expect(unknownHistory.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: declinedId,
          status: "CLOSED_UNSPECIFIED",
        }),
      ]),
    );
    guardianHistory = await parent
      .get(`/api/v1/children/${child}/access`)
      .expect(200);
    expect(guardianHistory.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: declinedId,
          history_status: "CLOSED_UNSPECIFIED",
        }),
      ]),
    );
    const expiring = await post(parent, `/children/${child}/invitations`, {
      specialistId,
    });
    expect(expiring.status).toBe(201);
    const expiredId = expiring.body.data.invitationId as string;
    await pool.execute(
      "UPDATE child_access_links SET created_at=DATE_SUB(CURRENT_TIMESTAMP(6), INTERVAL 2 DAY), expires_at=DATE_SUB(CURRENT_TIMESTAMP(6), INTERVAL 1 DAY) WHERE id=?",
      [expiredId],
    );
    expect(
      (await post(specialist, `/children/invitations/${expiredId}/accept`))
        .status,
    ).toBe(409);
    expect((await specialist.get(`/api/v1/children/${child}`)).status).toBe(
      404,
    );
    expect(
      (await post(parent, `/children/${child}/invitations`, { specialistId }))
        .status,
    ).toBe(201);
    const staleInvite = await post(
      parent,
      `/children/${otherChild}/invitations`,
      { specialistId },
    );
    expect(staleInvite.status).toBe(201);
    const staleId = staleInvite.body.data.invitationId as string;
    await pool.execute(
      "INSERT INTO child_access_links (child_id,user_id,kind,status,created_by,accepted_at,granted_by,granted_at,consent_version) VALUES (?,?,'GUARDIAN','ACTIVE',?,CURRENT_TIMESTAMP(6),?,CURRENT_TIMESTAMP(6),'guardian-declaration-v1')",
      [otherChild, strangerId, strangerId, strangerId],
    );
    let releaseLock!: () => void;
    let lockHeld!: () => void;
    const locked = new Promise<void>((resolve) => {
      lockHeld = resolve;
    });
    const release = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    const removal = inTransaction(pool, async (c) => {
      await c.execute("SELECT id FROM child_profiles WHERE id=? FOR UPDATE", [
        otherChild,
      ]);
      lockHeld();
      await release;
      await c.execute(
        "UPDATE child_access_links SET status='REVOKED',closed_by=?,closed_at=CURRENT_TIMESTAMP(6) WHERE child_id=? AND user_id=? AND kind='GUARDIAN' AND status='ACTIVE'",
        [strangerId, otherChild, parentId],
      );
    });
    await locked;
    const staleAcceptance = post(
      specialist,
      `/children/invitations/${staleId}/accept`,
    );
    releaseLock();
    await removal;
    expect((await staleAcceptance).status).toBe(403);
    expect(
      (await specialist.get(`/api/v1/children/${otherChild}`)).status,
    ).toBe(404);
  });
});
