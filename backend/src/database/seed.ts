import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Connection, RowDataPacket } from "mysql2/promise";
import { verifyTarget, withDatabaseLock } from "./admin.js";

const templates = ["MATCHING", "SORTING", "LISTENING"] as const;
const digest = (value: string) => createHash("sha256").update(value).digest();
const key = (value: string) => digest(value).subarray(0, 16);

export async function seedDatabase(
  connection: Connection,
  database: string,
  demo: boolean,
) {
  await verifyTarget(connection, database, process.env.NODE_ENV);
  await withDatabaseLock(connection, database + ":migrations", async () => {
    await connection.beginTransaction();
    try {
      for (const engine of templates) {
        await connection.execute(
          `INSERT INTO game_templates (engine_key, display_name, description, status, current_schema_version)
           SELECT ?, ?, ?, 'DISABLED', 1 FROM DUAL
           WHERE NOT EXISTS (SELECT 1 FROM game_templates WHERE engine_key = ?)`,
          [
            engine,
            engine[0] + engine.slice(1).toLowerCase(),
            "Registry entry for future engine support.",
            engine,
          ],
        );
      }
      await connection.execute(
        "UPDATE game_templates SET status = 'ENABLED', current_schema_version = 2 WHERE engine_key = 'MATCHING' AND current_schema_version = 1",
      );
      await connection.execute(
        "UPDATE game_templates SET status = 'DISABLED' WHERE engine_key IN ('SORTING', 'LISTENING') AND status <> 'DISABLED'",
      );
      if (demo) await seedDemo(connection);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  });
}

async function seedDemo(connection: Connection) {
  async function insert(
    sql: string,
    values: (string | number | Buffer | null)[],
  ) {
    await connection.execute(sql, values);
    const [rows] = await connection.query<RowDataPacket[]>(
      "SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id",
    );
    if (!rows[0]) throw new Error("Could not read the inserted fixture ID.");
    return rows[0].id as string;
  }

  // This reserved account is committed with the whole fixture or rolled back with it.
  const [existing] = await connection.execute<RowDataPacket[]>(
    "SELECT 1 FROM users WHERE email_normalized = ?",
    ["demo.parent.one@mindora.invalid"],
  );
  if (existing.length) return;

  async function account(name: string, local: string, role: string) {
    return insert(
      "INSERT INTO users (display_name, email_normalized, role, status) VALUES (?, ?, ?, 'DISABLED')",
      [name, "demo." + local + "@mindora.invalid", role],
    );
  }
  const parentOne = await account("Riley Example", "parent.one", "PARENT");
  const parentTwo = await account("Morgan Example", "parent.two", "PARENT");
  const specialistOne = await account(
    "Casey Example",
    "specialist.one",
    "SPECIALIST",
  );
  const specialistTwo = await account(
    "Avery Example",
    "specialist.two",
    "SPECIALIST",
  );
  const historyTime = "2025-01-15 10:00:00";
  const closedTime = "2025-01-15 10:10:00";
  const exploreStart = "2025-01-15 10:15:00";
  const exploreEnd = "2025-01-15 10:20:00";
  const revisionTime = "2025-01-15 10:30:00";
  async function link(
    child: string,
    guardian: string,
    user: string,
    kind: string,
    revoked = false,
  ) {
    await connection.execute(
      `INSERT INTO child_access_links
        (child_id, user_id, kind, status, created_by, created_at, accepted_at, granted_by,
         granted_at, consent_version, closed_by, closed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo-v1', ?, ?)`,
      [
        child,
        user,
        kind,
        revoked ? "REVOKED" : "ACTIVE",
        guardian,
        historyTime,
        historyTime,
        guardian,
        historyTime,
        revoked ? guardian : null,
        revoked ? closedTime : null,
      ],
    );
  }

  const cases = [
    {
      name: "Juniper Example",
      goal: "Animal recognition",
      category: "recognition",
      guardian: parentOne,
      specialist: specialistOne,
      volume: 15,
      contrast: "standard",
    },
    {
      name: "Rowan Example",
      goal: "Shape identification",
      category: "identification",
      guardian: parentOne,
      specialist: specialistTwo,
      volume: 0,
      contrast: "high",
    },
    {
      name: "Robin Example",
      goal: "Identify familiar household objects",
      category: "identification",
      guardian: parentTwo,
      specialist: specialistTwo,
      volume: 25,
      contrast: "standard",
    },
  ];
  const profiles = [];
  for (const fixture of cases) {
    const child = await insert(
      "INSERT INTO child_profiles (display_name, created_by, enrollment_key, enrollment_digest, created_at) VALUES (?, ?, ?, ?, ?)",
      [
        fixture.name,
        fixture.guardian,
        key(fixture.name),
        digest(fixture.name),
        historyTime,
      ],
    );
    await link(child, fixture.guardian, fixture.guardian, "GUARDIAN");
    await link(child, fixture.guardian, fixture.specialist, "SPECIALIST");
    const goal = await insert(
      "INSERT INTO learning_goals (child_id, created_by, title, category, created_at) VALUES (?, ?, ?, ?, ?)",
      [child, fixture.specialist, fixture.goal, fixture.category, historyTime],
    );
    const settings = {
      theme: "neutral",
      backgroundPalette: "plain",
      contrast: fixture.contrast,
      imageScale: fixture.contrast === "high" ? 1.25 : 1,
      decorationLevel: "low",
      audioVolume: fixture.volume,
      instructionAudio: false,
      motionLevel: "reduced",
      mascotVisible: false,
      instructionPresentation: "text_visual",
      reducedMotion: true,
    };
    await connection.execute(
      "INSERT INTO sensory_profiles (child_id, settings, updated_by, created_at) VALUES (?, ?, ?, ?)",
      [child, JSON.stringify(settings), fixture.guardian, historyTime],
    );
    profiles.push({ child, goal, settings });
  }
  const [profile] = profiles;
  const [animalCase] = cases;
  if (!profile || !animalCase)
    throw new Error("Missing the animal recognition fixture.");
  const { child, goal, settings } = profile;
  await link(child, parentOne, specialistTwo, "SPECIALIST", true);

  const [registry] = await connection.execute<RowDataPacket[]>(
    "SELECT id FROM game_templates WHERE engine_key = ?",
    ["MATCHING"],
  );
  const [matching] = registry;
  if (!matching) throw new Error("Missing the matching registry entry.");
  const assets: Record<string, string> = {};
  for (const image of ["cat-card", "dog-card", "cat-token", "dog-token"]) {
    const filename = image + ".png";
    const objectKey = "step04-demo/" + filename;
    const bytes = await readFile(
      new URL("../../../database/seeds/media/" + objectKey, import.meta.url),
    );
    assets[image] = await insert(
      `INSERT INTO media_assets
        (child_id, uploaded_by, scope, type, object_key, mime_type, byte_size, title, tags, status, created_at)
       VALUES (?, ?, 'CHILD', 'IMAGE', ?, 'image/png', ?, ?, JSON_ARRAY(), 'READY', ?)`,
      [child, parentOne, objectKey, bytes.length, image, historyTime],
    );
  }
  const lesson = await insert(
    "INSERT INTO lessons (child_id, goal_id, template_id, created_by, title, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [
      child,
      goal,
      matching.id,
      specialistOne,
      "Match animal cards",
      historyTime,
    ],
  );
  const trials = [
    {
      id: "p1",
      stimulus: "cat-card",
      target: "cat-token",
      distractor: "dog-token",
    },
    {
      id: "p2",
      stimulus: "cat-token",
      target: "cat-card",
      distractor: "dog-card",
    },
    {
      id: "e1",
      stimulus: "dog-card",
      target: "dog-token",
      distractor: "cat-token",
    },
  ].map(({ id, stimulus, target, distractor }) => ({
    id,
    stimulus,
    choiceCount: 2,
    options: [
      { id: "a", asset: target },
      { id: "b", asset: distractor },
    ],
    answer: { kind: "OPTION", expected: "a" },
  }));
  const support = {
    promptType: "VISUAL_CUE",
    promptLevel: 1,
    assistanceTrigger: "AFTER_INCORRECT",
    maxAttempts: 2,
    feedback: "CORRECTNESS",
  };
  const snapshot = {
    title: "Match animal cards",
    description: null,
    goal: {
      title: animalCase.goal,
      category: animalCase.category,
      description: null,
    },
  };

  async function version(number: number) {
    const configuration = {
      metadata: {
        engineKey: "MATCHING",
        schemaVersion: 1,
        configurationVersion: number,
      },
      content: {
        instruction:
          number === 1
            ? "Choose the same animal."
            : "Look at the card, then choose the same animal.",
        assets,
        trials,
        modes: {
          PRACTICE: { trialIds: ["p1", "p2"], order: "FIXED" },
          EXPLORE: { trialIds: ["e1"], order: "SEEDED" },
        },
        separateStimuli: true,
      },
      support,
    };
    const id = await insert(
      `INSERT INTO lesson_versions
        (lesson_id, child_id, version_number, schema_version, configuration, publication_snapshot, status, created_by, published_by, published_at, created_at)
       VALUES (?, ?, ?, 1, ?, ?, 'PUBLISHED', ?, ?, ?, ?)`,
      [
        lesson,
        child,
        number,
        JSON.stringify(configuration),
        JSON.stringify(snapshot),
        specialistOne,
        specialistOne,
        number === 1 ? historyTime : revisionTime,
        number === 1 ? historyTime : revisionTime,
      ],
    );
    for (const assetId of Object.values(assets)) {
      await connection.execute(
        "INSERT INTO lesson_version_media (lesson_version_id, media_asset_id) VALUES (?, ?)",
        [id, assetId],
      );
    }
    return id;
  }
  async function assign(id: string, time: string) {
    return insert(
      "INSERT INTO assignments (child_id, lesson_version_id, assigned_by, assigned_at) VALUES (?, ?, ?, ?)",
      [child, id, specialistOne, time],
    );
  }
  const assignment = await assign(await version(1), historyTime);
  const sensory = JSON.stringify({ schemaVersion: 1, revision: 1, settings });
  for (const [mode, status, plan, startedAt, endedAt] of [
    ["PRACTICE", "COMPLETED", trials.slice(0, 2), historyTime, closedTime],
    ["EXPLORE", "TERMINATED", trials.slice(2), exploreStart, exploreEnd],
  ] as const) {
    const session = await insert(
      `INSERT INTO learning_sessions
        (start_key, assignment_id, child_id, started_by, mode, status, planned_trial_count, trial_plan,
         sensory_snapshot, support_snapshot, external_assistance, started_at, last_activity_at, ended_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        key(mode),
        assignment,
        child,
        parentOne,
        mode,
        status,
        plan.length,
        JSON.stringify(plan),
        sensory,
        JSON.stringify(support),
        mode === "EXPLORE" ? "OBSERVED" : "NONE_REPORTED",
        startedAt,
        endedAt,
        endedAt,
      ],
    );
    for (const [index, trial] of plan.entries()) {
      const retried = mode === "PRACTICE" && index === 0;
      const incomplete = mode === "EXPLORE";
      await connection.execute(
        `INSERT INTO trial_results
          (session_id, sequence_no, presentation, status, attempt_count, first_correct, final_correct,
           last_answer, max_prompt_level, system_assisted, external_assistance, submission_digest, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          session,
          index + 1,
          JSON.stringify({ trialId: trial.id, optionOrder: ["a", "b"] }),
          incomplete ? "INCOMPLETE" : "COMPLETED",
          retried ? 2 : 1,
          retried || incomplete ? 0 : 1,
          incomplete ? 0 : 1,
          JSON.stringify({ kind: "OPTION", selected: incomplete ? "b" : "a" }),
          Number(retried),
          Number(retried),
          incomplete ? "OBSERVED" : "NONE_REPORTED",
          digest(mode + trial.id),
          endedAt,
        ],
      );
    }
  }
  await assign(await version(2), revisionTime);
  for (const [author, recipient, body] of [
    [
      parentOne,
      specialistOne,
      "Juniper chose to try another card after a break.",
    ],
    [
      specialistOne,
      parentOne,
      "Offer the instructions visually before the next activity.",
    ],
  ] as const) {
    const note = await insert(
      "INSERT INTO notes (child_id, author_id, assignment_id, body, created_at) VALUES (?, ?, ?, ?, ?)",
      [child, author, assignment, body, closedTime],
    );
    const event = await insert(
      `INSERT INTO activity_events
      (actor_id, child_id, channel, event_type, target_kind, target_id, metadata, created_at)
      VALUES (?, ?, 'INBOX', 'NOTE_CREATED', 'NOTE', ?, JSON_OBJECT(), ?)`,
      [author, child, note, closedTime],
    );
    await connection.execute(
      "INSERT INTO activity_recipients (event_id, user_id) VALUES (?, ?)",
      [event, recipient],
    );
  }
}
