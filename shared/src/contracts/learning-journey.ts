import type { MatchingStatus } from "./matching.js";

export type PracticeMetrics = {
  planned: number;
  attempted: number;
  firstCorrect: number;
  completed: number;
  independentEligible: number;
  independentCorrect: number;
  recorded: number;
  assisted: number;
  unassisted: number;
  hintsRequested: number;
  hintTelemetryTrials: number;
};

export type JourneySession = {
  id: string;
  assignmentId: string;
  lessonId: string;
  title: string;
  version: number;
  versionId: string;
  goalId: string;
  goal: string;
  status: MatchingStatus;
  startedAt: string;
  synthetic: boolean;
  metrics: PracticeMetrics;
};

export type JourneyTrial = {
  position: number;
  status: "COMPLETED" | "SKIPPED" | "INCOMPLETE";
  attempts: number;
  firstCorrect: boolean | null;
  finalCorrect: boolean | null;
  assisted: boolean | null;
  hintsRequested: number | null;
  externalAssistance: "OBSERVED" | "NONE_REPORTED" | "UNKNOWN";
};

export type JourneyDetail = JourneySession & { trials: JourneyTrial[] };

export type ParentAssignment = {
  id: string;
  title: string;
  version: number;
  goal: string;
  specialist: string | null;
  status: "OPEN" | "ARCHIVED" | "CANCELLED";
  eligible: boolean;
  assignedAt: string;
  recentPractice: string | null;
};

export function summarizePractice(
  planned: number,
  trials: readonly JourneyTrial[],
): PracticeMetrics {
  const attempted = trials.filter(
    (trial) => trial.attempts > 0 && trial.firstCorrect !== null,
  );
  const completed = trials.filter((trial) => trial.status === "COMPLETED");
  const independentEligible = attempted.filter(
    (trial) => trial.status === "COMPLETED" && trial.assisted !== null,
  );
  const hints = trials.flatMap((trial) => trial.hintsRequested ?? []);
  return {
    planned,
    attempted: attempted.length,
    firstCorrect: attempted.filter((trial) => trial.firstCorrect).length,
    completed: completed.length,
    independentEligible: independentEligible.length,
    independentCorrect: independentEligible.filter(
      (trial) => trial.firstCorrect && trial.assisted === false,
    ).length,
    recorded: trials.length,
    assisted: trials.filter((trial) => trial.assisted === true).length,
    unassisted: trials.filter((trial) => trial.assisted === false).length,
    hintsRequested: hints.reduce((sum, count) => sum + count, 0),
    hintTelemetryTrials: hints.length,
  };
}

export function poolPractice(sessions: readonly JourneySession[]) {
  const total = summarizePractice(0, []);
  for (const { metrics } of sessions) {
    for (const key of Object.keys(total) as (keyof PracticeMetrics)[]) {
      total[key] += metrics[key];
    }
  }
  return total;
}

export function practiceRate(numerator: number, denominator: number) {
  return denominator > 0 ? (numerator / denominator) * 100 : null;
}
