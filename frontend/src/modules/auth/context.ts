import { createContext, useContext } from "react";
import type { LoginRequest, PublicUser, UserRole } from "@mindora/shared";

export type AuthState =
  | { status: "loading" | "guest" }
  | { status: "unavailable"; message: string }
  | { status: "authenticated"; user: PublicUser };

export const AuthContext = createContext<{
  state: AuthState;
  login(input: LoginRequest): Promise<PublicUser>;
  logout(): Promise<void>;
  retry(): void;
} | null>(null);

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("Authentication provider is missing.");
  return value;
}

export const workspaces: Record<UserRole, string> = {
  SPECIALIST: "/specialist",
  PARENT: "/parent",
  ADMIN: "/admin",
};

export function loginDestination(role: UserRole, requested: unknown) {
  const workspace = workspaces[role];
  return requested === workspace ? requested : workspace;
}
