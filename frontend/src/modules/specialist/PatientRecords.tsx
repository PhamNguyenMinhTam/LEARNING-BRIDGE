import { useEffect, useRef, useState, type ReactNode } from "react";
import type {
  EducationalNote,
  GoalStatus,
  LearningGoal,
  PatientActivity,
} from "@mindora/shared";
import { apiClient, errorMessage, statusOf } from "../../services/api-client";
import { GoalForm, NoteForm } from "./PatientForms";
import { usePatientData } from "./use-patient-data";

const eventLabels: Record<string, string> = {
  CHILD_PROFILE_CREATED: "Child profile created",
  CHILD_PROFILE_UPDATED: "Child profile updated",
  LEARNING_GOAL_CREATED: "Learning goal created",
  LEARNING_GOAL_UPDATED: "Learning goal updated",
  LEARNING_GOAL_ARCHIVED: "Learning goal archived",
  EDUCATIONAL_NOTE_CREATED: "Educational note created",
  NOTE_CREATED: "Educational note created",
  VERSION_PUBLISHED: "Lesson version published",
  LESSON_ASSIGNED: "Lesson assigned",
  SESSION_STARTED: "Practice started",
  SESSION_COMPLETED: "Practice completed",
};

export function ActivityTimeline({
  events,
  names,
}: {
  events: PatientActivity[];
  names?: Map<string, string>;
}) {
  return events.length ? (
    <ol className="patient-records">
      {events.map((event) => (
        <li key={event.id}>
          <strong>{eventLabels[event.type] ?? event.type}</strong>
          {names?.get(event.childId) && <span>{names.get(event.childId)}</span>}
          <time dateTime={event.createdAt}>
            {new Date(event.createdAt).toLocaleString()}
          </time>
        </li>
      ))}
    </ol>
  ) : (
    <p>No educational activity yet.</p>
  );
}

function GoalSummary({ goal }: { goal: LearningGoal }) {
  return (
    <>
      <h3>{goal.title}</h3>
      <p>
        {goal.category} ·{" "}
        <span className="patient-status">
          {goal.status === "ACTIVE" ? "Active" : "Archived"}
        </span>
      </p>
      {goal.description && <p className="patient-text">{goal.description}</p>}
      {goal.reviewOn && (
        <p>
          Review date <time dateTime={goal.reviewOn}>{goal.reviewOn}</time>
        </p>
      )}
    </>
  );
}

export function PatientRecords({
  childId,
  section,
  profileHeader,
  actor,
  changed,
  onDenied,
  readOnly = false,
}: {
  childId: string;
  profileHeader: ReactNode;
  section: "overview" | "goals" | "notes" | "activity";
  actor: string;
  changed: () => void;
  onDenied: () => void;
  readOnly?: boolean;
}) {
  const base = `/children/${childId}`;
  const [filter, setFilter] = useState<GoalStatus | "">("");
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<"new" | "edit" | "view" | "archive">();
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [denied, setDenied] = useState(false);
  const mutation = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => mutation.current?.abort(), []);

  const goalSection = section === "goals" || section === "overview";
  const status = section === "overview" ? "ACTIVE" : filter;
  const goals = usePatientData<LearningGoal[]>(
    goalSection ? `${base}/goals${status ? `?status=${status}` : ""}` : "",
    revision,
  );
  const notes = usePatientData<EducationalNote[]>(
    section === "notes" ? `${base}/notes` : "",
    revision,
  );
  const activity = usePatientData<PatientActivity[]>(
    section === "activity" ? `${base}/activities` : "",
    revision,
  );
  const detail = usePatientData<LearningGoal>(
    section === "goals" && selected ? `${base}/goals/${selected}` : "",
    revision,
  );
  const resource = goalSection ? goals : section === "notes" ? notes : activity;
  const rejected = denied || resource?.denied;
  useEffect(() => {
    if (rejected) onDenied();
  }, [rejected, onDenied]);

  function close() {
    setEditor(undefined);
    setSelected("");
    setError("");
  }

  async function save(path: string, method: "post" | "patch", body?: object) {
    if (mutation.current) return;
    const controller = new AbortController();
    mutation.current = controller;
    setBusy(true);
    setError("");
    try {
      await apiClient[method](path, body, { signal: controller.signal });
      if (controller.signal.aborted) return;
      close();
      setRevision((value) => value + 1);
      changed();
    } catch (cause) {
      if (controller.signal.aborted) return;
      setError(errorMessage(cause));
      if ([401, 403].includes(statusOf(cause) ?? 0)) setDenied(true);
    } finally {
      mutation.current = undefined;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  if (rejected)
    return <p role="alert">This child profile or record is unavailable.</p>;
  const activeNote = notes?.data?.find((note) => note.id === selected);
  return (
    <section
      className="patient-section"
      aria-label={section === "overview" ? "Active learning goals" : undefined}
    >
      {resource?.data && profileHeader}
      {section === "overview" && <h3>Active learning goals</h3>}
      {section === "goals" && (
        <div className="patient-actions">
          <label>
            Status
            <select
              aria-label="Goal status"
              value={filter}
              onChange={(event) =>
                setFilter(event.target.value as GoalStatus | "")
              }
            >
              <option value="">All goals</option>
              <option value="ACTIVE">Active</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </label>
          <button
            className="patient-primary"
            onClick={() => {
              close();
              setEditor("new");
            }}
            disabled={busy}
          >
            New goal
          </button>
        </div>
      )}
      {section === "notes" && !readOnly && (
        <button
          className="patient-primary"
          onClick={() => {
            close();
            setEditor("new");
          }}
          disabled={busy}
        >
          New note
        </button>
      )}
      {(error || resource?.error || detail?.error) && (
        <p role="alert">{error || resource?.error || detail?.error}</p>
      )}
      {resource?.error && (
        <button onClick={() => setRevision((value) => value + 1)}>
          Try again
        </button>
      )}
      {(!resource || (selected && goalSection && !detail)) && (
        <p role="status">Loading records…</p>
      )}
      {section === "goals" && editor === "new" && (
        <GoalForm
          key="new-goal"
          busy={busy}
          cancel={close}
          save={(body) => void save(`${base}/goals`, "post", body)}
        />
      )}
      {detail?.data && editor === "view" && (
        <article className="patient-form" aria-label="Learning goal detail">
          <GoalSummary goal={detail.data} />
          <button onClick={close}>Close goal</button>
        </article>
      )}
      {detail?.data?.status === "ACTIVE" && editor === "edit" && (
        <GoalForm
          key={selected}
          goal={detail.data}
          busy={busy}
          cancel={close}
          save={(body) => void save(`${base}/goals/${selected}`, "patch", body)}
        />
      )}
      {detail?.data && editor === "archive" && (
        <div
          className="patient-form"
          role="group"
          aria-label="Archive confirmation"
        >
          <p>Archive {detail.data.title}? Its history will be preserved.</p>
          <div className="patient-actions">
            <button
              className="patient-primary"
              disabled={busy}
              onClick={() =>
                void save(`${base}/goals/${selected}/archive`, "post", {})
              }
            >
              Confirm archive
            </button>
            <button disabled={busy} onClick={close}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {goals?.data &&
        (goals.data.length ? (
          <ul className="patient-records">
            {goals.data.map((goal) => (
              <li key={goal.id}>
                <GoalSummary goal={goal} />
                {section === "goals" && (
                  <div className="patient-actions">
                    <button
                      disabled={busy}
                      onClick={() => {
                        setSelected(goal.id);
                        setEditor("view");
                        setError("");
                      }}
                    >
                      View goal
                    </button>
                    {goal.status === "ACTIVE" && (
                      <>
                        <button
                          disabled={busy}
                          onClick={() => {
                            setSelected(goal.id);
                            setEditor("edit");
                            setError("");
                          }}
                        >
                          Edit goal
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => {
                            setSelected(goal.id);
                            setEditor("archive");
                            setError("");
                          }}
                        >
                          Archive goal
                        </button>
                      </>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>No learning goals match this view.</p>
        ))}
      {section === "notes" &&
        !readOnly &&
        (editor === "new" || (editor === "edit" && activeNote)) && (
          <NoteForm
            key={selected || "new-note"}
            note={activeNote}
            busy={busy}
            cancel={close}
            save={(body) =>
              void save(
                `${base}/notes${selected ? `/${selected}` : ""}`,
                selected ? "patch" : "post",
                body,
              )
            }
          />
        )}
      {notes?.data &&
        (notes.data.length ? (
          <ul className="patient-records">
            {notes.data.map((note) => (
              <li key={note.id}>
                <p className="patient-text">{note.body}</p>
                <p>
                  {note.visibility === "AUTHOR_ONLY" ? "Only me" : "Care team"}{" "}
                  ·{" "}
                  <time dateTime={note.updatedAt}>
                    {new Date(note.updatedAt).toLocaleDateString()}
                  </time>
                </p>
                {!readOnly && note.authorId === actor && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      setSelected(note.id);
                      setEditor("edit");
                      setError("");
                    }}
                  >
                    Edit note
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>No educational notes yet.</p>
        ))}
      {activity?.data && <ActivityTimeline events={activity.data} />}
    </section>
  );
}
