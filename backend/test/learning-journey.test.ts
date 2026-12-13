import { expect, it } from "vitest";
import {
  poolPractice,
  practiceRate,
  summarizePractice,
  type JourneySession,
  type JourneyTrial,
} from "@mindora/shared";

const correct: JourneyTrial = {
  position: 1,
  status: "COMPLETED",
  attempts: 1,
  firstCorrect: true,
  finalCorrect: true,
  assisted: false,
  hintsRequested: 0,
  externalAssistance: "UNKNOWN",
};

it("counts valid first answers, completed positions, and assistance independently", () => {
  const metrics = summarizePractice(6, [
    correct,
    {
      ...correct,
      position: 2,
      attempts: 2,
      firstCorrect: false,
      assisted: true,
      hintsRequested: 1,
    },
    { ...correct, position: 3, assisted: null, hintsRequested: null },
    {
      ...correct,
      position: 4,
      status: "INCOMPLETE",
      firstCorrect: false,
      finalCorrect: false,
    },
    {
      ...correct,
      position: 5,
      status: "SKIPPED",
      attempts: 0,
      firstCorrect: null,
      finalCorrect: null,
    },
  ]);
  expect(metrics).toEqual({
    planned: 6,
    attempted: 4,
    firstCorrect: 2,
    completed: 3,
    independentEligible: 2,
    independentCorrect: 1,
    recorded: 5,
    assisted: 1,
    unassisted: 3,
    hintsRequested: 1,
    hintTelemetryTrials: 4,
  });
  expect(practiceRate(metrics.firstCorrect, metrics.attempted)).toBe(50);
  expect(practiceRate(metrics.completed, metrics.planned)).toBe(50);
  expect(
    practiceRate(metrics.independentCorrect, metrics.independentEligible),
  ).toBe(50);
});

it("pools counts across uneven practice sessions and leaves empty ratios unavailable", () => {
  const template: JourneySession = {
    id: "1",
    assignmentId: "1",
    lessonId: "1",
    title: "Match",
    version: 1,
    versionId: "1",
    goal: "Matching",
    goalId: "1",
    status: "COMPLETED",
    startedAt: "2026-01-01T00:00:00.000Z",
    synthetic: false,
    metrics: summarizePractice(1, [correct]),
  };
  const incorrect = { ...correct, firstCorrect: false, finalCorrect: false };
  const pooled = poolPractice([
    template,
    {
      ...template,
      id: "2",
      metrics: summarizePractice(
        3,
        [1, 2, 3].map((position) => ({ ...incorrect, position })),
      ),
    },
  ]);
  expect(practiceRate(pooled.firstCorrect, pooled.attempted)).toBe(25);
  expect(practiceRate(0, 0)).toBeNull();
  expect(summarizePractice(4, []).independentEligible).toBe(0);
});
