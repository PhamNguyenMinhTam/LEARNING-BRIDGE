import { useEffect, useState, type PropsWithChildren } from "react";
import type { AuthenticationResponse, LoginRequest } from "@mindora/shared";
import {
  advanceSessionGeneration,
  apiClient,
  errorMessage,
  sessionExpired,
  statusOf,
} from "../../services/api-client";
import { AuthContext, type AuthState } from "./context";

export function AuthProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const expired = () => setState({ status: "guest" });
    sessionExpired.addEventListener("expired", expired);
    void apiClient
      .get<AuthenticationResponse>("/auth/me", { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted && data.success)
          setState({ status: "authenticated", user: data.data.user });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (statusOf(error) === 401) expired();
        else setState({ status: "unavailable", message: errorMessage(error) });
      });
    return () => {
      controller.abort();
      sessionExpired.removeEventListener("expired", expired);
    };
  }, [attempt]);

  async function login(input: LoginRequest) {
    const { data } = await apiClient.post<AuthenticationResponse>(
      "/auth/login",
      input,
    );
    if (!data.success) throw new Error(data.error.message);
    advanceSessionGeneration();
    setState({ status: "authenticated", user: data.data.user });
    return data.data.user;
  }
  async function logout() {
    await apiClient.post("/auth/logout");
    advanceSessionGeneration();
    setState({ status: "guest" });
  }
  function retry() {
    setState({ status: "loading" });
    setAttempt((value) => value + 1);
  }
  return (
    <AuthContext.Provider value={{ state, login, logout, retry }}>
      {children}
    </AuthContext.Provider>
  );
}
