export const animalImages = ["cat", "dog", "bird"] as const;
export const objectImages = ["cup", "book", "spoon"] as const;
export const matchingImages = [...animalImages, ...objectImages] as const;
export const matchingShapes = ["circle", "triangle", "square"] as const;
export const matchingColors = ["red", "blue", "yellow"] as const;

export const instructionRecordings = ["animals", "shapes", "colors"] as const;
export type PersonalAssetId = `media-${string}`;
export const personalAssetPattern = "^media-[1-9][0-9]{0,19}$";
export function isPersonalAsset(value: string): value is PersonalAssetId {
  return /^media-[1-9][0-9]{0,19}$/.test(value);
}
export type InstructionRecording =
  (typeof instructionRecordings)[number] | PersonalAssetId;

export type Stimulus =
  | {
      type: "IMAGE";
      asset: (typeof matchingImages)[number] | PersonalAssetId;
      label: string;
    }
  | { type: "TEXT"; text: string }
  | { type: "SHAPE"; shape: (typeof matchingShapes)[number] }
  | { type: "COLOR"; color: (typeof matchingColors)[number] };

export interface MatchingPresentation {
  id: string;
  instruction: string;
  instructionAudio?: InstructionRecording;
  sample: Stimulus;
  options: { id: string; stimulus: Stimulus }[];
}

export interface MatchingTrial extends MatchingPresentation {
  correctOptionId: string;
}

export interface MatchingSupport {
  allowReplayInstruction: boolean;
  hint: "DISABLED" | "ON_REQUEST" | "AFTER_INCORRECT";
  maxAttempts: number;
  feedback: "CORRECTNESS" | "NEUTRAL";
}

export interface MatchingConfiguration {
  metadata: {
    engineKey: "MATCHING";
    schemaVersion: 2;
    configurationVersion: number;
  };
  title: string;
  learningGoalId: string;
  trials: MatchingTrial[];
  support: MatchingSupport;
}

const id = { type: "string", pattern: "^[a-zA-Z0-9_-]{1,40}$" };
const plain = (maxLength: number) => ({
  type: "string",
  minLength: 1,
  maxLength,
  pattern: "\\S",
});
const oneOf = (values: readonly string[]) => ({ type: "string", enum: values });
const object = (
  properties: Record<string, unknown>,
  optional: string[] = [],
) => ({
  type: "object",
  properties,
  required: Object.keys(properties).filter((key) => !optional.includes(key)),
  additionalProperties: false,
});
const assetReference = (builtins: readonly string[]) => ({
  oneOf: [oneOf(builtins), { type: "string", pattern: personalAssetPattern }],
});
const stimulus = {
  oneOf: [
    object({
      type: { const: "IMAGE" },
      asset: assetReference(matchingImages),
      label: plain(80),
    }),
    object({ type: { const: "TEXT" }, text: plain(120) }),
    object({ type: { const: "SHAPE" }, shape: oneOf(matchingShapes) }),
    object({ type: { const: "COLOR" }, color: oneOf(matchingColors) }),
  ],
};

export const matchingConfigurationSchema = object({
  metadata: object({
    engineKey: { const: "MATCHING" },
    schemaVersion: { const: 2 },
    configurationVersion: { type: "integer", minimum: 1, maximum: 4294967295 },
  }),
  title: plain(160),
  learningGoalId: { type: "string", pattern: "^[1-9][0-9]{0,19}$" },
  trials: {
    type: "array",
    minItems: 1,
    maxItems: 30,
    items: object(
      {
        id,
        instruction: plain(240),
        instructionAudio: assetReference(instructionRecordings),
        sample: stimulus,
        options: {
          type: "array",
          minItems: 2,
          maxItems: 6,
          items: object({ id, stimulus }),
        },
        correctOptionId: id,
      },
      ["instructionAudio"],
    ),
  },
  support: object({
    allowReplayInstruction: { type: "boolean" },
    hint: oneOf(["DISABLED", "ON_REQUEST", "AFTER_INCORRECT"]),
    maxAttempts: { type: "integer", minimum: 1, maximum: 5 },
    feedback: oneOf(["CORRECTNESS", "NEUTRAL"]),
  }),
});

export function validMatchingReferences(
  config: MatchingConfiguration,
): boolean {
  return (
    BigInt(config.learningGoalId) <= 18446744073709551615n &&
    new Set(config.trials.map(({ id }) => id)).size === config.trials.length &&
    config.trials.every(
      (trial) =>
        new Set(trial.options.map(({ id }) => id)).size ===
          trial.options.length &&
        evaluateMatch(trial, trial.correctOptionId) === true,
    )
  );
}

export function evaluateMatch(
  trial: MatchingTrial,
  selected: string,
): boolean | undefined {
  if (trial.options.some(({ id }) => id === selected))
    return selected === trial.correctOptionId;
}

export type MatchingStatus =
  "IN_PROGRESS" | "PAUSED" | "COMPLETED" | "TERMINATED" | "ABANDONED";
export type MatchingLifecycle = "pause" | "resume" | "complete" | "end";
export type MatchingTrialAction =
  | {
      key: string;
      trialId: string;
      kind: "answer";
      optionId: string;
      priorAttempts: number;
    }
  | { key: string; trialId: string; kind: "hint" };

export interface MatchingAttempt {
  attempts: number;
  selected?: string;
  correct?: boolean;
  hintOptionId?: string;
  finalized: boolean;
}

export function applyMatchingAction(
  trial: MatchingTrial,
  support: MatchingSupport,
  state: MatchingAttempt,
  action: MatchingTrialAction,
): MatchingAttempt | undefined {
  if (state.finalized || action.trialId !== trial.id) return;
  if (action.kind === "hint") {
    if (
      state.hintOptionId ||
      support.hint === "DISABLED" ||
      (support.hint === "AFTER_INCORRECT" && !state.attempts)
    )
      return;
    return { ...state, hintOptionId: trial.correctOptionId };
  }
  const correct = evaluateMatch(trial, action.optionId);
  if (
    correct === undefined ||
    action.priorAttempts !== state.attempts ||
    state.attempts >= support.maxAttempts
  )
    return;
  const attempts = state.attempts + 1;
  return {
    ...state,
    attempts,
    correct,
    selected: action.optionId,
    finalized: correct || attempts === support.maxAttempts,
  };
}

export function matchingTransition(
  status: MatchingStatus,
  action: MatchingLifecycle,
  remaining: number,
): MatchingStatus | undefined {
  if (action === "pause" && (status === "IN_PROGRESS" || status === "PAUSED"))
    return "PAUSED";
  if (action === "resume" && (status === "PAUSED" || status === "IN_PROGRESS"))
    return "IN_PROGRESS";
  if (
    action === "complete" &&
    !remaining &&
    (status === "IN_PROGRESS" || status === "COMPLETED")
  )
    return "COMPLETED";
  if (
    action === "end" &&
    (status === "PAUSED" || status === "IN_PROGRESS" || status === "TERMINATED")
  )
    return "TERMINATED";
}

export interface MatchingSession {
  id: string;
  assignmentId: string;
  lessonVersionId: string;
  title: string;
  status: MatchingStatus;
  support: MatchingSupport;
  position: number;
  count: number;
  trial?: MatchingPresentation;
  attempt: MatchingAttempt;
  assignmentAvailable: boolean;
  sensory: {
    appearance?: import("./sensory.js").SensorySettings;
    imageScale: number;
    contrast: "standard" | "high";
    instructionVolume: number;
  };
}

export interface MatchingSessionDetails extends MatchingSession {
  startedAt: string;
  endedAt: string | null;
  results: {
    trialId: string;
    status: "COMPLETED" | "INCOMPLETE";
    attempt: MatchingAttempt;
  }[];
}

export interface MatchingAssignment {
  id: string;
  title: string;
  activeSessionId: string | null;
}
