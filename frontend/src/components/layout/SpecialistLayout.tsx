import { useState } from "react";
import { NavLink, Outlet } from "react-router";
import { useAuth } from "../../modules/auth/context";
import { errorMessage } from "../../services/api-client";
import "../../styles/specialist.css";

const links = [
  ["/specialist", "Overview"],
  ["/specialist/patients", "Patient Hub"],
  ["/specialist/match-studio", "Match Studio"],
  ["/specialist/invitations", "Invitations"],
  ["/specialist/access-history", "Access History"],
];

export function SpecialistLayout() {
  const { state, logout } = useAuth();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  if (state.status !== "authenticated") return null;
  return (
    <div className="specialist-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="specialist-topbar">
        <span className="wordmark">MINDORA</span>
        <div>
          <span>{state.user.displayName} · Specialist</span>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setError("");
              setPending(true);
              void logout()
                .catch((cause) => setError(errorMessage(cause)))
                .finally(() => setPending(false));
            }}
          >
            Log out
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </header>
      <nav className="specialist-nav" aria-label="Specialist workspace">
        {links.map(([to, label], index) => (
          <NavLink key={to} to={to!} end={index === 0}>
            {label}
          </NavLink>
        ))}
      </nav>
      <main
        className="specialist-main"
        id="main-content"
        tabIndex={-1}
        key={state.user.id}
      >
        <Outlet />
      </main>
    </div>
  );
}
