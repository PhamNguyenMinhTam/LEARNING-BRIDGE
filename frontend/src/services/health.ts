import { isHealthResponse, readinessData } from "@mindora/shared";
import type { HealthResponse, ReadinessResponse } from "@mindora/shared";
import { apiClient } from "./api-client";

export async function checkHealth(
  signal: AbortSignal,
): Promise<Extract<HealthResponse, { success: true }>> {
  const { data } = await apiClient.get<unknown>("/health", { signal });
  if (!isHealthResponse(data)) {
    throw new Error("Unexpected API health response.");
  }
  return data;
}

export async function checkReadiness(signal: AbortSignal) {
  const { data } = await apiClient.get<ReadinessResponse>("/ready", { signal });
  if (
    data?.success !== true ||
    data.error !== null ||
    data.data?.service !== readinessData.service ||
    data.data?.status !== readinessData.status ||
    data.data?.database !== readinessData.database
  ) {
    throw new Error("Unexpected API readiness response.");
  }
}
