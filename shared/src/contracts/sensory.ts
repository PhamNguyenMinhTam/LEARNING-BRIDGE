export const sensoryThemes = [
  "botanical",
  "ocean",
  "cloud",
  "lavender",
] as const;
export const defaultSensory = {
  theme: "neutral" as "neutral" | (typeof sensoryThemes)[number],
  backgroundPalette: "plain",
  contrast: "standard" as "standard" | "high" | "clear",
  imageScale: 1,
  decorationLevel: "low" as "off" | "low" | "normal",
  audioVolume: 15,
  instructionAudio: false,
  motionLevel: "reduced" as "normal" | "reduced" | "disabled",
  mascotVisible: false,
  instructionPresentation: "text_visual",
  reducedMotion: true,
};
export type SensorySettings = typeof defaultSensory;
export interface SensoryProfile {
  revision: number;
  settings: SensorySettings;
}
export interface ChildLearningAccess extends SensoryProfile {
  id: string;
  displayName: string;
  expiresAt: string;
}
