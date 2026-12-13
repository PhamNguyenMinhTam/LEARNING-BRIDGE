import axios from "axios";
import type { ApiError, CsrfResponse } from "@mindora/shared";

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: 10000,
  withCredentials: true,
  allowAbsoluteUrls: false,
});

export const sessionExpired = new EventTarget();
export const learningExpired = new EventTarget();
let sessionGeneration = 0;
export function advanceSessionGeneration() {
  sessionGeneration += 1;
}
const requestGenerations = new WeakMap<object, number>();
let bootstrap: Promise<string> | undefined;

export function statusOf(error: unknown) {
  return axios.isAxiosError(error) ? error.response?.status : undefined;
}

export function errorMessage(error: unknown) {
  if (!axios.isAxiosError<ApiError>(error))
    return "Something went wrong. Please try again.";
  if (!error.response)
    return "Could not reach MINDORA. Check your connection and try again.";
  if (error.response.status >= 500)
    return "MINDORA is temporarily unavailable. Please try again.";
  return (
    error.response.data?.error?.message ?? "The request could not be completed."
  );
}

apiClient.interceptors.request.use(async (request) => {
  requestGenerations.set(request, sessionGeneration);
  if (["post", "put", "patch", "delete"].includes(request.method ?? "")) {
    bootstrap ??= apiClient
      .get<CsrfResponse>("/auth/csrf")
      .then(({ data }) => {
        if (!data.success) throw new Error("Could not verify the request.");
        return data.data.csrfToken;
      })
      .finally(() => {
        bootstrap = undefined;
      });
    request.headers.set("X-CSRF-Token", await bootstrap);
  }
  return request;
});

apiClient.interceptors.response.use(undefined, (error: unknown) => {
  if (
    axios.isAxiosError<ApiError>(error) &&
    error.response?.status === 401 &&
    error.response.data?.error?.code === "AUTHENTICATION_REQUIRED" &&
    error.config &&
    requestGenerations.get(error.config) === sessionGeneration
  ) {
    sessionExpired.dispatchEvent(new Event("expired"));
  }
  if (
    axios.isAxiosError<ApiError>(error) &&
    error.response?.data?.error?.code === "CHILD_MODE_REQUIRED"
  )
    learningExpired.dispatchEvent(new Event("expired"));
  return Promise.reject(error);
});
