import {
  animalImages,
  matchingColors,
  matchingShapes,
  type MatchingConfiguration,
  type InstructionRecording,
  type Stimulus,
} from "./matching.js";

const sets: {
  title: string;
  instruction: string;
  audio: InstructionRecording;
  stimuli: Stimulus[];
}[] = [
  {
    title: "Recognize Animals",
    audio: "animals",
    instruction: "Find the matching animal.",
    stimuli: animalImages.map((asset) => ({
      type: "IMAGE",
      asset,
      label: asset,
    })),
  },
  {
    title: "Identify Shapes",
    audio: "shapes",
    instruction: "Find the matching shape.",
    stimuli: matchingShapes.map((shape) => ({ type: "SHAPE", shape })),
  },
  {
    title: "Distinguish Colors",
    audio: "colors",
    instruction: "Find the matching color.",
    stimuli: matchingColors.map((color) => ({ type: "COLOR", color })),
  },
];

export function matchingDemos(learningGoalId = "1"): MatchingConfiguration[] {
  return sets.map(({ title, instruction, audio, stimuli }) => ({
    metadata: {
      engineKey: "MATCHING",
      schemaVersion: 2,
      configurationVersion: 1,
    },
    title,
    learningGoalId,
    support: {
      allowReplayInstruction: true,
      hint: "ON_REQUEST",
      maxAttempts: 2,
      feedback: "CORRECTNESS",
    },
    trials: stimuli.map((sample, index) => ({
      id: "trial-" + (index + 1),
      instruction,
      instructionAudio: audio,
      sample,
      options: stimuli.map((stimulus, position) => ({
        id: "option-" + (position + 1),
        stimulus,
      })),
      correctOptionId: "option-" + (index + 1),
    })),
  }));
}
