import { readMedia, sendMedia } from "../media/media.routes.js";
import { createHash } from "node:crypto";
import {
  applyMatchingAction,
  matchingTransition,
  type MatchingAttempt,
  type MatchingLifecycle,
  type MatchingSession,
  type MatchingTrial,
  type MatchingTrialAction,
  type MatchingSupport,
  type MatchingStatus,
  type MatchingSessionDetails,
} from "@mindora/shared";
import { Ajv } from "ajv";
import { Router, type Request, type Response } from "express";
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import { recordPatientEvent } from "../activities/activities.repository.js";
import { resolveSensory, sensoryProfile } from "../children/sensory.routes.js";
import type { createAuthMiddleware } from "../auth/auth.middleware.js";
import { requireRole } from "../auth/auth.middleware.js";
import { AuthError } from "../auth/auth-error.js";
import {
  invalid,
  missing,
  ok,
  recordId,
  rows,
  withPatient,
} from "../specialist-workspace/patient-access.js";
import { isMatchingConfiguration } from "./matching-config.js";

const uuid = {
  type: "string",
  pattern:
    "^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$",
};
const localId = { type: "string", pattern: "^[A-Za-z0-9_-]{1,40}$" };
const ajv = new Ajv({ ownProperties: true });
function bodySchema<T>(properties: Record<string, unknown>) {
  return ajv.compile<T>({
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  });
}
const startBody = bodySchema<{ key: string }>({ key: uuid });
const answerBody = bodySchema<Extract<MatchingTrialAction, { kind: "answer" }>>(
  {
    key: uuid,
    trialId: localId,
    kind: { const: "answer" },
    optionId: localId,
    priorAttempts: { type: "integer", minimum: 0, maximum: 4 },
  },
);
const hintBody = bodySchema<Extract<MatchingTrialAction, { kind: "hint" }>>({
  key: uuid,
  trialId: localId,
  kind: { const: "hint" },
});
const conflict = (message: string) =>
  new AuthError(409, "INVALID_SESSION_STATE", message);
const freshAttempt = (): MatchingAttempt => ({ attempts: 0, finalized: false });
const eligible = `a.status = 'OPEN' AND (a.available_from IS NULL OR a.available_from <= UTC_TIMESTAMP(6))
  AND v.status IN ('PUBLISHED','ARCHIVED') AND v.schema_version = 2 AND g.engine_key = 'MATCHING'
 `;
const assignmentJoins = `FROM assignments a JOIN lesson_versions v ON v.id = a.lesson_version_id
  JOIN lessons l ON l.id = v.lesson_id JOIN game_templates g ON g.id = l.template_id`;
export {
  eligible as matchingAssignmentEligibility,
  assignmentJoins as matchingAssignmentJoins,
};

interface StoredSession extends RowDataPacket {
  id: string;
  assignment_id: string;
  lesson_version_id: string;
  started_by: string;
  status: MatchingStatus;
  trial_plan: MatchingTrial[];
  support_snapshot: MatchingSupport;
  sensory_snapshot: { settings: Record<string, unknown> };
  title: string;
  eligible: number;
  startedAt: string;
  endedAt: string | null;
}

interface ActionReceipt {
  key: string;
  digest: string;
  attempts: number;
  assisted: boolean;
}
interface StoredResult extends RowDataPacket {
  sequence_no: number;
  status: "COMPLETED" | "INCOMPLETE";
  attempt_count: number;
  first_correct: number | null;
  final_correct: number | null;
  last_answer: { selected: string } | null;
  system_assisted: number;
  presentation: { trialId: string; receipts: ActionReceipt[] };
}

function resultAttempt(
  trial: MatchingTrial,
  result?: StoredResult,
): MatchingAttempt {
  if (!result) return freshAttempt();
  return {
    attempts: result.attempt_count,
    correct:
      result.final_correct === null ? undefined : Boolean(result.final_correct),
    selected: result.last_answer?.selected,
    hintOptionId: result.system_assisted ? trial.correctOptionId : undefined,
    finalized: result.status === "COMPLETED",
  };
}

async function getSession(
  c: PoolConnection,
  id: string,
  child: string,
  actor: string,
) {
  const [session] = (await rows(
    c,
    `SELECT s.*, a.lesson_version_id,
    DATE_FORMAT(s.started_at, '%Y-%m-%dT%H:%i:%s.%fZ') startedAt,
    DATE_FORMAT(s.ended_at, '%Y-%m-%dT%H:%i:%s.%fZ') endedAt,
    JSON_UNQUOTE(JSON_EXTRACT(v.configuration, '$.title')) title, (${eligible}) eligible
    ${assignmentJoins} JOIN learning_sessions s ON s.assignment_id = a.id
    WHERE s.id = ? AND s.child_id = ? AND s.started_by = ? AND s.mode = 'PRACTICE' AND v.schema_version = 2
    FOR UPDATE`,
    [id, child, actor],
  )) as StoredSession[];
  if (!session) throw missing();
  return session;
}

async function resultsFor(c: PoolConnection, id: string) {
  return (await rows(
    c,
    `SELECT sequence_no, status, presentation, attempt_count, first_correct, final_correct, last_answer, system_assisted FROM trial_results
    WHERE session_id = ? ORDER BY sequence_no FOR UPDATE`,
    [id],
  )) as StoredResult[];
}

function progress(results: StoredResult[]) {
  return results.filter((result) => result.status === "COMPLETED").length;
}

function sessionView(
  session: StoredSession,
  results: StoredResult[],
): MatchingSession {
  const completed = progress(results);
  const {
    trial_plan: plan,
    sensory_snapshot: { settings },
  } = session;
  const active =
    session.status === "IN_PROGRESS" || session.status === "PAUSED";
  const current = active && session.eligible ? plan[completed] : undefined;

  return {
    id: session.id,
    assignmentId: session.assignment_id,
    lessonVersionId: session.lesson_version_id,
    title: session.title,
    status: session.status,
    support: session.support_snapshot,
    position: Math.min(completed + 1, plan.length),
    count: plan.length,
    trial: current && {
      id: current.id,
      instruction: current.instruction,
      instructionAudio: current.instructionAudio,
      sample: current.sample,
      options: current.options,
    },
    attempt: current
      ? resultAttempt(current, results[completed])
      : freshAttempt(),
    assignmentAvailable: Boolean(session.eligible),
    sensory: matchingSensory(settings),
  };
}

export function matchingSensory(
  settings: Record<string, unknown>,
): MatchingSession["sensory"] {
  return {
    appearance: resolveSensory(settings),
    imageScale:
      typeof settings.imageScale === "number" &&
      settings.imageScale >= 0.8 &&
      settings.imageScale <= 1.5
        ? settings.imageScale
        : 1,
    contrast: settings.contrast === "high" ? "high" : "standard",
    instructionVolume:
      settings.instructionAudio === true &&
      typeof settings.audioVolume === "number" &&
      settings.audioVolume > 0 &&
      settings.audioVolume <= 100
        ? settings.audioVolume / 100
        : 0,
  };
}

async function persistAction(
  c: PoolConnection,
  session: StoredSession,
  results: StoredResult[],
  action: MatchingTrialAction,
) {
  const digest = createHash("sha256")
    .update(
      JSON.stringify([
        action.trialId,
        action.kind,
        action.kind === "answer"
          ? [action.optionId, action.priorAttempts]
          : null,
      ]),
    )
    .digest("hex");
  for (const result of results) {
    const receipt = result.presentation.receipts.find(
      ({ key }) => key === action.key,
    );
    if (receipt) {
      if (receipt.digest !== digest)
        throw conflict("This submission key is already in use.");
      const trial = session.trial_plan[result.sequence_no - 1]!;
      const correct =
        action.kind === "answer"
          ? action.optionId === trial.correctOptionId
          : false;
      return {
        attempts: receipt.attempts,
        ...(action.kind === "answer" && { correct, selected: action.optionId }),
        hintOptionId: receipt.assisted ? trial.correctOptionId : undefined,
        finalized:
          action.kind === "answer" &&
          (correct ||
            receipt.attempts === session.support_snapshot.maxAttempts),
      };
    }
  }
  if (session.status !== "IN_PROGRESS" || !session.eligible)
    throw conflict("This session cannot accept an answer or hint.");
  const completed = progress(results);
  const trial = session.trial_plan[completed];
  if (!trial || trial.id !== action.trialId)
    throw conflict("This trial is no longer active.");
  const result = results[completed];
  const next = applyMatchingAction(
    trial,
    session.support_snapshot,
    resultAttempt(trial, result),
    action,
  );
  if (!next) throw invalid("The answer or hint is unavailable for this trial.");
  const firstCorrect =
    result?.first_correct ??
    (next.correct === undefined ? null : Number(next.correct));
  const assisted = Boolean(next.hintOptionId);
  const receipts = [
    ...(result?.presentation.receipts ?? []),
    {
      key: action.key,
      digest,
      attempts: next.attempts,
      assisted,
    },
  ];
  const presentation = JSON.stringify({
    trialId: trial.id,
    optionOrder: trial.options.map(({ id }) => id),
    receipts,
  });
  const values = [
    presentation,
    next.finalized ? "COMPLETED" : "INCOMPLETE",
    next.attempts,
    firstCorrect,
    next.correct === undefined ? null : Number(next.correct),
    next.selected
      ? JSON.stringify({ kind: "OPTION", selected: next.selected })
      : null,
    Number(assisted),
    Number(assisted),
    createHash("sha256").update(presentation).digest(),
  ] as const;
  if (result) {
    await c.execute(
      `UPDATE trial_results SET presentation=?, status=?, attempt_count=?, first_correct=?,
      final_correct=?, last_answer=?, max_prompt_level=?, system_assisted=?, submission_digest=?
      WHERE session_id=? AND sequence_no=?`,
      [...values, session.id, completed + 1],
    );
  } else {
    await c.execute(
      `INSERT INTO trial_results (presentation, status, attempt_count, first_correct,
      final_correct, last_answer, max_prompt_level, system_assisted, submission_digest, session_id, sequence_no)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...values, session.id, completed + 1],
    );
  }
  await c.execute(
    "UPDATE learning_sessions SET last_activity_at = UTC_TIMESTAMP(6) WHERE id = ?",
    [session.id],
  );
  return action.kind === "hint"
    ? {
        attempts: next.attempts,
        hintOptionId: next.hintOptionId,
        finalized: false,
      }
    : next;
}

export function createMatchingRouter(
  pool: Pool,
  auth: ReturnType<typeof createAuthMiddleware>,
  practiceEnabled: boolean,
) {
  const router = Router();
  const authenticate = [
    auth.learningAccess(practiceEnabled),
    requireRole("PARENT"),
  ];
  const patient = withPatient(pool);

  router.get(
    "/game-templates",
    auth.requireAuthentication,
    requireRole("SPECIALIST"),
    async (_req: Request, res: Response) => {
      const [templates] = await pool.execute<RowDataPacket[]>(
        "SELECT engine_key AS engineKey, display_name AS name, status, current_schema_version AS schemaVersion FROM game_templates ORDER BY id",
      );
      ok(res, templates);
    },
  );

  const childRoute = "/children/:childId";
  const sessions = childRoute + "/matching-sessions";
  router.get(
    childRoute + "/matching-assignments",
    authenticate,
    async (req: Request, res: Response) => {
      ok(
        res,
        await patient(req, "startChildMode", async (c, child, actor) =>
          rows(
            c,
            `SELECT a.id, JSON_UNQUOTE(JSON_EXTRACT(v.configuration, '$.title')) title,
        s.id AS activeSessionId ${assignmentJoins}
        LEFT JOIN learning_sessions s ON s.assignment_id = a.id AND s.active_slot = 1 AND s.started_by = ?
        WHERE a.child_id = ? AND ((${eligible}) OR s.id IS NOT NULL) AND v.schema_version = 2
        ORDER BY a.assigned_at DESC, a.id DESC`,
            [actor, child],
          ),
        ),
      );
    },
  );

  router.post(
    childRoute + "/matching-assignments/:assignmentId/sessions",
    authenticate,
    async (req: Request, res: Response) => {
      const body: unknown = req.body;
      if (!startBody(body)) throw invalid("A valid start key is required.");
      const assignment = recordId(req.params.assignmentId);
      const result = await patient(
        req,
        "startChildMode",
        async (c, child, actor) => {
          const [existing] = await rows(
            c,
            `SELECT id, assignment_id FROM learning_sessions
        WHERE started_by = ? AND start_key = UUID_TO_BIN(?) FOR UPDATE`,
            [actor, body.key],
          );
          if (existing) {
            if (existing.assignment_id !== assignment)
              throw conflict("This start key is already in use.");
            return {
              status: 200,
              session: sessionView(
                await getSession(c, existing.id, child, actor),
                await resultsFor(c, existing.id),
              ),
            };
          }
          const [assigned] = await rows(
            c,
            `SELECT v.configuration, v.version_number, l.goal_id
        ${assignmentJoins} WHERE a.id = ? AND a.child_id = ? AND ${eligible} FOR UPDATE`,
            [assignment, child],
          );
          if (!assigned) throw missing();
          const config: unknown = assigned.configuration;
          if (
            !isMatchingConfiguration(config) ||
            config.metadata.configurationVersion !== assigned.version_number ||
            config.learningGoalId !== assigned.goal_id
          )
            throw conflict("The published lesson configuration is invalid.");
          if (
            (
              await rows(
                c,
                "SELECT id FROM learning_sessions WHERE child_id = ? AND active_slot = 1 FOR UPDATE",
                [child],
              )
            ).length
          )
            throw conflict(
              "A practice session is already active for this child.",
            );
          const profile = await sensoryProfile(c, child);
          const sensory = {
            schemaVersion: 1,
            revision: profile.revision || null,
            settings: profile.settings,
          };
          await c.execute(
            `INSERT INTO learning_sessions (start_key, assignment_id, child_id, started_by, mode,
        planned_trial_count, trial_plan, sensory_snapshot, support_snapshot)
        VALUES (UUID_TO_BIN(?), ?, ?, ?, 'PRACTICE', ?, ?, ?, ?)`,
            [
              body.key,
              assignment,
              child,
              actor,
              config.trials.length,
              JSON.stringify(config.trials),
              JSON.stringify(sensory),
              JSON.stringify(config.support),
            ],
          );
          const [created] = await rows(
            c,
            "SELECT CAST(LAST_INSERT_ID() AS CHAR) id",
          );
          await recordPatientEvent(
            c,
            actor,
            child,
            "SESSION_STARTED",
            "LEARNING_SESSION",
            created!.id,
          );
          return {
            status: 201,
            session: sessionView(
              await getSession(c, created!.id, child, actor),
              [],
            ),
          };
        },
      );
      ok(res, result.session, result.status);
    },
  );

  router.get(
    sessions + "/:sessionId",
    authenticate,
    async (req: Request, res: Response) => {
      const id = recordId(req.params.sessionId);
      ok(
        res,
        await patient<MatchingSessionDetails>(
          req,
          "startChildMode",
          async (c, child, actor) => {
            const session = await getSession(c, id, child, actor);
            const results = await resultsFor(c, id);
            return {
              ...sessionView(session, results),
              startedAt: session.startedAt,
              endedAt: session.endedAt,
              results: results.map((result) => ({
                trialId: result.presentation.trialId,
                status: result.status,
                attempt: resultAttempt(
                  session.trial_plan[result.sequence_no - 1]!,
                  result,
                ),
              })),
            };
          },
        ),
      );
    },
  );

  router.post(
    sessions + "/:sessionId/trials",
    authenticate,
    async (req: Request, res: Response) => {
      const id = recordId(req.params.sessionId);
      const body: unknown = req.body;
      if (!answerBody(body) && !hintBody(body))
        throw invalid("A valid answer or hint request is required.");
      ok(
        res,
        await patient(req, "startChildMode", async (c, child, actor) => {
          const session = await getSession(c, id, child, actor);
          const outcome = await persistAction(
            c,
            session,
            await resultsFor(c, id),
            body,
          );
          return {
            outcome,
            session: sessionView(session, await resultsFor(c, id)),
          };
        }),
      );
    },
  );

  router.get(
    sessions + "/:sessionId/media/:assetId",
    authenticate,
    async (req: Request, res: Response) => {
      const id = recordId(req.params.sessionId);
      const assetId = recordId(req.params.assetId);
      const { asset, bytes } = await patient(
        req,
        "startChildMode",
        async (c, child, actor) => {
          const session = await getSession(c, id, child, actor);
          if (
            !session.eligible ||
            !["IN_PROGRESS", "PAUSED"].includes(session.status)
          )
            throw missing();
          const [asset] = await rows(
            c,
            `SELECT m.object_key, m.mime_type FROM lesson_version_media edge
        JOIN media_assets m ON m.id=edge.media_asset_id WHERE edge.lesson_version_id=? AND m.id=?
        AND (m.scope='SYSTEM' OR m.child_id=?) AND m.status IN ('READY','RETIRED')`,
            [session.lesson_version_id, assetId, child],
          );
          if (!asset) throw missing();
          return { asset, bytes: await readMedia(asset) };
        },
      );
      sendMedia(res, asset, bytes);
    },
  );
  const controls: MatchingLifecycle[] = ["pause", "resume", "complete", "end"];
  for (const control of controls) {
    router.post(
      sessions + "/:sessionId/" + control,
      authenticate,
      async (req: Request, res: Response) => {
        const id = recordId(req.params.sessionId);
        ok(
          res,
          await patient(req, "startChildMode", async (c, child, actor) => {
            const session = await getSession(c, id, child, actor);
            const results = await resultsFor(c, id);
            const status = matchingTransition(
              session.status,
              control,
              session.trial_plan.length - progress(results),
            );
            if (
              !status ||
              ((control === "resume" || control === "complete") &&
                !session.eligible &&
                status !== session.status)
            )
              throw conflict(
                "This session cannot change to the requested state.",
              );
            if (status !== session.status) {
              await c.execute(
                `UPDATE learning_sessions SET status = ?, last_activity_at = UTC_TIMESTAMP(6),
            ended_at = CASE WHEN ? IN ('COMPLETED', 'TERMINATED') THEN UTC_TIMESTAMP(6) ELSE NULL END WHERE id = ?`,
                [status, status, id],
              );
              session.status = status;
              if (status === "COMPLETED")
                await recordPatientEvent(
                  c,
                  actor,
                  child,
                  "SESSION_COMPLETED",
                  "LEARNING_SESSION",
                  id,
                );
            }
            return sessionView(session, results);
          }),
        );
      },
    );
  }
  return router;
}
