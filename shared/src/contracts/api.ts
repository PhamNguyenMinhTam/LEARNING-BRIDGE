import type { AuthErrorCode } from "./auth.js";

export type DatabaseId = string;

export type ApiErrorCode =
  | "DATABASE_UNAVAILABLE"
  | "NOT_FOUND"
  | "INVALID_JSON"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_BODY"
  | "INTERNAL_ERROR"
  | "CHILD_PROFILE_NOT_FOUND"
  | "CHILD_MODE_REQUIRED"
  | "SENSORY_REVISION_CONFLICT"
  | "INVALID_LESSON_STATE"
  | "INVALID_SESSION_STATE"
  | "INVALID_GOAL_STATE"
  | "INVALID_INVITATION_STATE"
  | "INVITATION_NOT_FOUND"
  | "RELATIONSHIP_ALREADY_EXISTS"
  | AuthErrorCode;

export interface ApiSuccess<T> {
  success: true;
  data: T;
  error: null;
}

export interface ApiError {
  success: false;
  data: null;
  error: { code: ApiErrorCode; message: string };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

export const healthData = { service: "MINDORA API", status: "ok" } as const;
export type HealthResponse = ApiResponse<typeof healthData>;

export const readinessData = {
  service: "MINDORA API",
  status: "ready",
  database: "connected",
} as const;
export type ReadinessResponse = ApiResponse<typeof readinessData>;

export function isHealthResponse(
  value: unknown,
): value is ApiSuccess<typeof healthData> {
  if (typeof value !== "object" || value === null || !("data" in value)) {
    return false;
  }

  const { data } = value;
  return (
    "success" in value &&
    value.success === true &&
    "error" in value &&
    value.error === null &&
    typeof data === "object" &&
    data !== null &&
    "service" in data &&
    data.service === healthData.service &&
    "status" in data &&
    data.status === healthData.status
  );
}
