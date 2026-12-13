import type { MatchingConfiguration, MatchingSession } from "./matching.js";

export type MediaType = "IMAGE" | "AUDIO";
export interface StudioAsset {
  id: string;
  type: MediaType;
  scope: "SYSTEM" | "CHILD";
  title: string;
  tags: string[];
}
export interface StudioVersion {
  id: string;
  lessonId: string;
  number: number;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  revision: string;
  description: string | null;
  configuration: MatchingConfiguration;
}
export interface StudioLesson {
  id: string;
  title: string;
  goalId: string;
  versions: StudioVersion[];
}
export interface StudioDetail {
  lessons: StudioLesson[];
  assignments: {
    id: string;
    versionId: string;
    status: string;
    progress: string;
  }[];
  sensory: MatchingSession["sensory"];
}
