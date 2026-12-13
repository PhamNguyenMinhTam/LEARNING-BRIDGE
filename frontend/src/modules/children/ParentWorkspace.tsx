import { useState } from "react";
import { Link, useParams } from "react-router";
import type {
  GuardianAccessHistoryEntry,
  JourneySession,
  ParentAssignment,
  PatientActivity,
} from "@mindora/shared";
import { useAuth } from "../auth/context";
import { LaunchLearning } from "../sensory/ChildLearningSpace";
import { ActivityTimeline, PatientRecords } from "../specialist/PatientRecords";
import { usePatientData } from "../specialist/use-patient-data";
import { useChildSelection } from "./ChildSelection";
import { LearningJourney, practiceDate } from "./LearningJourney";

export function ParentOverview() {
  const { children, selected, loading } = useChildSelection();
  const child = children.find(({ id }) => id === selected);
  if (!child)
    return (
      <section className="parent-panel">
        <h1>Parent overview</h1>
        <h2>Child profiles</h2>
        {loading ? (
          <p role="status">Loading profiles…</p>
        ) : children.length ? (
          <p>Select a child to see their lessons and recent practice.</p>
        ) : (
          <Link to="/parent/children">Create a child profile</Link>
        )}
      </section>
    );
  return <SelectedOverview key={child.id} child={child} />;
}

function SelectedOverview({
  child,
}: {
  child: ReturnType<typeof useChildSelection>["children"][number];
}) {
  const route = `/parent/children/${child.id}`;
  const base = `/children/${child.id}`;
  const assignments = usePatientData<ParentAssignment[]>(
    base + "/parent-assignments",
  );
  const sessions = usePatientData<JourneySession[]>(base + "/learning-journey");
  const activity = usePatientData<PatientActivity[]>(base + "/activities");
  const specialists = usePatientData<GuardianAccessHistoryEntry[]>(
    base + "/access",
  );
  const available = assignments?.data?.filter((item) => item.eligible);
  const linked = specialists?.data?.filter((item) => item.status === "ACTIVE");
  return (
    <section className="parent-panel">
      <h1>{child.displayName}</h1>
      {child.status === "ARCHIVED" && <p>Archived profile</p>}
      <div className="parent-overview-grid">
        <section>
          <h2>Available lessons</h2>
          {!assignments && <p role="status">Loading lessons…</p>}
          {assignments?.error && <p role="alert">{assignments.error}</p>}
          {available &&
            (available.length ? (
              <>
                <ul>
                  {available.slice(0, 4).map((item) => (
                    <li key={item.id}>
                      {item.title} · {item.goal}
                    </li>
                  ))}
                </ul>
                <LaunchLearning childId={child.id} />
              </>
            ) : (
              <p>No lessons are available for practice.</p>
            ))}
          <Link to={route + "/assignments"}>View assigned lessons</Link>
        </section>
        <section>
          <h2>Recent practice</h2>
          {!sessions && <p role="status">Loading practice…</p>}
          {sessions?.error && <p role="alert">{sessions.error}</p>}
          {sessions?.data &&
            (sessions.data.length ? (
              <ul>
                {sessions.data.slice(0, 4).map((item) => (
                  <li key={item.id}>
                    {item.title}
                    {item.synthetic && " · Synthetic demo record"} ·{" "}
                    {practiceDate(item.startedAt)} · {item.metrics.completed}/
                    {item.metrics.planned} trials completed
                  </li>
                ))}
              </ul>
            ) : (
              <p>No practice recorded yet.</p>
            ))}
          <Link to={route + "/learning-journey"}>Open Learning Journey</Link>
        </section>
        <section>
          <h2>Recent activity</h2>
          {!activity && <p role="status">Loading activity…</p>}
          {activity?.error && <p role="alert">{activity.error}</p>}
          {activity?.data && (
            <ActivityTimeline events={activity.data.slice(0, 5)} />
          )}
        </section>
        <section>
          <h2>Authorized specialists</h2>
          {!specialists && <p role="status">Loading access…</p>}
          {specialists?.error && <p role="alert">{specialists.error}</p>}
          {linked &&
            (linked.length ? (
              <ul>
                {linked.map((item) => (
                  <li key={item.id}>{item.user_display_name}</li>
                ))}
              </ul>
            ) : (
              <p>No active specialist relationships.</p>
            ))}
          <Link to={route + "/access"}>Open Specialist Access</Link>
        </section>
      </div>
    </section>
  );
}

export function ParentChildRecords({
  section,
}: {
  section: "assignments" | "journey" | "notes";
}) {
  const { childId = "" } = useParams();
  const { state } = useAuth();
  const { children, refresh } = useChildSelection();
  const child = children.find(({ id }) => id === childId);
  if (!child || state.status !== "authenticated") return null;
  return (
    <section className="parent-panel">
      <h1>{child.displayName}</h1>
      {section === "assignments" && (
        <AssignedLessons key={childId} childId={childId} />
      )}
      {section === "journey" && (
        <LearningJourney key={childId} childId={childId} />
      )}
      {section === "notes" && (
        <PatientRecords
          key={childId}
          childId={childId}
          section="notes"
          profileHeader={<h2>Educational notes</h2>}
          actor={state.user.id}
          readOnly={child.status !== "ACTIVE"}
          onDenied={refresh}
          changed={() => {}}
        />
      )}
    </section>
  );
}

function AssignedLessons({ childId }: { childId: string }) {
  const [revision, setRevision] = useState(0);
  const result = usePatientData<ParentAssignment[]>(
    `/children/${childId}/parent-assignments`,
    revision,
  );
  return (
    <section>
      <h2>Assigned Lessons</h2>
      <button onClick={() => setRevision((current) => current + 1)}>
        Refresh lessons
      </button>
      {!result && <p role="status">Loading assigned lessons…</p>}
      {result?.error && <p role="alert">{result.error}</p>}
      {result?.data &&
        (result.data.length ? (
          <ul className="parent-overview-grid parent-assignment-list">
            {result.data.map((item) => (
              <li key={item.id}>
                <h3>{item.title}</h3>
                <p>
                  {item.goal} · Version {item.version}
                </p>
                <p>
                  {item.status === "OPEN"
                    ? item.eligible
                      ? "Available for practice"
                      : "Open · Practice unavailable"
                    : item.status === "ARCHIVED"
                      ? "Archived"
                      : "Cancelled"}
                </p>
                <p>
                  Assigned {practiceDate(item.assignedAt)}
                  {item.specialist && ` by ${item.specialist}`}
                </p>
                <p>
                  {item.recentPractice
                    ? `Last practice ${practiceDate(item.recentPractice)}`
                    : "No practice recorded yet"}
                </p>
                {item.eligible && (
                  <LaunchLearning childId={childId} assignmentId={item.id} />
                )}
                {item.recentPractice && (
                  <Link
                    to={`/parent/children/${childId}/learning-journey?assignmentId=${item.id}`}
                  >
                    View practice history
                  </Link>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>No lessons have been assigned for this child.</p>
        ))}
    </section>
  );
}
