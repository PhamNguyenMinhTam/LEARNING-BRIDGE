import type { ChildProfile } from "./child-profiles.js";

export type GoalStatus = "ACTIVE" | "ARCHIVED";
export interface GoalInput {
  title: string;
  description?: string | null;
  category: string;
  reviewOn?: string | null;
}
export interface LearningGoal extends Required<GoalInput> {
  id: string;
  childId: string;
  createdBy: string;
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
}
export interface NoteInput {
  body: string;
  visibility: "CARE_TEAM" | "AUTHOR_ONLY";
}
export interface EducationalNote extends NoteInput {
  id: string;
  authorId: string;
  createdAt: string;
  updatedAt: string;
}
export interface PatientActivity {
  id: string;
  childId: string;
  type: string;
  createdAt: string;
}
export interface SpecialistOverview {
  patientCount: number;
  activeGoalCount: number;
  pendingInvitationCount: number;
  activity: PatientActivity[];
  patients: PatientSummary[];
}
export interface PatientSummary extends ChildProfile {
  activeGoalCount: number;
}
