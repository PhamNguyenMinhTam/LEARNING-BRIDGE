import { seedDatabase } from "./seed.js";
import {
  defaultSensory,
  matchingDemos,
  objectImages,
  type MatchingConfiguration,
} from "@mindora/shared";
import type { Connection, RowDataPacket } from "mysql2/promise";
import { withDatabaseLock } from "./admin.js";
import { isMatchingConfiguration } from "../modules/matching/matching-config.js";

export async function seedMatchingDemo(
  connection: Connection,
  database: string,
) {
  await seedDatabase(connection, database, false);
  await withDatabaseLock(connection, database + ":migrations", async () => {
    await connection.beginTransaction();
    try {
      const [profiles] = await connection.execute<
        RowDataPacket[]
      >(`SELECT c.id child, c.display_name name, s.id specialist
        FROM child_profiles c JOIN users g ON g.id = c.created_by
        JOIN child_access_links a ON a.child_id = c.id AND a.kind = 'SPECIALIST' AND a.status = 'ACTIVE'
        JOIN users s ON s.id = a.user_id
        WHERE (c.display_name = 'Juniper Example' AND g.email_normalized = 'demo.parent.one@mindora.invalid' AND s.email_normalized = 'demo.specialist.one@mindora.invalid')
           OR (c.display_name = 'Rowan Example' AND g.email_normalized = 'demo.parent.one@mindora.invalid' AND s.email_normalized = 'demo.specialist.two@mindora.invalid')
           OR (c.display_name = 'Robin Example' AND g.email_normalized = 'demo.parent.two@mindora.invalid' AND s.email_normalized = 'demo.specialist.two@mindora.invalid')`);
      if (profiles.length !== 3) throw new Error("Run db:seed:demo first.");
      const demos = matchingDemos();
      const objects = objectImages.map(
        (asset) => ({ type: "IMAGE", asset, label: asset }) as const,
      );
      const objectDemo: MatchingConfiguration = {
        ...demos[0]!,
        title: "Recognize Familiar Objects",
        trials: demos[0]!.trials.map((trial, index) => ({
          ...trial,
          instruction: "Find the matching object.",
          instructionAudio: undefined,
          sample: objects[index]!,
          options: trial.options.map((option, position) => ({
            ...option,
            stimulus: objects[position]!,
          })),
        })),
      };
      const examples = {
        "Juniper Example": {
          demos,
          settings: {
            ...defaultSensory,
            theme: "botanical",
            instructionAudio: true,
            audioVolume: 40,
            motionLevel: "normal",
            reducedMotion: false,
            decorationLevel: "normal",
            mascotVisible: true,
          },
        },
        "Rowan Example": {
          demos: [demos[1]!],
          settings: {
            ...defaultSensory,
            theme: "ocean",
            imageScale: 1.5,
            decorationLevel: "off",
            mascotVisible: true,
          },
        },
        "Robin Example": {
          demos: [objectDemo],
          settings: {
            ...defaultSensory,
            theme: "lavender",
            imageScale: 1.5,
            decorationLevel: "off",
            motionLevel: "disabled",
          },
        },
      };
      for (const profile of profiles) {
        const example = examples[profile.name as keyof typeof examples];
        await connection.execute(
          "UPDATE sensory_profiles SET settings = ?, revision = revision + 1 WHERE child_id = ? AND revision = 1 AND JSON_UNQUOTE(JSON_EXTRACT(settings, '$.theme')) = 'neutral'",
          [JSON.stringify(example.settings), profile.child],
        );
        for (const demo of example.demos) {
          const [existing] = await connection.execute<RowDataPacket[]>(
            `SELECT l.id FROM lessons l
          JOIN learning_goals g ON g.id = l.goal_id
          WHERE l.child_id = ? AND l.created_by = ? AND l.title = ? AND g.category = 'match-studio-demo'`,
            [profile.child, profile.specialist, demo.title],
          );
          if (existing.length) continue;
          const insertedId = async () => {
            const [result] = await connection.query<RowDataPacket[]>(
              "SELECT CAST(LAST_INSERT_ID() AS CHAR) id",
            );
            return result[0]!.id as string;
          };
          await connection.execute(
            `INSERT INTO learning_goals (child_id, created_by, title, category)
          VALUES (?, ?, ?, 'match-studio-demo')`,
            [profile.child, profile.specialist, demo.title],
          );
          const goal = await insertedId();
          await connection.execute(
            `INSERT INTO lessons (child_id, goal_id, template_id, created_by, title)
          SELECT ?, ?, id, ?, ? FROM game_templates WHERE engine_key = 'MATCHING'`,
            [profile.child, goal, profile.specialist, demo.title],
          );
          const lesson = await insertedId();
          const configuration = { ...demo, learningGoalId: goal };
          if (!isMatchingConfiguration(configuration))
            throw new Error("Invalid Matching demonstration configuration.");
          await connection.execute(
            `INSERT INTO lesson_versions (lesson_id, child_id, version_number, schema_version,
          configuration, publication_snapshot, status, created_by, published_by, published_at)
          VALUES (?, ?, 1, 2, ?, ?, 'PUBLISHED', ?, ?, UTC_TIMESTAMP(6))`,
            [
              lesson,
              profile.child,
              JSON.stringify(configuration),
              JSON.stringify({
                title: demo.title,
                goal: { title: demo.title, category: "match-studio-demo" },
              }),
              profile.specialist,
              profile.specialist,
            ],
          );
          const version = await insertedId();
          await connection.execute(
            "INSERT INTO assignments (child_id, lesson_version_id, assigned_by) VALUES (?, ?, ?)",
            [profile.child, version, profile.specialist],
          );
        }
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  });
}
