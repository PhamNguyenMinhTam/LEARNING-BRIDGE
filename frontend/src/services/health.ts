import { isHealthResponse } from "@mindora/shared";
import type { HealthResponse } from "@mindora/shared";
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
