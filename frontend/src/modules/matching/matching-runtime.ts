import {
  applyMatchingAction,
  matchingTransition,
  type MatchingAttempt,
  type MatchingConfiguration,
  type MatchingLifecycle,
  type MatchingSession,
  type MatchingTrialAction,
} from "@mindora/shared";
import { apiClient } from "../../services/api-client";

type TrialResponse = { outcome: MatchingAttempt; session: MatchingSession };
export interface MatchingRun {
  start: (key: string) => Promise<MatchingSession>;
  trial: (
    session: MatchingSession,
    action: MatchingTrialAction,
  ) => Promise<TrialResponse>;
  control: (
    session: MatchingSession,
    action: MatchingLifecycle,
  ) => Promise<MatchingSession>;
}

export type MatchingEvent =
  | "lesson-started"
  | "instruction-presented"
  | "hint-requested"
  | "answer-evaluated"
  | "lesson-paused"
  | "lesson-resumed"
  | "lesson-completed";

export function previewRun(
  config: MatchingConfiguration,
  sensory: MatchingSession["sensory"] = {
    imageScale: 1,
    contrast: "standard",
    instructionVolume: 0.5,
  },
): MatchingRun {
  let index = 0;
  const empty = (): MatchingAttempt => ({ attempts: 0, finalized: false });
  function view(session: MatchingSession) {
    const trial = config.trials[index];
    return {
      ...session,
      position: Math.min(index + 1, config.trials.length),
      trial: trial && {
        id: trial.id,
        instruction: trial.instruction,
        instructionAudio: trial.instructionAudio,
        sample: trial.sample,
        options: trial.options,
      },
    };
  }
  return {
    async start(key) {
      index = 0;
      return view({
        id: key,
        assignmentId: "",
        lessonVersionId: "",
        title: config.title,
        status: "IN_PROGRESS",
        support: config.support,
        count: config.trials.length,
        position: 1,
        attempt: empty(),
        assignmentAvailable: true,
        sensory,
      });
    },
    async trial(session, action) {
      const trial = config.trials[index];
      const outcome =
        session.status === "IN_PROGRESS" &&
        trial &&
        applyMatchingAction(trial, config.support, session.attempt, action);
      if (!outcome) throw new Error("This action is unavailable.");
      if (outcome.finalized) index++;
      return {
        outcome,
        session: view({
          ...session,
          attempt: outcome.finalized ? empty() : outcome,
        }),
      };
    },
    async control(session, action) {
      const status = matchingTransition(
        session.status,
        action,
        config.trials.length - index,
      );
      if (!status) throw new Error("This action is unavailable.");
      const next = view({ ...session, status });
      return status === "TERMINATED" || status === "COMPLETED"
        ? { ...next, trial: undefined }
        : next;
    },
  };
}

export const matchingChildPath = (id: string) => "/children/" + id;
export function assignedRun(
  childId: string,
  assignmentId: string,
  activeSessionId?: string | null,
): MatchingRun {
  const base = matchingChildPath(childId);
  const path = (id: string) => base + "/matching-sessions/" + id;
  return {
    async start(key) {
      const response = activeSessionId
        ? await apiClient.get<{ data: MatchingSession }>(path(activeSessionId))
        : await apiClient.post<{ data: MatchingSession }>(
            base + "/matching-assignments/" + assignmentId + "/sessions",
            { key },
          );
      return response.data.data;
    },
    async trial(session, action) {
      const response = await apiClient.post<{ data: TrialResponse }>(
        path(session.id) + "/trials",
        action,
      );
      return response.data.data;
    },
    async control(session, action) {
      const response = await apiClient.post<{ data: MatchingSession }>(
        path(session.id) + "/" + action,
      );
      return response.data.data;
    },
  };
}
