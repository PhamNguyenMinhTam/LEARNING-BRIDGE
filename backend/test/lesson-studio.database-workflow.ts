import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { MatchingConfiguration } from "@mindora/shared";
import type { Pool, RowDataPacket } from "mysql2/promise";
import type request from "supertest";
import { expect } from "vitest";

type Agent = ReturnType<typeof request.agent>;

export async function verifyLessonStudio(
  pool: Pool,
  origin: string,
  fixture: {
    childId: string;
    otherChild: string;
    goal: string;
    otherGoal: string;
    specialistLink: string;
    demo: MatchingConfiguration;
  },
  specialist: Agent,
  parent: Agent,
  stranger: Agent,
  storage: string,
) {
  const base = "/children/" + fixture.childId;
  const studio = base + "/lessons";
  const tokens = new WeakMap<Agent, string>();
  async function write(
    agent: Agent,
    path: string,
    method: "post" | "patch" = "post",
  ) {
    let token = tokens.get(agent);
    if (!token) {
      token = (await agent.get("/api/v1/auth/csrf").expect(200)).body.data
        .csrfToken;
      tokens.set(agent, token!);
    }
    return {
      request: agent[method]("/api/v1" + path)
        .set("Origin", origin)
        .set("X-CSRF-Token", token!),
    };
  }
  const post = async (agent: Agent, path: string, value: object = {}) =>
    (await write(agent, path)).request.send(value);
  const patch = async (path: string, value: object) =>
    (await write(specialist, path, "patch")).request.send(value);
  async function upload(
    agent: Agent,
    owner: string,
    type: string,
    data: Buffer,
    title: string,
  ) {
    return (
      await write(agent, "/children/" + owner + "/media-assets?type=" + type)
    ).request
      .set("Content-Type", "application/octet-stream")
      .set(
        "X-Media-Metadata",
        encodeURIComponent(JSON.stringify({ title, tags: ["synthetic"] })),
      )
      .send(data);
  }
  // Sharp generates a fresh synthetic pixel with a valid encoder and EXIF metadata.
  const { default: sharp } = await import("sharp");
  const image = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "orange" },
  })
    .withExif({ IFD0: { Artist: "Synthetic metadata" } })
    .png()
    .toBuffer();
  const audio = await readFile(
    new URL("../../frontend/public/matching/animals.wav", import.meta.url),
  );
  const photoResult = await upload(
    specialist,
    fixture.childId,
    "IMAGE",
    image,
    "Synthetic orange square",
  );
  expect(photoResult.status, JSON.stringify(photoResult.body)).toBe(201);
  const soundResult = await upload(
    parent,
    fixture.childId,
    "AUDIO",
    audio,
    "Synthetic instructions",
  );
  expect(soundResult.status, JSON.stringify(soundResult.body)).toBe(201);
  const other = await upload(
    stranger,
    fixture.otherChild,
    "IMAGE",
    image,
    "Unrelated image",
  );
  expect(other.status, JSON.stringify(other.body)).toBe(201);
  const photo = photoResult.body.data.id as `media-${string}`;
  const sound = soundResult.body.data.id as `media-${string}`;
  const photoPath = "/media-assets/" + photo.slice(6);
  const soundPath = "/media-assets/" + sound.slice(6);
  await stranger.get("/api/v1" + photoPath + "/content").expect(403);
  await specialist
    .get(
      "/api/v1/media-assets/" +
        String(other.body.data.id).slice(6) +
        "/content",
    )
    .expect(403);
  await specialist
    .get("/api/v1" + soundPath + "/content")
    .expect(200)
    .expect("Content-Type", /audio\/wav/);
  const retrieved = await specialist
    .get("/api/v1" + photoPath + "/content")
    .expect(200)
    .expect("Cache-Control", "private, no-store");
  expect(retrieved.headers["content-type"]).toMatch(/image\/webp/);
  const [assetRows] = await pool.execute<RowDataPacket[]>(
    "SELECT object_key,byte_size FROM media_assets WHERE id=?",
    [photo.slice(6)],
  );
  const storedImage = await readFile(join(storage, assetRows[0]!.object_key));
  expect(storedImage.length).toBe(Number(assetRows[0]!.byte_size));
  expect((await sharp(storedImage).metadata()).exif).toBeUndefined();
  expect(
    (
      await upload(
        specialist,
        fixture.childId,
        "IMAGE",
        Buffer.from("<svg/>"),
        "Unsupported",
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await upload(
        specialist,
        fixture.childId,
        "IMAGE",
        Buffer.alloc(1024 * 1024 + 1),
        "Oversize",
      )
    ).status,
  ).toBe(413);
  expect(
    (
      await patch(photoPath, {
        title: "Updated name",
        tags: ["shape"],
        scope: "SYSTEM",
      })
    ).status,
  ).toBe(400);
  expect(
    (await patch(photoPath, { title: "Updated name", tags: ["shape"] })).body
      .data.title,
  ).toBe("Updated name");

  const configuration = structuredClone(fixture.demo);
  configuration.title = "Newly authored studio integration lesson";
  configuration.trials = configuration.trials.slice(0, 2);
  configuration.trials[0]!.sample = {
    type: "IMAGE",
    asset: photo,
    label: "Orange square",
  };
  configuration.trials[0]!.instructionAudio = sound;
  configuration.trials[0]!.options[0]!.stimulus = {
    type: "IMAGE",
    asset: photo,
    label: "Orange square",
  };
  expect((await post(parent, studio, { configuration })).status).toBe(403);
  await specialist
    .post("/api/v1" + studio)
    .send({ configuration })
    .expect(403);
  expect(
    (
      await post(specialist, studio, {
        configuration: { ...configuration, learningGoalId: fixture.otherGoal },
      })
    ).status,
  ).toBe(400);
  const incomplete = { ...configuration, trials: [] };
  const created = await post(specialist, studio, { configuration: incomplete });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const v1 = created.body.data;
  const path = studio + "/" + v1.lessonId + "/versions/" + v1.id;
  expect(
    (await post(specialist, path + "/publish", { revision: v1.revision }))
      .status,
  ).toBe(400);
  expect(
    (await post(specialist, base + "/assignments", { versionId: v1.id }))
      .status,
  ).toBe(400);
  expect(
    (
      await post(specialist, studio, {
        configuration,
        childId: fixture.otherChild,
      })
    ).status,
  ).toBe(400);
  const invalidMedia = structuredClone(configuration);
  invalidMedia.trials[0]!.sample = {
    type: "IMAGE",
    asset: other.body.data.id,
    label: "Unrelated",
  };
  expect(
    (await patch(path, { configuration: invalidMedia, revision: v1.revision }))
      .status,
  ).toBe(400);
  const saved = await patch(path, { configuration, revision: v1.revision });
  expect(saved.status, JSON.stringify(saved.body)).toBe(200);
  expect(
    (await patch(path, { configuration, revision: v1.revision })).status,
  ).toBe(409);
  const listing = await specialist.get("/api/v1" + studio).expect(200);
  expect(
    listing.body.data.lessons.find(
      (row: { id: string }) => row.id === v1.lessonId,
    ).versions[0].configuration,
  ).toEqual(configuration);
  const published = await post(specialist, path + "/publish", {
    revision: saved.body.data.revision,
  });
  expect(published.status, JSON.stringify(published.body)).toBe(200);
  expect(published.body.data.status).toBe("PUBLISHED");
  expect(
    (
      await post(specialist, path + "/publish", {
        revision: saved.body.data.revision,
      })
    ).body.data.id,
  ).toBe(v1.id);
  expect(
    (
      await patch(path, {
        configuration,
        revision: published.body.data.revision,
      })
    ).status,
  ).toBe(409);
  const assigned = await post(specialist, base + "/assignments", {
    versionId: v1.id,
  });
  expect(assigned.status, JSON.stringify(assigned.body)).toBe(200);
  const assignment = assigned.body.data.id;
  expect(
    (await post(specialist, base + "/assignments", { versionId: v1.id })).body
      .data.id,
  ).toBe(assignment);
  expect(
    (await post(parent, base + "/assignments", { versionId: v1.id })).status,
  ).toBe(403);
  expect(
    (
      await post(
        specialist,
        "/children/" + fixture.otherChild + "/assignments",
        { versionId: v1.id },
      )
    ).status,
  ).toBe(403);
  const cloned = await post(
    specialist,
    studio + "/" + v1.lessonId + "/versions",
    { versionId: v1.id },
  );
  expect(cloned.status, JSON.stringify(cloned.body)).toBe(200);
  const v2 = cloned.body.data;
  expect(v2).toMatchObject({ number: 2, status: "DRAFT" });
  const second = structuredClone(configuration);
  second.title += " (revised)";
  const secondPath = studio + "/" + v1.lessonId + "/versions/" + v2.id;
  const savedSecond = await patch(secondPath, {
    configuration: second,
    revision: v2.revision,
  });
  expect(savedSecond.status).toBe(200);
  const publishedSecond = await post(specialist, secondPath + "/publish", {
    revision: savedSecond.body.data.revision,
  });
  expect(publishedSecond.status).toBe(200);
  const [edges] = await pool.execute<RowDataPacket[]>(
    "SELECT media_asset_id FROM lesson_version_media WHERE lesson_version_id=? ORDER BY media_asset_id",
    [v1.id],
  );
  expect(edges.map((row) => row.media_asset_id)).toEqual([
    photo.slice(6),
    sound.slice(6),
  ]);

  // Retirement closes the library URL while existing assignments retain exact bytes.
  expect((await post(specialist, photoPath + "/archive")).status).toBe(200);
  await parent.get("/api/v1" + photoPath + "/content").expect(404);
  expect(
    (await post(specialist, base + "/assignments", { versionId: v2.id }))
      .status,
  ).toBe(400);
  const started = await post(
    parent,
    base + "/matching-assignments/" + assignment + "/sessions",
    { key: randomUUID() },
  );
  expect(started.status, JSON.stringify(started.body)).toBe(201);
  const session = started.body.data;
  expect(session.lessonVersionId).toBe(v1.id);
  const sessionPath = base + "/matching-sessions/" + session.id;
  await parent
    .get("/api/v1" + sessionPath + "/media/" + photo.slice(6))
    .expect(200);
  await parent
    .get("/api/v1" + sessionPath + "/media/" + sound.slice(6))
    .expect(200);
  await parent
    .get(
      "/api/v1" + sessionPath + "/media/" + String(other.body.data.id).slice(6),
    )
    .expect(404);
  for (const trial of configuration.trials) {
    const result = await post(parent, sessionPath + "/trials", {
      key: randomUUID(),
      kind: "answer",
      trialId: trial.id,
      optionId: trial.correctOptionId,
      priorAttempts: 0,
    });
    expect(result.body.data.outcome.correct).toBe(true);
  }
  expect((await post(parent, sessionPath + "/complete")).body.data.status).toBe(
    "COMPLETED",
  );
  const [historical] = await pool.execute<RowDataPacket[]>(
    `SELECT a.lesson_version_id, s.status, r.final_correct FROM learning_sessions s
    JOIN assignments a ON a.id=s.assignment_id JOIN trial_results r ON r.session_id=s.id WHERE s.id=?`,
    [session.id],
  );
  expect(historical).toEqual(
    Array.from({ length: 2 }, () => ({
      lesson_version_id: v1.id,
      status: "COMPLETED",
      final_correct: 1,
    })),
  );
  const history = "/api/v1" + base + "/learning-journey";
  const parentAssignments = await parent
    .get("/api/v1" + base + "/parent-assignments")
    .expect(200);
  expect(parentAssignments.body.data).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: assignment,
        version: 1,
        eligible: true,
        recentPractice: expect.any(String),
      }),
    ]),
  );
  const original = (await parent.get(history + "/" + session.id).expect(200))
    .body.data;
  expect(original).toMatchObject({
    versionId: v1.id,
    version: 1,
    metrics: { attempted: 2, firstCorrect: 2 },
  });
  expect(
    (await specialist.get(history + "/" + session.id).expect(200)).body.data,
  ).toEqual(original);
  expect(
    (await specialist.get(history + "?versionId=" + v2.id).expect(200)).body
      .data,
  ).toEqual([]);

  // Queue a write behind the same child lock used by revocation.
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      "SELECT id FROM child_profiles WHERE id=? FOR UPDATE",
      [fixture.childId],
    );
    const pending = post(specialist, studio, { configuration: incomplete });
    await connection.execute(
      "UPDATE child_access_links SET status='REVOKED',closed_by=granted_by,closed_at=UTC_TIMESTAMP(6) WHERE id=?",
      [fixture.specialistLink],
    );
    await connection.commit();
    expect((await pending).status).toBe(403);
    await specialist.get("/api/v1" + soundPath + "/content").expect(403);
    await specialist.get(history + "/" + session.id).expect(403);
    expect(
      (await patch(soundPath, { title: "Revoked", tags: [] })).status,
    ).toBe(403);
    expect(
      (
        await post(specialist, secondPath + "/publish", {
          revision: savedSecond.body.data.revision,
        })
      ).status,
    ).toBe(403);
  } finally {
    await connection.rollback();
    connection.release();
  }
}
