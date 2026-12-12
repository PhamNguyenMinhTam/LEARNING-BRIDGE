export type ApiErrorCode =
  | "NOT_FOUND"
  | "INVALID_JSON"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_BODY"
  | "INTERNAL_ERROR";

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
