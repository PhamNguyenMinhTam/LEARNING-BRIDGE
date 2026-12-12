import type { PropsWithChildren } from "react";
import type { UserRole } from "@mindora/shared";
import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth, workspaces } from "./context";

function AuthStatus() {
  const { state, retry } = useAuth();
  if (state.status === "unavailable")
    return (
      <section className="workspace-card auth-card">
        <p role="alert">{state.message}</p>
        <button className="button-link" onClick={retry}>
          Try again
        </button>
      </section>
    );
  return (
    <p className="auth-card" role="status">
      Checking your session…
    </p>
  );
}

export function RequireAuth() {
  const { state } = useAuth();
  const { pathname } = useLocation();
  if (state.status === "guest")
    return <Navigate to="/login" state={{ from: pathname }} replace />;
  if (state.status !== "authenticated") return <AuthStatus />;
  return <Outlet />;
}
export function RequireRole({
  role,
  children,
}: PropsWithChildren<{ role: UserRole }>) {
  const { state } = useAuth();
  if (state.status !== "authenticated") return <AuthStatus />;
  return state.user.role === role ? (
    children
  ) : (
    <Navigate to={workspaces[state.user.role]} replace />
  );
}
export function GuestOnlyRoute({ children }: PropsWithChildren) {
  const { state } = useAuth();
  const { pathname, state: locationState } = useLocation();
  if (state.status === "authenticated") {
    // The login form owns a successful submission's navigation.
    const destination =
      pathname === "/login" &&
      locationState?.from === workspaces[state.user.role]
        ? locationState.from
        : workspaces[state.user.role];
    return <Navigate to={destination} replace />;
  }
  if (state.status !== "guest") return <AuthStatus />;
  return children;
}
export function ChildModeGuard() {
  return (
    <section className="workspace-card">
      <h1>Child Learning Space</h1>
      <p>
        Child Learning Mode requires an authorized launch from a parent
        workspace. Launches are unavailable in this release.
      </p>
    </section>
  );
}
