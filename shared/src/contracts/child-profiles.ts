import type { ApiResponse, DatabaseId } from "./api.js";

export type ChildProfileStatus = "ACTIVE" | "ARCHIVED" | "ERASURE_PENDING";
export type AccessStatus =
  "PENDING" | "ACTIVE" | "REVOKED" | "DECLINED" | "EXPIRED";
export type AccessHistoryStatus =
  AccessStatus | "CANCELLED" | "CLOSED_UNSPECIFIED";
export interface InvitationDecisionResult {
  status: AccessHistoryStatus;
  accepted: boolean;
}
export interface SpecialistAccessHistoryEntry {
  id: DatabaseId;
  status: AccessHistoryStatus;
  createdAt: string;
  acceptedAt: string | null;
  grantedAt: string | null;
  closedAt: string | null;
}
export interface GuardianAccessHistoryEntry {
  id: DatabaseId;
  user_display_name: string;
  status: AccessStatus;
  history_status: AccessHistoryStatus;
  created_at: string;
  accepted_at: string | null;
  granted_at: string | null;
  closed_at: string | null;
}
export interface ChildProfile {
  id: DatabaseId;
  displayName: string;
  status: ChildProfileStatus;
  createdAt: string;
  updatedAt: string;
}
export interface CreateChildProfileRequest {
  displayName: string;
  guardianDeclaration: boolean;
}
export interface UpdateChildProfileRequest {
  displayName?: string;
}
export interface AccessRelationship {
  id: DatabaseId;
  childId: DatabaseId;
  userId: DatabaseId;
  userDisplayName: string;
  kind: "GUARDIAN" | "SPECIALIST";
  status: AccessStatus;
  createdAt: string;
  acceptedAt: string | null;
  grantedAt: string | null;
  closedAt: string | null;
}
export type ChildProfileResponse = ApiResponse<ChildProfile>;
export type ChildProfileListResponse = ApiResponse<ChildProfile[]>;
