import { Router } from "express";
import type { Pool, RowDataPacket } from "mysql2/promise";
import {
  summarizePractice,
  type JourneySession,
  type JourneyTrial,
  type ParentAssignment,
} from "@mindora/shared";
import type { createAuthMiddleware } from "../auth/auth.middleware.js";
import { requireRole } from "../auth/auth.middleware.js";
import {
  matchingAssignmentEligibility,
  matchingAssignmentJoins,
} from "../matching/matching.routes.js";
import {
  iso,
  missing,
  ok,
  recordId,
  rows,
  withPatient,
} from "../specialist-workspace/patient-access.js";

const lessonTitle =
  "COALESCE(JSON_UNQUOTE(JSON_EXTRACT(v.publication_snapshot, '$.title')), JSON_UNQUOTE(JSON_EXTRACT(v.configuration, '$.title')), l.title)";
const goalTitle =
  "COALESCE(JSON_UNQUOTE(JSON_EXTRACT(v.publication_snapshot, '$.goal.title')), g.title)";

function flag(value: unknown) {
  return value === 1 ? true : value === 0 ? false : null;
}

function session(row: RowDataPacket): JourneySession {
  return {
    id: String(row.id),
    assignmentId: String(row.assignment_id),
    lessonId: String(row.lesson_id),
    title: row.title,
    version: row.version_number,
    versionId: String(row.version_id),
    goalId: String(row.goal_id),
    goal: row.goal,
    status: row.session_status,
    startedAt: iso(row.started_at),
    synthetic: Boolean(row.synthetic),
    metrics: summarizePractice(row.planned_trial_count, []),
  };
}

function trial(row: RowDataPacket): JourneyTrial {
  return {
    position: row.sequence_no,
    status: row.trial_status,
    attempts: row.attempt_count,
    firstCorrect: flag(row.first_correct),
    finalCorrect: flag(row.final_correct),
    assisted: flag(row.system_assisted),
    hintsRequested: row.hints_requested,
    externalAssistance: row.external_assistance,
  };
}

export function createLearningJourneyRouter(
  pool: Pool,
  auth: ReturnType<typeof createAuthMiddleware>,
) {
  const router = Router();
  const patient = withPatient(pool);
  const base = "/children/:childId";
  const journey = base + "/learning-journey";
  const adult = [
    auth.requireAuthentication,
    requireRole("PARENT", "SPECIALIST"),
  ];

  router.get(
    base + "/parent-assignments",
    auth.requireAuthentication,
    requireRole("PARENT"),
    async (req, res) => {
      const data = await patient(
        req,
        "readProfile",
        async (connection, child) => {
          const records = await rows(
            connection,
            `SELECT a.id, ${lessonTitle} title,
        COALESCE(JSON_UNQUOTE(JSON_EXTRACT(v.publication_snapshot, '$.goal.title')), goal.title) goal,
        v.version_number, a.status, DATE_FORMAT(a.assigned_at, '%Y-%m-%dT%H:%i:%s.%fZ') assigned_at,
        CASE WHEN cp.status = 'ACTIVE' AND (${matchingAssignmentEligibility}) THEN 1 ELSE 0 END eligible,
        u.display_name specialist,
        DATE_FORMAT((SELECT MAX(s.started_at) FROM learning_sessions s
          WHERE s.assignment_id = a.id AND s.child_id = a.child_id AND s.mode = 'PRACTICE'),
          '%Y-%m-%dT%H:%i:%s.%fZ') recent_practice
        ${matchingAssignmentJoins}
        JOIN child_profiles cp ON cp.id = a.child_id
        JOIN learning_goals goal ON goal.id = l.goal_id AND goal.child_id = a.child_id
        LEFT JOIN child_access_links link ON link.child_id = a.child_id AND link.user_id = a.assigned_by
          AND link.kind = 'SPECIALIST' AND link.status = 'ACTIVE'
        LEFT JOIN users u ON u.id = link.user_id AND u.role = 'SPECIALIST' AND u.status = 'ACTIVE'
        WHERE a.child_id = ? ORDER BY a.assigned_at DESC, a.id DESC`,
            [child],
          );
          return records.map((row): ParentAssignment => ({
            id: String(row.id),
            title: row.title,
            version: row.version_number,
            goal: row.goal,
            specialist: row.specialist,
            status: row.status,
            eligible: Boolean(row.eligible),
            assignedAt: iso(row.assigned_at),
            recentPractice: row.recent_practice
              ? iso(row.recent_practice)
              : null,
          }));
        },
      );
      ok(res, data);
    },
  );

  router.get([journey, journey + "/:sessionId"], ...adult, async (req, res) => {
    const sessionId =
      req.params.sessionId === undefined
        ? null
        : recordId(req.params.sessionId);
    const filters = [
      [req.query.goalId, "l.goal_id"],
      [req.query.lessonId, "l.id"],
      [req.query.versionId, "v.id"],
      [req.query.assignmentId, "a.id"],
      [sessionId ?? undefined, "s.id"],
    ] as const;
    const chosen = filters.filter(([value]) => value !== undefined);
    const data = await patient(
      req,
      "readProfile",
      async (connection, child) => {
        const records = await rows(
          connection,
          `SELECT s.id, s.assignment_id, s.status session_status,
        s.planned_trial_count, DATE_FORMAT(s.started_at, '%Y-%m-%dT%H:%i:%s.%fZ') started_at,
        l.id lesson_id, l.goal_id, v.id version_id,
        (starter.email_normalized = 'demo.parent.one@mindora.invalid'
          AND s.start_key = UNHEX(LEFT(SHA2(s.mode, 256), 32))) synthetic,
        v.version_number, ${lessonTitle} title, ${goalTitle} goal,
        t.sequence_no, t.status trial_status, t.attempt_count, t.first_correct, t.final_correct,
        t.system_assisted, t.external_assistance,
        CASE WHEN engine.engine_key = 'MATCHING' AND v.schema_version = 2
          AND JSON_LENGTH(t.presentation, '$.receipts') > 0 THEN t.system_assisted ELSE NULL END hints_requested
        FROM learning_sessions s
        JOIN users starter ON starter.id = s.started_by
        JOIN assignments a ON a.id = s.assignment_id AND a.child_id = s.child_id
        JOIN lesson_versions v ON v.id = a.lesson_version_id AND v.child_id = s.child_id
        JOIN lessons l ON l.id = v.lesson_id AND l.child_id = s.child_id
        JOIN game_templates engine ON engine.id = l.template_id
        JOIN learning_goals g ON g.id = l.goal_id AND g.child_id = s.child_id
        LEFT JOIN trial_results t ON t.session_id = s.id AND t.sequence_no <= s.planned_trial_count
        WHERE s.child_id = ? AND s.mode = 'PRACTICE'
          ${chosen.map(([, column]) => `AND ${column} = ?`).join(" ")}
        ORDER BY s.started_at DESC, s.id DESC, t.sequence_no`,
          [child, ...chosen.map(([value]) => recordId(value))],
        );
        const sessions = new Map<
          string,
          { summary: JourneySession; trials: JourneyTrial[] }
        >();
        for (const row of records) {
          const id = String(row.id);
          let current = sessions.get(id);
          if (!current) {
            current = { summary: session(row), trials: [] };
            sessions.set(id, current);
          }
          if (row.sequence_no !== null) current.trials.push(trial(row));
        }
        for (const { summary, trials } of sessions.values())
          summary.metrics = summarizePractice(summary.metrics.planned, trials);
        if (sessionId) {
          const current = sessions.get(sessionId);
          if (!current) throw missing();
          return { ...current.summary, trials: current.trials };
        }
        return Array.from(sessions.values(), ({ summary }) => summary);
      },
    );
    ok(res, data);
  });
  return router;
}
