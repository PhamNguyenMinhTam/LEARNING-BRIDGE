import { useEffect, useMemo, useState } from "react";
import { matchingDemos, type MatchingAssignment } from "@mindora/shared";
import { apiClient, errorMessage } from "../../services/api-client";
import { useChildSelection } from "../children/ChildSelection";
import { MatchStudio } from "./MatchStudio";
import { assignedRun, matchingChildPath, previewRun } from "./matching-runtime";

const demos = matchingDemos();

function AssignedPractice({ child }: { child: string }) {
  const [assignments, setAssignments] = useState<MatchingAssignment[]>();
  const [selection, setSelection] = useState<MatchingAssignment>();
  const [error, setError] = useState("");
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void apiClient
      .get<{ data: MatchingAssignment[] }>(
        matchingChildPath(child) + "/matching-assignments",
        { signal: controller.signal },
      )
      .then(({ data }) => setAssignments(data.data))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      });
    return () => controller.abort();
  }, [child, generation]);
  const run = useMemo(
    () =>
      selection && assignedRun(child, selection.id, selection.activeSessionId),
    [child, selection],
  );
  if (selection && run)
    return (
      <>
        <MatchStudio
          title={selection.title}
          run={run}
          sessionPath={matchingChildPath(child) + "/matching-sessions"}
        />
        <button
          type="button"
          onClick={() => {
            setSelection(undefined);
            setAssignments(undefined);
            setError("");
            setGeneration(generation + 1);
          }}
        >
          Back to assignments
        </button>
      </>
    );
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {!error && !assignments && <p role="status">Loading assignments…</p>}
      {assignments?.length === 0 && (
        <p>No Matching assignments are available for this child.</p>
      )}
      {assignments?.length ? (
        <ul className="match-controls">
          {assignments.map((assignment) => (
            <li key={assignment.id}>
              <button type="button" onClick={() => setSelection(assignment)}>
                {assignment.title}
                {assignment.activeSessionId ? " · Continue session" : ""}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

export function MatchingPreviewPage() {
  const [topic, setTopic] = useState(0);
  const config = demos[topic]!;
  const run = useMemo(() => previewRun(config), [config]);
  return (
    <div className="match-page">
      <h1>Match Studio</h1>
      <label>
        Preview lesson{" "}
        <select
          value={topic}
          onChange={(event) => setTopic(Number(event.target.value))}
        >
          {demos.map((demo, index) => (
            <option value={index} key={demo.title}>
              {demo.title}
            </option>
          ))}
        </select>
      </label>
      <MatchStudio key={topic} title={config.title} run={run} preview />
    </div>
  );
}

export function MatchingPracticePage() {
  const { children, selected, select, error } = useChildSelection();
  return (
    <div className="match-page">
      <h1>Assigned practice test</h1>
      {error && <p role="alert">{error}</p>}
      <label>
        Child{" "}
        <select
          value={selected}
          onChange={(event) => select(event.target.value)}
        >
          <option value="">Select a child</option>
          {children
            .filter((child) => child.status === "ACTIVE")
            .map((child) => (
              <option value={child.id} key={child.id}>
                {child.displayName}
              </option>
            ))}
        </select>
      </label>
      {selected && <AssignedPractice key={selected} child={selected} />}
    </div>
  );
}
