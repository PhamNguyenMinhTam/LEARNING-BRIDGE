import { useState } from "react";
import { useAuth } from "../modules/auth/context";
import { errorMessage } from "../services/api-client";

export function AuthenticatedWorkspace({ title }: { title: string }) {
  const { state, logout } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  if (state.status !== "authenticated") return null;
  async function signOut() {
    setPending(true);
    setError("");
    try {
      await logout();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="workspace-card">
      <h1>{title}</h1>
      <p>
        Signed in as {state.user.displayName} ({state.user.role})
      </p>
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="button-link"
        disabled={pending}
        onClick={() => void signOut()}
      >
        {pending ? "Logging out…" : "Log out"}
      </button>
    </section>
  );
}
