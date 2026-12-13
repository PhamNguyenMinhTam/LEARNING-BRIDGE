import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  poolPractice,
  practiceRate,
  type JourneyDetail,
  type JourneySession,
} from "@mindora/shared";
import { usePatientData } from "../specialist/use-patient-data";
import "../../styles/parent-workspace.css";

export const practiceDate = (value: string) => new Date(value).toLocaleString();
const percent = (value: number | null) =>
  value === null ? "Unavailable" : `${Math.round(value)}%`;
const status = (value: string) => value.toLowerCase().replaceAll("_", " ");
const accuracy = ({ firstCorrect, attempted }: JourneySession["metrics"]) =>
  practiceRate(firstCorrect, attempted);
const completion = ({ completed, planned }: JourneySession["metrics"]) =>
  practiceRate(completed, planned);

function PracticeChart({ sessions }: { sessions: JourneySession[] }) {
  const latest = sessions.find(
    (entry) => !["IN_PROGRESS", "PAUSED"].includes(entry.status),
  );
  if (!latest) return null;
  const comparable = sessions
    .filter(
      (entry) =>
        entry.versionId === latest.versionId &&
        !["IN_PROGRESS", "PAUSED"].includes(entry.status),
    )
    .slice(0, 6)
    .reverse();
  return (
    <section className="journey-chart">
      <h3>
        Recent practice for {latest.title} · version {latest.version}
      </h3>
      {comparable.map((entry) => (
        <div key={entry.id} className="journey-chart-row">
          <time dateTime={entry.startedAt}>
            {practiceDate(entry.startedAt)}
          </time>
          {(
            [
              ["First-attempt accuracy", accuracy(entry.metrics)],
              ["Trial completion", completion(entry.metrics)],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <span>
                {label} · {percent(value)}
              </span>
              <div className="journey-bar" aria-hidden="true">
                <span style={{ width: `${value ?? 0}%` }} />
              </div>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

function SessionDetail({
  path,
  specialist,
}: {
  path: string;
  specialist: boolean;
}) {
  const result = usePatientData<JourneyDetail>(path);
  if (result?.error) return <p role="alert">{result.error}</p>;
  const detail = result?.data;
  if (!detail) return <p role="status">Loading session details…</p>;
  const remaining = detail.metrics.planned - detail.trials.length;
  return (
    <div>
      <p>
        {detail.metrics.completed} of {detail.metrics.planned} trials completed.{" "}
        {remaining} with no recorded result.
      </p>
      <p>
        {percent(accuracy(detail.metrics))} first-attempt accuracy.{" "}
        {detail.metrics.assisted} trials with recorded system assistance.
      </p>
      {detail.trials.length > 0 && (
        <ol className="patient-records">
          {detail.trials.map((trial) => (
            <li key={trial.position}>
              <strong>
                Trial {trial.position} · {status(trial.status)}
              </strong>
              <span>
                {trial.attempts} submitted attempts · First{" "}
                {trial.firstCorrect === null
                  ? "unavailable"
                  : trial.firstCorrect
                    ? "correct"
                    : "incorrect"}
                {specialist &&
                  ` · Last ${trial.finalCorrect === null ? "unavailable" : trial.finalCorrect ? "correct" : "incorrect"}`}
              </span>
              <span>
                System assistance{" "}
                {trial.assisted === null
                  ? "unknown"
                  : trial.assisted
                    ? "recorded"
                    : "none recorded"}{" "}
                · Accepted hints {trial.hintsRequested ?? "unavailable"}
              </span>
              {(specialist || trial.externalAssistance === "OBSERVED") && (
                <span>
                  External help{" "}
                  {trial.externalAssistance === "OBSERVED"
                    ? "observed"
                    : trial.externalAssistance === "NONE_REPORTED"
                      ? "none reported"
                      : "unknown"}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function LearningJourney({
  childId,
  specialist = false,
}: {
  childId: string;
  specialist?: boolean;
}) {
  const [query, setQuery] = useSearchParams();
  const assignment = query.get("assignmentId") ?? "";
  const [goal, setGoal] = useState("");
  const [lesson, setLesson] = useState("");
  const [version, setVersion] = useState("");
  const [selected, setSelected] = useState("");
  const [revision, setRevision] = useState(0);
  const base = `/children/${childId}/learning-journey`;
  const result = usePatientData<JourneySession[]>(
    base +
      (assignment
        ? `?${new URLSearchParams({ assignmentId: assignment })}`
        : ""),
    revision,
  );
  const sessions = result?.data ?? [];
  const goals = new Map(sessions.map((entry) => [entry.goalId, entry.goal]));
  const byGoal = sessions.filter((entry) => !goal || entry.goalId === goal);
  const lessons = new Map(byGoal.map((entry) => [entry.lessonId, entry.title]));
  const byLesson = byGoal.filter(
    (entry) => !lesson || entry.lessonId === lesson,
  );
  const versions = new Map(
    byLesson.map((entry) => [
      entry.versionId,
      `${entry.title} · v${entry.version}`,
    ]),
  );
  const visible = byLesson.filter(
    (entry) => !version || entry.versionId === version,
  );
  const total = poolPractice(visible);
  const metrics = [
    ["Recorded sessions", visible.length],
    ["Completed trials", total.completed],
    ["First-attempt accuracy", percent(accuracy(total))],
    [
      "System-independent accuracy",
      percent(
        practiceRate(total.independentCorrect, total.independentEligible),
      ),
    ],
    ["Completion rate", percent(completion(total))],
    ["Trials with system assistance", total.assisted],
  ];
  return (
    <section className="journey">
      <h2>Learning Journey</h2>
      <div className="journey-actions">
        <button onClick={() => setRevision((current) => current + 1)}>
          Refresh results
        </button>
        {assignment && (
          <button
            onClick={() => {
              setGoal("");
              setLesson("");
              setVersion("");
              setSelected("");
              setQuery({});
            }}
          >
            Show all assignments
          </button>
        )}
        {specialist && (
          <>
            <Link to={`/specialist/patients/${childId}/goals`}>
              Learning Goals
            </Link>
            <Link to={`/specialist/patients/${childId}/lessons`}>
              Lesson Studio
            </Link>
          </>
        )}
      </div>
      {!result && <p role="status">Loading practice records…</p>}
      {result?.error && <p role="alert">{result.error}</p>}
      {result?.data && (
        <>
          <div className="journey-actions">
            <label>
              Learning goal
              <select
                value={goal}
                onChange={(event) => {
                  setGoal(event.target.value);
                  setLesson("");
                  setVersion("");
                  setSelected("");
                }}
              >
                <option value="">All goals</option>
                {Array.from(goals, ([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Lesson
              <select
                value={lesson}
                onChange={(event) => {
                  setLesson(event.target.value);
                  setVersion("");
                  setSelected("");
                }}
              >
                <option value="">All lessons</option>
                {Array.from(lessons, ([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Published version
              <select
                value={version}
                onChange={(event) => {
                  setVersion(event.target.value);
                  setSelected("");
                }}
              >
                <option value="">All versions</option>
                {Array.from(versions, ([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!visible.length ? (
            <p>No practice sessions match this view.</p>
          ) : (
            <>
              <p>
                Totals cover {visible.length} displayed practice sessions.
                {visible.some((entry) => entry.synthetic) &&
                  ` Synthetic demo sessions included ${visible.filter((entry) => entry.synthetic).length}.`}{" "}
                Active and paused sessions have provisional results.
              </p>
              <dl className="journey-metrics">
                {metrics.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <p>
                First-attempt accuracy uses submitted answers.
                System-independent accuracy uses completed answered trials with
                known app assistance. Completion uses all planned trials.
              </p>
              <p>
                {total.unassisted} recorded trials without system assistance ·{" "}
                {total.recorded - total.assisted - total.unassisted} with
                unknown assistance. Assisted share among trials with known
                assistance{" "}
                {percent(
                  practiceRate(
                    total.assisted,
                    total.assisted + total.unassisted,
                  ),
                )}
                . Accepted hints{" "}
                {total.hintTelemetryTrials
                  ? `${total.hintsRequested} across ${total.hintTelemetryTrials} trials with hint records`
                  : "unavailable"}
                .
              </p>
              <PracticeChart sessions={visible} />
              <h3>Session history</h3>
              <ol className="patient-records">
                {visible.map((entry) => (
                  <li key={entry.id}>
                    <strong>
                      {entry.title} · version {entry.version}
                      {entry.synthetic && " · Synthetic demo record"}
                    </strong>
                    <span>
                      {entry.goal} · {practiceDate(entry.startedAt)} ·{" "}
                      {status(entry.status)}
                    </span>
                    <span>
                      {entry.metrics.planned} planned ·{" "}
                      {entry.metrics.attempted} attempted ·{" "}
                      {entry.metrics.completed} completed ·{" "}
                      {percent(accuracy(entry.metrics))} first-attempt accuracy
                      · {entry.metrics.assisted} assisted trials
                    </span>
                    <button
                      aria-expanded={selected === entry.id}
                      onClick={() =>
                        setSelected(selected === entry.id ? "" : entry.id)
                      }
                    >
                      {selected === entry.id
                        ? "Hide session details"
                        : "View session details"}
                    </button>
                    {selected === entry.id && (
                      <SessionDetail
                        key={entry.id}
                        path={`${base}/${entry.id}`}
                        specialist={specialist}
                      />
                    )}
                  </li>
                ))}
              </ol>
            </>
          )}
        </>
      )}
    </section>
  );
}
