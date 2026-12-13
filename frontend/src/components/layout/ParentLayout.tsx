import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useAuth } from "../../modules/auth/context";
import { useChildSelection } from "../../modules/children/ChildSelection";
import { errorMessage } from "../../services/api-client";
import "../../styles/parent-workspace.css";

export function ParentLayout() {
  const { state, logout } = useAuth();
  const { children, selected, select, loading, error, refresh } =
    useChildSelection();
  const location = useLocation();
  const navigate = useNavigate();
  const [, routeChild, section] =
    location.pathname.match(/^\/parent\/children\/([^/]+)(\/[^/]+)?\/?$/) ?? [];
  const child = children.find(({ id }) => id === (routeChild ?? selected));
  const active = child?.status === "ACTIVE";
  const [logoutError, setLogoutError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (routeChild && !loading) select(routeChild);
  }, [routeChild, loading, select]);

  if (state.status !== "authenticated") return null;
  const base = child ? `/parent/children/${child.id}` : "";
  const links = [
    ["/parent", "Overview"],
    ["/parent/children", "My Children"],
    ...(import.meta.env.DEV
      ? [["/parent/matching-practice", "Assigned practice test"]]
      : []),
    ...(child
      ? [
          [base + "/assignments", "Assigned Lessons"],
          [base + "/learning-journey", "Learning Journey"],
          [base + "/notes", "Educational Notes"],
          [base + "/access", "Specialist Access"],
        ]
      : []),
    ...(active
      ? [
          [base + "/media", "Personal Media"],
          [base + "/sensory", "Sensory Settings"],
        ]
      : []),
  ];

  return (
    <div className="parent-workspace">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <header className="parent-header">
        <div className="parent-account">
          <span className="wordmark">MINDORA</span>
          <span>Signed in as {state.user.displayName} (PARENT)</span>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setPending(true);
              setLogoutError("");
              void logout()
                .catch((cause) => setLogoutError(errorMessage(cause)))
                .finally(() => setPending(false));
            }}
          >
            Log out
          </button>
        </div>
        {logoutError && <p role="alert">{logoutError}</p>}
        <label className="parent-child">
          Select a child
          <select
            id="child-selection"
            value={child?.id ?? ""}
            onChange={(event) => {
              const id = event.target.value;
              select(id);
              if (routeChild) {
                const next = children.find((entry) => entry.id === id);
                const suffix =
                  next?.status !== "ACTIVE" &&
                  ["/media", "/sensory"].includes(section ?? "")
                    ? ""
                    : (section ?? "");
                void navigate(
                  id ? `/parent/children/${id}${suffix}` : "/parent",
                );
              }
            }}
          >
            <option value="">Choose a profile</option>
            {children.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.displayName} ({entry.status})
              </option>
            ))}
          </select>
        </label>
        <nav aria-label="Parent workspace">
          {links.map(([to, label]) => (
            <NavLink key={to} end to={to!}>
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main id="main-content" tabIndex={-1} key={state.user.id}>
        {error && (
          <p role="alert">
            {error}{" "}
            <button onClick={() => void refresh()}>Retry profiles</button>
          </p>
        )}
        {routeChild && !child ? (
          <p role={loading ? "status" : "alert"}>
            {loading
              ? "Checking profile access…"
              : "This child profile is unavailable."}
          </p>
        ) : (
          <Outlet key={child?.id} />
        )}
      </main>
    </div>
  );
}
