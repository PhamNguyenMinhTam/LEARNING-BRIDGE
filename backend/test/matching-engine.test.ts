import { describe, expect, it } from "vitest";
import {
  applyMatchingAction,
  evaluateMatch,
  matchingDemos,
  matchingTransition,
} from "@mindora/shared";
import { isMatchingConfiguration } from "../src/modules/matching/matching-config.js";

describe("Matching configuration and rules", () => {
  it.each(matchingDemos())("runs every trial in $title", (config) => {
    expect(isMatchingConfiguration(config)).toBe(true);
    expect(config.trials).toHaveLength(3);
    for (const trial of config.trials) {
      const shuffled = { ...trial, options: [...trial.options].reverse() };
      expect(evaluateMatch(shuffled, trial.correctOptionId)).toBe(true);
      expect(
        evaluateMatch(
          shuffled,
          trial.options.find(({ id }) => id !== trial.correctOptionId)!.id,
        ),
      ).toBe(false);
      expect(evaluateMatch(shuffled, "absent")).toBeUndefined();
    }
  });

  it("rejects malformed or ambiguous configurations", () => {
    const config = matchingDemos()[0]!;
    const trial = config.trials[0]!;
    for (const invalid of [
      { ...config, metadata: { ...config.metadata, engineKey: "SORTING" } },
      { ...config, trials: [] },
      { ...config, trials: Array(31).fill(trial) },
      { ...config, trials: [trial, trial] },
      { ...config, trials: [{ ...trial, correctOptionId: "absent" }] },
      {
        ...config,
        trials: [{ ...trial, options: [trial.options[0], trial.options[0]] }],
      },
      { ...config, trials: [{ ...trial, sample: null }] },
      { ...config, trials: [{ ...trial, instructionAudio: "../private" }] },
      {
        ...config,
        trials: [
          {
            ...trial,
            sample: { type: "IMAGE", asset: "../private", label: "test" },
          },
        ],
      },
      { ...config, support: { ...config.support, maxAttempts: 0 } },
      { ...config, support: { ...config.support, hint: "always" } },
    ])
      expect(isMatchingConfiguration(invalid)).toBe(false);
    expect(
      isMatchingConfiguration({
        ...config,
        trials: [{ ...trial, sample: { type: "TEXT", text: "Cat" } }],
      }),
    ).toBe(true);
  });

  it("enforces attempt limits, prompt eligibility, and lifecycle transitions", () => {
    const config = matchingDemos()[0]!;
    const trial = config.trials[0]!;
    const support = { ...config.support, hint: "AFTER_INCORRECT" } as const;
    const start = { attempts: 0, finalized: false };
    const hint = { kind: "hint", trialId: trial.id, key: "hint" } as const;
    const wrong = {
      kind: "answer",
      optionId: "option-2",
      trialId: trial.id,
      key: "wrong",
      priorAttempts: 0,
    } as const;
    expect(applyMatchingAction(trial, support, start, hint)).toBeUndefined();
    const first = applyMatchingAction(trial, support, start, wrong)!;
    expect(first).toMatchObject({
      attempts: 1,
      correct: false,
      finalized: false,
    });
    expect(applyMatchingAction(trial, support, first, wrong)).toBeUndefined();
    const prompted = applyMatchingAction(trial, support, first, hint)!;
    expect(prompted.hintOptionId).toBe(trial.correctOptionId);
    const last = applyMatchingAction(trial, support, prompted, {
      ...wrong,
      priorAttempts: 1,
      optionId: trial.correctOptionId,
    })!;
    expect(last).toMatchObject({
      attempts: 2,
      correct: true,
      finalized: true,
      hintOptionId: trial.correctOptionId,
    });
    expect(applyMatchingAction(trial, support, last, wrong)).toBeUndefined();
    expect(matchingTransition("IN_PROGRESS", "complete", 1)).toBeUndefined();
    expect(matchingTransition("IN_PROGRESS", "pause", 1)).toBe("PAUSED");
    expect(matchingTransition("PAUSED", "complete", 0)).toBeUndefined();
    expect(matchingTransition("PAUSED", "resume", 1)).toBe("IN_PROGRESS");
    expect(matchingTransition("PAUSED", "end", 1)).toBe("TERMINATED");
    expect(matchingTransition("COMPLETED", "resume", 0)).toBeUndefined();
  });
});
