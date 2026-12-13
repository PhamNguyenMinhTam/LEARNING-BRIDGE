import { useEffect, useState } from "react";
import type { ApiSuccess } from "@mindora/shared";
import { apiClient, errorMessage, statusOf } from "../../services/api-client";

export function usePatientData<T>(
  path: string,
  revision = 0,
  retainWhileRefreshing = false,
) {
  const [result, setResult] = useState<{
    path: string;
    revision: number;
    data?: T;
    error?: string;
    denied?: boolean;
  }>();
  useEffect(() => {
    if (!path) return;
    let request: AbortController | undefined;
    function load() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      void apiClient
        .get<ApiSuccess<T>>(path, { signal: controller.signal })
        .then(({ data }) => {
          if (!controller.signal.aborted)
            setResult({ path, revision, data: data.data });
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted)
            setResult({
              path,
              revision,
              error: errorMessage(error),
              denied: [401, 403, 404].includes(statusOf(error) ?? 0),
            });
        });
    }
    load();
    window.addEventListener("focus", load);
    return () => {
      request?.abort();
      window.removeEventListener("focus", load);
    };
  }, [path, revision]);
  return result?.path === path &&
    (retainWhileRefreshing || result.revision === revision)
    ? result
    : undefined;
}
