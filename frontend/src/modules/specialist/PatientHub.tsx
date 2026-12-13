import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, useParams } from "react-router";
import type { SpecialistOverview } from "@mindora/shared";
import { useAuth } from "../auth/context";
import { useChildSelection } from "../children/ChildSelection";
import { ActivityTimeline, PatientRecords } from "./PatientRecords";
import { usePatientData } from "./use-patient-data";
import { LearningJourney } from "../children/LearningJourney";

const base = "/specialist/patients";

export function SpecialistDashboard() {
  const [revision, setRevision] = useState(0);
  const result = usePatientData<SpecialistOverview>(
    "/specialist/overview",
    revision,
  );
  const data = result?.data;
  return (
    <section className="patient-dashboard">
      <h1>Specialist overview</h1>
      {!result && <p role="status">Loading workspace…</p>}
      {result?.error && (
        <>
          <p role="alert">{result.error}</p>
          <button onClick={() => setRevision((value) => value + 1)}>
            Try again
          </button>
        </>
      )}
      {data && (
        <>
          <dl className="patient-metrics">
            <div>
              <dt>Authorized child profiles</dt>
              <dd>{data.patientCount}</dd>
              <Link to={base}>Open Patient Hub</Link>
            </div>
            <div>
              <dt>Active learning goals</dt>
              <dd>{data.activeGoalCount}</dd>
            </div>
            <div>
              <dt>Pending invitations</dt>
              <dd>{data.pendingInvitationCount}</dd>
              <Link to="/specialist/invitations">Open invitations</Link>
            </div>
          </dl>
          <section className="patient-panel">
            <h2>Recent educational activity</h2>
            <ActivityTimeline
              events={data.activity}
              names={
                new Map(
                  data.patients.map((patient) => [
                    patient.id,
                    patient.displayName,
                  ]),
                )
              }
            />
          </section>
        </>
      )}
    </section>
  );
}

const sections = [
  ["overview", "Overview", ""],
  ["goals", "Learning Goals", "/goals"],
  ["notes", "Notes", "/notes"],
  ["activity", "Activity", "/activity"],
  ["journey", "Learning Journey", "/learning-journey"],
] as const;

export function PatientHub({
  section = "overview",
}: {
  section?: (typeof sections)[number][0];
}) {
  const { childId } = useParams();
  const { state } = useAuth();
  const { children, loading, error, selected, select, refresh } =
    useChildSelection();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("ascending");
  const [deniedChild, setDeniedChild] = useState("");
  const [revision, setRevision] = useState(0);
  const overview = usePatientData<SpecialistOverview>(
    "/specialist/overview",
    revision,
  );
  const counts = new Map(
    overview?.data?.patients.map((patient) => [
      patient.id,
      patient.activeGoalCount,
    ]),
  );
  const actor = state.status === "authenticated" ? state.user.id : "";
  const requested = children.find((child) => child.id === childId);
  const authorized =
    requested && childId !== deniedChild ? requested : undefined;

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!loading) select(authorized?.id ?? "");
  }, [authorized?.id, loading, select]);

  const onDenied = useCallback(() => {
    setDeniedChild(childId ?? "");
    select("");
    void refresh();
    setRevision((value) => value + 1);
  }, [childId, refresh, select]);

  const query = search.trim().toLocaleLowerCase();
  const matches = children
    .filter(
      (child) =>
        child.id !== deniedChild &&
        (!status || child.status === status) &&
        (child.displayName.toLocaleLowerCase().includes(query) ||
          child.id.includes(query)),
    )
    .sort(
      (a, b) =>
        (sort === "ascending" ? 1 : -1) *
        a.displayName.localeCompare(b.displayName),
    );

  return (
    <section className="patient-dashboard">
      <h1>Patient Hub</h1>
      <div className={childId ? "patient-grid has-detail" : "patient-grid"}>
        <aside
          className="patient-panel patient-list"
          aria-label="Authorized children"
        >
          <h2>Authorized children</h2>
          <label>
            Search by name or ID
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <div className="patient-list-filters">
            <label>
              Status
              <select
                aria-label="Profile status"
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="">All statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </label>
            <label>
              Sort by name
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
              >
                <option value="ascending">A–Z</option>
                <option value="descending">Z–A</option>
              </select>
            </label>
          </div>
          {error && (
            <>
              <p role="alert">{error}</p>
              <button onClick={() => void refresh()}>Retry profiles</button>
            </>
          )}
          {loading && <p role="status">Loading profiles…</p>}
          {!loading && !error && !matches.length && (
            <p>
              {children.length
                ? "No matching profiles."
                : "No authorized child profiles yet."}
            </p>
          )}
          <ul>
            {matches.map((child) => (
              <li key={child.id}>
                <Link
                  to={`${base}/${child.id}`}
                  aria-current={childId === child.id ? "page" : undefined}
                >
                  <strong>{child.displayName}</strong>
                  <small>
                    ID {child.id} ·{" "}
                    {child.status === "ACTIVE" ? "Active" : "Archived"}
                  </small>
                  {counts.has(child.id) && (
                    <small>Active goals: {counts.get(child.id)}</small>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </aside>
        <div className="patient-panel patient-detail">
          {!childId ? (
            <p>Select a child to view their educational records.</p>
          ) : (
            <>
              <Link to={base} className="patient-back">
                Back to patient list
              </Link>
              {!authorized &&
                (loading ? (
                  <p role="status">Checking access…</p>
                ) : (
                  <>
                    <p role="alert">This child profile is unavailable.</p>
                    <button
                      onClick={() => {
                        setDeniedChild("");
                        void refresh();
                      }}
                    >
                      Check access again
                    </button>
                  </>
                ))}
              {authorized && authorized.id === selected && (
                <div className="patient-detail-content" key={authorized.id}>
                  <nav aria-label="Patient sections" className="patient-tabs">
                    {sections.map(([key, label, suffix]) => (
                      <NavLink
                        end
                        to={`${base}/${authorized.id}${suffix}`}
                        key={key}
                      >
                        {label}
                      </NavLink>
                    ))}
                    <Link to={`${base}/${authorized.id}/media`}>
                      Media Studio
                    </Link>
                    <Link to={`${base}/${authorized.id}/sensory`}>
                      Sensory Studio
                    </Link>
                    <Link to={`${base}/${authorized.id}/lessons`}>
                      Lesson Studio
                    </Link>
                  </nav>
                  {section === "journey" ? (
                    <LearningJourney childId={authorized.id} specialist />
                  ) : (
                    <PatientRecords
                      key={section}
                      childId={authorized.id}
                      section={section}
                      profileHeader={
                        <>
                          <h2>{authorized.displayName}</h2>
                          <p>
                            ID {authorized.id} ·{" "}
                            <span className="patient-status">
                              {authorized.status === "ACTIVE"
                                ? "Active"
                                : "Archived"}
                            </span>
                          </p>
                          {section === "overview" && (
                            <p>
                              Profile created{" "}
                              <time dateTime={authorized.createdAt}>
                                {new Date(
                                  authorized.createdAt,
                                ).toLocaleDateString()}
                              </time>
                            </p>
                          )}
                        </>
                      }
                      actor={actor}
                      onDenied={onDenied}
                      changed={() => setRevision((value) => value + 1)}
                    />
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
