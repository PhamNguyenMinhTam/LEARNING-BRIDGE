import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { ChildLearningAccess, MatchingAssignment } from "@mindora/shared";
import {
  apiClient,
  errorMessage,
  learningExpired,
  statusOf,
} from "../../services/api-client";
import { MatchStudio } from "../matching/MatchStudio";
import { assignedRun, matchingChildPath } from "../matching/matching-runtime";
import { Mimo, sensoryAttributes } from "./Mimo";
import "./sensory.css";

export function LaunchLearning({
  childId,
  assignmentId,
}: {
  childId: string;
  assignmentId?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function launch() {
    setBusy(true);
    setError("");
    try {
      await apiClient.post(`/children/${childId}/child-mode`);
      window.location.replace(
        assignmentId
          ? `/child/lessons/${encodeURIComponent(assignmentId)}`
          : "/child",
      );
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" disabled={busy} onClick={() => void launch()}>
        {busy
          ? "Opening learning…"
          : assignmentId
            ? "Start Learning"
            : "Launch Child Mode"}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

function FocusActivity({
  access,
  assignment,
}: {
  access: ChildLearningAccess;
  assignment: MatchingAssignment;
}) {
  const run = useMemo(
    () => assignedRun(access.id, assignment.id, assignment.activeSessionId),
    [access.id, assignment.id, assignment.activeSessionId],
  );
  return (
    <MatchStudio
      title={assignment.title}
      run={run}
      appearance={access.settings}
      sessionPath={matchingChildPath(access.id) + "/matching-sessions"}
    />
  );
}

export function ChildLearningSpace() {
  const { assignmentId } = useParams();
  const navigate = useNavigate();
  const [access, setAccess] = useState<ChildLearningAccess>();
  const [assignments, setAssignments] = useState<MatchingAssignment[]>();
  const [error, setError] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  const [reload, setReload] = useState(0);
  const [resting, setResting] = useState(false);
  const [welcoming, setWelcoming] = useState(true);
  const [exiting, setExiting] = useState(false);
  const expired = useRef(false);
  const expire = useCallback(() => {
    expired.current = true;
    setAccess(undefined);
    setAssignments(undefined);
    setUnavailable(true);
    setError("");
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      if (expired.current || controller.signal.aborted) return;
      try {
        const { data } = await apiClient.get<{ data: ChildLearningAccess }>(
          "/child-mode/me",
          { signal: controller.signal },
        );
        if (expired.current || controller.signal.aborted) return;
        if (!data.data?.settings || !data.data.id) expire();
        else setAccess(data.data);
      } catch (cause) {
        if (expired.current || controller.signal.aborted) return;
        if (statusOf(cause) === 401 || statusOf(cause) === 403) expire();
        else setError(errorMessage(cause));
      }
    }
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, 30000);
    window.addEventListener("focus", check);
    learningExpired.addEventListener("expired", expire);
    void check();
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
      learningExpired.removeEventListener("expired", expire);
    };
  }, [expire, reload]);

  const deadline = access?.expiresAt;
  useEffect(() => {
    if (!deadline) return;
    const timer = window.setTimeout(
      expire,
      Math.max(0, Date.parse(deadline) - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [deadline, expire]);

  const childId = access?.id;
  useEffect(() => {
    if (!childId) return;
    const controller = new AbortController();
    void apiClient
      .get<{ data: MatchingAssignment[] }>(
        matchingChildPath(childId) + "/matching-assignments",
        { signal: controller.signal },
      )
      .then(({ data }) => {
        if (!expired.current && !controller.signal.aborted)
          setAssignments(data.data);
      })
      .catch((cause: unknown) => {
        if (expired.current || controller.signal.aborted) return;
        if (statusOf(cause) === 401 || statusOf(cause) === 403) expire();
        else setError(errorMessage(cause));
      });
    return () => controller.abort();
  }, [assignmentId, childId, expire, reload]);

  useEffect(() => {
    if (!welcoming) return;
    const timer = window.setTimeout(() => setWelcoming(false), 6500);
    return () => window.clearTimeout(timer);
  }, [welcoming]);

  async function exit() {
    setExiting(true);
    setError("");
    try {
      await apiClient.post("/child-mode/exit");
      expire();
      navigate("/login", { replace: true, state: { from: "/parent" } });
    } catch (cause) {
      setError(errorMessage(cause));
      setExiting(false);
    }
  }

  const assignment = assignments?.find((entry) => entry.id === assignmentId);
  return (
    <main
      className="child-learning sensory-surface"
      {...(access && sensoryAttributes(access.settings))}
    >
      <div className="child-content">
        <header className="child-header">
          {assignmentId ? (
            <Link to="/child">Activities</Link>
          ) : (
            <span>MINDORA</span>
          )}
          <button type="button" disabled={exiting} onClick={() => void exit()}>
            Parent sign-in
          </button>
        </header>
        {error && (
          <div role="alert">
            {error}{" "}
            <button
              type="button"
              onClick={() => {
                setError("");
                setReload(reload + 1);
              }}
            >
              Try again
            </button>
          </div>
        )}
        {unavailable ? (
          <>
            <h1>Child Learning Space</h1>
            <p>
              Child Learning Mode requires an authorized launch from a parent
              workspace.
            </p>
          </>
        ) : !access ? (
          <>
            <h1>Child Learning Space</h1>
            <p role="status">Checking learning access…</p>
          </>
        ) : assignmentId ? (
          <>
            <h1>{assignment?.title ?? "Learning activity"}</h1>
            {assignment ? (
              <div className="match-page">
                <FocusActivity
                  key={assignment.id}
                  access={access}
                  assignment={assignment}
                />
              </div>
            ) : assignments ? (
              <p role="status">This activity is unavailable.</p>
            ) : (
              <p role="status">Loading activity…</p>
            )}
          </>
        ) : (
          <>
            <h1>
              {resting ? "Take a break" : `Hello, ${access.displayName}!`}
            </h1>
            {access.settings.mascotVisible && (
              <Mimo
                state={resting ? "RESTING" : welcoming ? "WELCOME" : "IDLE"}
              />
            )}
            <button
              type="button"
              onClick={() => {
                setResting(!resting);
                setWelcoming(!resting);
              }}
            >
              {resting ? "Back to activities" : "Take a break"}
            </button>
            {!resting && (
              <>
                <h2>Your activities</h2>
                {!assignments ? (
                  <p role="status">Loading activities…</p>
                ) : assignments.length ? (
                  <ul className="child-activities">
                    {assignments.map((entry) => (
                      <li key={entry.id}>
                        <Link
                          to={`/child/lessons/${entry.id}`}
                          onPointerEnter={() => setWelcoming(true)}
                          onFocus={() => setWelcoming(true)}
                        >
                          <svg
                            viewBox="0 0 92 62"
                            width="92"
                            height="62"
                            aria-hidden="true"
                          >
                            <rect
                              x="3"
                              y="8"
                              width="47"
                              height="47"
                              rx="14"
                              fill="var(--learning-tint)"
                              stroke="var(--learning-accent)"
                            />
                            <rect
                              x="42"
                              y="8"
                              width="47"
                              height="47"
                              rx="14"
                              fill="var(--learning-surface)"
                              stroke="var(--learning-accent)"
                            />
                            <circle
                              cx="27"
                              cy="32"
                              r="9"
                              fill="var(--learning-accent)"
                            />
                            <circle
                              cx="65"
                              cy="32"
                              r="9"
                              fill="var(--learning-accent)"
                            />
                          </svg>
                          <strong>{entry.title}</strong>
                          <span>
                            {entry.activeSessionId ? "Continue" : "Start"}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No activities are available yet.</p>
                )}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
