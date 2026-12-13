import { mediaObjectExists } from "../media/media.routes.js";
import { Ajv } from "ajv";
import { Router, type Request, type Response } from "express";
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import {
  isPersonalAsset,
  matchingConfigurationSchema,
  type MatchingConfiguration,
  type MediaType,
} from "@mindora/shared";
import { recordPatientEvent } from "../activities/activities.repository.js";
import { AuthError } from "../auth/auth-error.js";
import {
  requireRole,
  type createAuthMiddleware,
} from "../auth/auth.middleware.js";
import { isMatchingConfiguration } from "../matching/matching-config.js";
import { matchingSensory } from "../matching/matching.routes.js";
import {
  invalid,
  missing,
  ok,
  recordId,
  rows,
  withPatient,
} from "../specialist-workspace/patient-access.js";

const draft = JSON.parse(JSON.stringify(matchingConfigurationSchema));
const trial = draft.properties.trials.items.properties;
draft.properties.trials.minItems = 0;
trial.options.minItems = 0;
for (const stimulus of [
  trial.sample,
  trial.options.items.properties.stimulus,
]) {
  for (const option of stimulus.oneOf) {
    for (const key of ["label", "text"]) {
      if (option.properties[key])
        option.properties[key] = {
          type: "string",
          maxLength: option.properties[key].maxLength,
        };
    }
  }
}
trial.instruction = { type: "string", maxLength: 240 };
trial.correctOptionId = { type: "string", pattern: "^[a-zA-Z0-9_-]{0,40}$" };
const validDraft = new Ajv({
  ownProperties: true,
}).compile<MatchingConfiguration>(draft);

function draftConfig(value: unknown) {
  if (
    !validDraft(value) ||
    new Set(value.trials.map((item) => item.id)).size !== value.trials.length ||
    value.trials.some(
      (item) =>
        new Set(item.options.map((option) => option.id)).size !==
          item.options.length ||
        (item.correctOptionId &&
          !item.options.some((option) => option.id === item.correctOptionId)),
    )
  )
    throw invalid("Check the lesson title, trial fields and answer choices.");
  recordId(value.learningGoalId);
  return value;
}

function input(
  value: unknown,
  keys: string[],
  optional: string[] = [],
): Record<string, unknown> {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some(
      (key) => !keys.includes(key) && !optional.includes(key),
    ) ||
    keys.some((key) => !Object.hasOwn(value, key))
  )
    throw invalid("Unexpected or missing fields.");
  return value as Record<string, unknown>;
}

function description(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.length > 2000)
    throw invalid("Keep the description within 2,000 characters.");
  return value.trim() || null;
}

async function references(
  c: PoolConnection,
  config: MatchingConfiguration,
  child: string,
  retained: ReadonlySet<string> = new Set(),
) {
  const ids = new Map<string, MediaType>();
  function add(key: string, type: MediaType) {
    if (!isPersonalAsset(key)) return;
    const id = recordId(key.slice(6));
    if (ids.has(id) && ids.get(id) !== type)
      throw invalid("The media type does not match the lesson field.");
    ids.set(id, type);
  }
  for (const trial of config.trials) {
    if (trial.instructionAudio) add(trial.instructionAudio, "AUDIO");
    for (const stimulus of [
      trial.sample,
      ...trial.options.map((option) => option.stimulus),
    ]) {
      if (stimulus.type === "IMAGE") add(stimulus.asset, "IMAGE");
    }
  }
  if (!ids.size) return [];
  const assets = await rows(
    c,
    `SELECT id, scope, child_id, type, status, object_key, byte_size FROM media_assets
    WHERE id IN (${Array.from(ids, () => "?").join(",")}) ORDER BY id FOR UPDATE`,
    [...ids.keys()],
  );
  if (
    assets.length !== ids.size ||
    assets.some(
      (asset) =>
        (asset.scope !== "SYSTEM" && asset.child_id !== child) ||
        ids.get(asset.id) !== asset.type ||
        (asset.status !== "READY" &&
          !(asset.status === "RETIRED" && retained.has(asset.id))),
    )
  )
    throw invalid(
      "A media asset is unavailable or does not match its lesson field.",
    );
  if ((await Promise.all(assets.map(mediaObjectExists))).includes(false))
    throw invalid("A lesson media file is unavailable.");
  return [...ids.keys()];
}

async function writeEdges(c: PoolConnection, version: string, ids: string[]) {
  await c.execute(
    "DELETE FROM lesson_version_media WHERE lesson_version_id=?",
    [version],
  );
  for (const id of ids) {
    await c.execute(
      "INSERT INTO lesson_version_media (lesson_version_id,media_asset_id) VALUES (?,?)",
      [version, id],
    );
  }
}

const conflict = (message: string) =>
  new AuthError(409, "INVALID_LESSON_STATE", message);
const versionFields = `id, lesson_id AS lessonId, version_number AS number, status, configuration,
  CASE WHEN status='DRAFT' THEN (SELECT l.description FROM lessons l WHERE l.id=lesson_versions.lesson_id)
    ELSE JSON_VALUE(publication_snapshot, '$.description' RETURNING CHAR(2000)) END AS description,
  DATE_FORMAT(updated_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS revision`;

async function goal(c: PoolConnection, child: string, id: string) {
  const [result] = await rows(
    c,
    "SELECT title, description, category FROM learning_goals WHERE id=? AND child_id=? AND status='ACTIVE' FOR UPDATE",
    [id, child],
  );
  if (!result) throw invalid("Select an active learning goal for this child.");
  return result;
}

async function lastId(c: PoolConnection): Promise<string> {
  const [row] = await rows(c, "SELECT CAST(LAST_INSERT_ID() AS CHAR) id");
  return row!.id;
}

async function lesson(c: PoolConnection, child: string, id: string) {
  const [result] = await rows(
    c,
    `SELECT l.*, g.status AS templateStatus, g.current_schema_version AS schemaVersion
    FROM lessons l JOIN game_templates g ON g.id=l.template_id AND g.engine_key='MATCHING'
    WHERE l.id=? AND l.child_id=? FOR UPDATE`,
    [id, child],
  );
  if (!result) throw missing();
  return result;
}

function assertEditable(record: RowDataPacket) {
  if (
    record.status !== "ACTIVE" ||
    record.templateStatus !== "ENABLED" ||
    record.schemaVersion !== 2
  )
    throw conflict(
      "This lesson or Matching template is unavailable for authoring.",
    );
}

async function version(
  c: PoolConnection,
  child: string,
  id: string,
  lessonId: string,
) {
  const [result] = await rows(
    c,
    `SELECT ${versionFields} FROM lesson_versions WHERE id=? AND child_id=? AND lesson_id=? AND schema_version=2 FOR UPDATE`,
    [id, child, lessonId],
  );
  if (!result) throw missing();
  return result;
}

async function addDraft(
  c: PoolConnection,
  child: string,
  lessonId: string,
  actor: string,
  config: MatchingConfiguration,
  retained?: ReadonlySet<string>,
) {
  const [{ number }] = (await rows(
    c,
    "SELECT COALESCE(MAX(version_number),0)+1 AS number FROM lesson_versions WHERE lesson_id=?",
    [lessonId],
  )) as [{ number: number }];
  config.metadata.configurationVersion = Number(number);
  const ids = await references(c, config, child, retained);
  await c.execute(
    `INSERT INTO lesson_versions (lesson_id,child_id,version_number,schema_version,configuration,created_by)
    VALUES (?,?,?,2,?,?)`,
    [lessonId, child, number, JSON.stringify(config), actor],
  );
  const id = await lastId(c);
  await writeEdges(c, id, ids);
  return version(c, child, id, lessonId);
}

const assignmentsSql = `SELECT a.id, a.lesson_version_id AS versionId, a.status,
  CASE WHEN EXISTS (SELECT 1 FROM learning_sessions s WHERE s.assignment_id=a.id AND s.status='COMPLETED') THEN 'COMPLETED'
    WHEN EXISTS (SELECT 1 FROM learning_sessions s WHERE s.assignment_id=a.id) THEN 'IN_PROGRESS'
    ELSE 'ASSIGNED' END AS progress FROM assignments a`;

export function createLessonStudioRouter(
  pool: Pool,
  auth: ReturnType<typeof createAuthMiddleware>,
) {
  const router = Router();
  const protect = [auth.requireAuthentication, requireRole("SPECIALIST")];
  const patient = withPatient(pool);
  const studio = "/children/:childId/lessons";
  const revisions = studio + "/:lessonId/versions";
  const revision = revisions + "/:versionId";
  const assignments = "/children/:childId/assignments";
  router.use([studio, assignments], (_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });

  router.get(studio, protect, async (req: Request, res: Response) => {
    ok(
      res,
      await patient(req, "specialistAccess", async (c, child) => {
        const lessons = await rows(
          c,
          `SELECT l.id, l.title, l.goal_id AS goalId FROM lessons l
        JOIN game_templates g ON g.id=l.template_id WHERE l.child_id=? AND g.engine_key='MATCHING' ORDER BY l.id DESC`,
          [child],
        );
        const versions = await rows(
          c,
          `SELECT ${versionFields} FROM lesson_versions WHERE child_id=? AND schema_version=2 ORDER BY version_number DESC`,
          [child],
        );
        const [sensory] = await rows(
          c,
          "SELECT settings FROM sensory_profiles WHERE child_id=?",
          [child],
        );
        return {
          lessons: lessons.map((item) => ({
            ...item,
            versions: versions.filter((v) => v.lessonId === item.id),
          })),
          assignments: await rows(
            c,
            assignmentsSql + " WHERE a.child_id=? ORDER BY a.id DESC",
            [child],
          ),
          sensory: matchingSensory(sensory?.settings ?? {}),
        };
      }),
    );
  });

  router.post(studio, protect, async (req: Request, res: Response) => {
    const body = input(req.body, ["configuration"], ["description"]);
    const config = draftConfig(body.configuration);
    const summary = description(body.description);
    ok(
      res,
      await patient(req, "specialistAccess", async (c, child, actor) => {
        await goal(c, child, config.learningGoalId);
        const [template] = await rows(
          c,
          "SELECT id FROM game_templates WHERE engine_key='MATCHING' AND status='ENABLED' AND current_schema_version=2 FOR UPDATE",
        );
        if (!template) throw conflict("Matching is unavailable.");
        await c.execute(
          "INSERT INTO lessons (child_id,goal_id,template_id,created_by,title,description) VALUES (?,?,?,?,?,?)",
          [
            child,
            config.learningGoalId,
            template.id,
            actor,
            config.title,
            summary,
          ],
        );
        const id = await lastId(c);
        const created = await addDraft(c, child, id, actor, config);
        await recordPatientEvent(
          c,
          actor,
          child,
          "LESSON_CREATED",
          "LESSON",
          id,
        );
        return created;
      }),
      201,
    );
  });

  router.post(revisions, protect, async (req: Request, res: Response) => {
    const base = recordId(input(req.body, ["versionId"]).versionId);
    const id = recordId(req.params.lessonId);
    ok(
      res,
      await patient(req, "specialistAccess", async (c, child, actor) => {
        const record = await lesson(c, child, id);
        assertEditable(record);
        await goal(c, child, record.goal_id);
        const source = await version(c, child, base, id);
        if (
          source.status !== "PUBLISHED" ||
          !isMatchingConfiguration(source.configuration)
        )
          throw invalid("Select a published Matching version.");
        const [existing] = await rows(
          c,
          `SELECT ${versionFields} FROM lesson_versions WHERE lesson_id=? AND draft_slot=1 FOR UPDATE`,
          [id],
        );
        if (existing) return existing;
        const edges = await rows(
          c,
          "SELECT media_asset_id FROM lesson_version_media WHERE lesson_version_id=?",
          [base],
        );
        await c.execute("UPDATE lessons SET title=?,description=? WHERE id=?", [
          source.configuration.title,
          source.description,
          id,
        ]);
        return addDraft(
          c,
          child,
          id,
          actor,
          source.configuration,
          new Set(edges.map((edge) => edge.media_asset_id)),
        );
      }),
    );
  });

  router.patch(revision, protect, async (req: Request, res: Response) => {
    const body = input(
      req.body,
      ["configuration", "revision"],
      ["description"],
    );
    const config = draftConfig(body.configuration);
    const id = recordId(req.params.lessonId);
    const vid = recordId(req.params.versionId);
    ok(
      res,
      await patient(req, "specialistAccess", async (c, child) => {
        const record = await lesson(c, child, id);
        assertEditable(record);
        const stored = await version(c, child, vid, id);
        if (stored.status !== "DRAFT" || stored.revision !== body.revision)
          throw conflict("This draft changed. Reopen it before saving.");
        await goal(c, child, config.learningGoalId);
        if (
          record.goal_id !== config.learningGoalId &&
          (
            await rows(
              c,
              "SELECT id FROM lesson_versions WHERE lesson_id=? AND status<>'DRAFT' LIMIT 1",
              [id],
            )
          ).length
        )
          throw invalid("The goal is fixed after the first publication.");
        config.metadata.configurationVersion = stored.number;
        const edges = await rows(
          c,
          "SELECT media_asset_id FROM lesson_version_media WHERE lesson_version_id=?",
          [vid],
        );
        const ids = await references(
          c,
          config,
          child,
          new Set(edges.map((edge) => edge.media_asset_id)),
        );
        const summary = Object.hasOwn(body, "description")
          ? description(body.description)
          : record.description;
        await c.execute(
          "UPDATE lessons SET title=?,goal_id=?,description=? WHERE id=?",
          [config.title, config.learningGoalId, summary, id],
        );
        await c.execute(
          "UPDATE lesson_versions SET configuration=?, updated_at=GREATEST(UTC_TIMESTAMP(6),updated_at + INTERVAL 1 MICROSECOND) WHERE id=?",
          [JSON.stringify(config), vid],
        );
        await writeEdges(c, vid, ids);
        return version(c, child, vid, id);
      }),
    );
  });

  router.post(
    revision + "/publish",
    protect,
    async (req: Request, res: Response) => {
      const body = input(req.body, ["revision"]);
      const id = recordId(req.params.lessonId);
      const vid = recordId(req.params.versionId);
      ok(
        res,
        await patient(req, "specialistAccess", async (c, child, actor) => {
          const record = await lesson(c, child, id);
          const stored = await version(c, child, vid, id);
          if (stored.status === "PUBLISHED") return stored;
          assertEditable(record);
          if (stored.status !== "DRAFT" || stored.revision !== body.revision)
            throw conflict("This draft changed. Reopen it before publishing.");
          const activeGoal = await goal(c, child, record.goal_id);
          const config: unknown = stored.configuration;
          if (
            !isMatchingConfiguration(config) ||
            config.learningGoalId !== record.goal_id ||
            config.metadata.configurationVersion !== stored.number
          )
            throw invalid(
              "Complete all trials, instructions, and correct answers before publishing.",
            );
          const ids = await references(c, config, child);
          await writeEdges(c, vid, ids);
          const snapshot = {
            title: config.title,
            description: record.description,
            goal: activeGoal,
          };
          await c.execute(
            `UPDATE lesson_versions SET status='PUBLISHED',published_at=UTC_TIMESTAMP(6),published_by=?,
        publication_snapshot=? WHERE id=?`,
            [actor, JSON.stringify(snapshot), vid],
          );
          await recordPatientEvent(
            c,
            actor,
            child,
            "VERSION_PUBLISHED",
            "LESSON_VERSION",
            vid,
          );
          return version(c, child, vid, id);
        }),
      );
    },
  );

  router.get(assignments, protect, async (req: Request, res: Response) => {
    ok(
      res,
      await patient(req, "specialistAccess", (c, child) =>
        rows(c, assignmentsSql + " WHERE a.child_id=? ORDER BY a.id DESC", [
          child,
        ]),
      ),
    );
  });

  router.post(assignments, protect, async (req: Request, res: Response) => {
    const vid = recordId(input(req.body, ["versionId"]).versionId);
    ok(
      res,
      await patient(req, "specialistAccess", async (c, child, actor) => {
        const [owner] = await rows(
          c,
          "SELECT lesson_id FROM lesson_versions WHERE id=? AND child_id=?",
          [vid, child],
        );
        if (!owner) throw missing();
        const record = await lesson(c, child, owner.lesson_id);
        const stored = await version(c, child, vid, record.id);
        const [existing] = await rows(
          c,
          "SELECT id,status FROM assignments WHERE child_id=? AND lesson_version_id=? AND open_slot=1 FOR UPDATE",
          [child, vid],
        );
        if (existing) return existing;
        assertEditable(record);
        await goal(c, child, record.goal_id);
        if (
          stored.status !== "PUBLISHED" ||
          !isMatchingConfiguration(stored.configuration)
        )
          throw invalid("Select a published Matching version.");
        const ids = await references(c, stored.configuration, child);
        const edges = await rows(
          c,
          "SELECT media_asset_id FROM lesson_version_media WHERE lesson_version_id=?",
          [vid],
        );
        if (
          ids.length !== edges.length ||
          edges.some((edge) => !ids.includes(edge.media_asset_id))
        )
          throw invalid("Published media references are inconsistent.");
        await c.execute(
          "INSERT INTO assignments (child_id,lesson_version_id,assigned_by) VALUES (?,?,?)",
          [child, vid, actor],
        );
        const id = await lastId(c);
        await recordPatientEvent(
          c,
          actor,
          child,
          "LESSON_ASSIGNED",
          "ASSIGNMENT",
          id,
        );
        return { id, status: "OPEN" };
      }),
    );
  });

  router.post(
    assignments + "/:assignmentId/status",
    protect,
    async (req: Request, res: Response) => {
      const id = recordId(req.params.assignmentId);
      const { status } = input(req.body, ["status"]);
      if (status !== "CANCELLED" && status !== "ARCHIVED")
        throw invalid("Choose a valid assignment status.");
      ok(
        res,
        await patient(req, "specialistAccess", async (c, child) => {
          const [assignment] = await rows(
            c,
            "SELECT status FROM assignments WHERE id=? AND child_id=? FOR UPDATE",
            [id, child],
          );
          if (!assignment) throw missing();
          if (assignment.status === status) return { id, status };
          if (assignment.status === "ARCHIVED")
            throw conflict("Archived assignments are closed.");
          await c.execute("UPDATE assignments SET status=? WHERE id=?", [
            status,
            id,
          ]);
          await c.execute(
            `UPDATE learning_sessions SET status='TERMINATED',ended_at=UTC_TIMESTAMP(6)
        WHERE assignment_id=? AND child_id=? AND status IN ('IN_PROGRESS','PAUSED')`,
            [id, child],
          );
          return { id, status };
        }),
      );
    },
  );

  return router;
}
