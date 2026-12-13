import { LaunchLearning } from "../modules/sensory/ChildLearningSpace";
import { Link } from "react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiClient, errorMessage, statusOf } from "../services/api-client";
import { useChildSelection } from "../modules/children/ChildSelection";
import { useParams } from "react-router";
import type {
  GuardianAccessHistoryEntry,
  SpecialistAccessHistoryEntry,
} from "@mindora/shared";

type Link = GuardianAccessHistoryEntry;
const historyLabel = (status: string) =>
  status === "CLOSED_UNSPECIFIED" ? "Closed — reason unavailable" : status;
type Invitation = {
  id: string;
  display_name: string;
  expires_at: string;
  accepted_at?: string | null;
};
type Reply<T> = { success: boolean; data: T };

export function ChildProfilesPage({
  specialist = false,
  panel,
}: {
  specialist?: boolean;
  panel?: "invitations" | "history" | "access";
}) {
  const { childId } = useParams();
  const {
    children,
    selected,
    select,
    refresh,
    loading,
    error: selectionError,
  } = useChildSelection();
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const [linkData, setLinkData] = useState<{ childId: string; links: Link[] }>({
    childId: "",
    links: [],
  });
  const links = linkData.childId === selected ? linkData.links : [];
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [history, setHistory] = useState<SpecialistAccessHistoryEntry[]>([]);
  const [name, setName] = useState("");
  const [declaration, setDeclaration] = useState(false);
  const [specialistId, setSpecialistId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      await refresh();
      if (specialist && panel !== "history") {
        const incoming = await apiClient.get<Reply<Invitation[]>>(
          "/children/invitations/incoming",
        );
        setInvitations(incoming.data.data);
      }
      if (specialist && panel !== "invitations") {
        const past = await apiClient.get<Reply<SpecialistAccessHistoryEntry[]>>(
          "/children/access-history",
        );
        setHistory(past.data.data);
      }
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [specialist, panel, refresh]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (childId && !loading) select(childId);
  }, [childId, loading, select]);
  useEffect(() => {
    let current = true;
    setLinkData({ childId: "", links: [] });
    if (selected && !specialist)
      apiClient
        .get<Reply<Link[]>>(`/children/${selected}/access`)
        .then((response) => {
          if (current)
            setLinkData({ childId: selected, links: response.data.data });
        })
        .catch((e) => {
          if (current) {
            setError(errorMessage(e));
            if ([403, 404].includes(statusOf(e) ?? 0)) {
              select("");
              void refresh();
            }
          }
        });
    return () => {
      current = false;
    };
  }, [selected, specialist, select, refresh]);

  async function action(run: () => Promise<unknown>, refreshLinks = false) {
    setError("");
    try {
      await run();
      await load();
      if (refreshLinks && selected) {
        const response = await apiClient.get<Reply<Link[]>>(
          `/children/${selected}/access`,
        );
        if (selectedRef.current === selected)
          setLinkData({ childId: selected, links: response.data.data });
      }
    } catch (e) {
      setError(errorMessage(e));
      if ([403, 404].includes(statusOf(e) ?? 0)) {
        select("");
        void refresh();
      }
    }
  }
  const child = children.find((item) => item.id === (childId || selected));
  return (
    <section className="workspace-card">
      {!panel && (
        <h1>{specialist ? "Authorized children" : "Child profiles"}</h1>
      )}
      {panel === "access" && <h1>Specialist Access</h1>}
      {!specialist && !panel && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void action(async () => {
              await apiClient.post("/children", {
                displayName: name,
                guardianDeclaration: declaration,
              });
              setName("");
              setDeclaration(false);
            });
          }}
        >
          <label htmlFor="child-name">Display name</label>
          <input
            id="child-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            required
          />
          <label>
            <input
              type="checkbox"
              checked={declaration}
              onChange={(e) => setDeclaration(e.target.checked)}
              required
            />{" "}
            I declare that I am authorized to act as this child's guardian. This
            is not legal verification.
          </label>
          <button type="submit">Create profile</button>
        </form>
      )}
      {(error || selectionError) && (
        <p role="alert" className="auth-error">
          {error || selectionError}
        </p>
      )}
      {childId && !loading && !children.some((item) => item.id === childId) && (
        <p role="alert">This child profile is unavailable.</p>
      )}
      {!panel &&
        specialist &&
        (loading ? (
          <p>Loading profiles…</p>
        ) : children.length === 0 ? (
          <p>No authorized child profiles yet.</p>
        ) : (
          <>
            <label htmlFor="child-selection">Select a child</label>
            <select
              id="child-selection"
              value={selected}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">Select a child</option>
              {children.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.displayName} ({item.status})
                </option>
              ))}
            </select>
          </>
        ))}
      {(!panel || panel === "access") && child && child.id === selected && (
        <section>
          <h2>{child.displayName}</h2>
          {!specialist && !panel && child.status === "ACTIVE" && (
            <div className="match-controls">
              <Link to={`/parent/children/${child.id}/media`}>
                Personal Media Studio
              </Link>
              <Link to={`/parent/children/${child.id}/sensory`}>
                Sensory settings
              </Link>
              <LaunchLearning key={child.id} childId={child.id} />
            </div>
          )}
          <p>Status: {child.status}</p>
          {!specialist && child.status === "ACTIVE" && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void action(() =>
                    apiClient.patch(`/children/${selected}`, {
                      displayName: name,
                    }),
                  );
                }}
              >
                <label htmlFor="edit-name">New display name</label>
                <input
                  id="edit-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={100}
                />
                <button>Update</button>
              </form>
              <button
                onClick={() => {
                  if (
                    window.confirm(
                      "Archive this profile? Historical records will be preserved.",
                    )
                  )
                    void action(() =>
                      apiClient.post(`/children/${selected}/archive`),
                    );
                }}
              >
                Archive profile
              </button>
              <h3>Invite a specialist</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void action(async () => {
                    await apiClient.post(`/children/${selected}/invitations`, {
                      specialistId,
                    });
                    setSpecialistId("");
                  }, true);
                }}
              >
                <label htmlFor="specialist-id">Specialist account ID</label>
                <input
                  id="specialist-id"
                  value={specialistId}
                  onChange={(e) => setSpecialistId(e.target.value)}
                  pattern="[1-9][0-9]*"
                  required
                />
                <button>Invite</button>
              </form>
            </>
          )}
          {!specialist && (
            <>
              <h3>Specialist access history</h3>
              {links.length === 0 ? (
                <p>No relationships yet.</p>
              ) : (
                <ul>
                  {links.map((link) => (
                    <li key={link.id}>
                      {link.user_display_name}:{" "}
                      {historyLabel(link.history_status)}
                      {link.accepted_at && link.status === "PENDING"
                        ? " (accepted; guardian approval needed)"
                        : ""}{" "}
                      {child.status === "ACTIVE" &&
                        link.status === "PENDING" && (
                          <>
                            <button
                              onClick={() =>
                                void action(
                                  () =>
                                    apiClient.post(
                                      `/children/invitations/${link.id}/approve`,
                                    ),
                                  true,
                                )
                              }
                              disabled={!link.accepted_at}
                            >
                              Approve
                            </button>
                            <button
                              onClick={() =>
                                void action(
                                  () =>
                                    apiClient.post(
                                      `/children/invitations/${link.id}/cancel`,
                                    ),
                                  true,
                                )
                              }
                            >
                              Cancel invitation
                            </button>
                          </>
                        )}
                      {child.status === "ACTIVE" &&
                        link.status === "ACTIVE" && (
                          <button
                            onClick={() => {
                              if (
                                window.confirm(
                                  "The specialist will no longer be able to access this child's protected information through the platform. Historical educational records are preserved. Revoke access?",
                                )
                              )
                                void action(
                                  () =>
                                    apiClient.post(
                                      `/children/${selected}/access/${link.id}/revoke`,
                                    ),
                                  true,
                                );
                            }}
                          >
                            Revoke access
                          </button>
                        )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      )}
      {specialist && (
        <>
          {panel !== "history" && (
            <section>
              {panel ? (
                <h1>Incoming invitations</h1>
              ) : (
                <h2>Incoming invitations</h2>
              )}
              {invitations.length === 0 ? (
                <p>No pending invitations.</p>
              ) : (
                <ul>
                  {invitations.map((invite) => (
                    <li key={invite.id}>
                      {invite.display_name} — pending{" "}
                      {invite.accepted_at
                        ? "guardian approval"
                        : "your response"}{" "}
                      {!invite.accepted_at && (
                        <>
                          <button
                            onClick={() =>
                              void action(() =>
                                apiClient.post(
                                  `/children/invitations/${invite.id}/accept`,
                                ),
                              )
                            }
                          >
                            Accept
                          </button>
                          <button
                            onClick={() =>
                              void action(() =>
                                apiClient.post(
                                  `/children/invitations/${invite.id}/decline`,
                                ),
                              )
                            }
                          >
                            Decline
                          </button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {panel !== "invitations" && (
            <section>
              {panel ? <h1>My access history</h1> : <h2>My access history</h2>}
              <p>
                History does not grant access to a child's protected
                information.
              </p>
              {history.length === 0 ? (
                <p>No relationship history yet.</p>
              ) : (
                <ul>
                  {history.map((entry) => (
                    <li key={entry.id}>
                      Relationship {entry.id}: {historyLabel(entry.status)} —
                      invited {new Date(entry.createdAt).toLocaleDateString()}
                      {entry.acceptedAt && (
                        <>
                          ; accepted{" "}
                          {new Date(entry.acceptedAt).toLocaleDateString()}
                        </>
                      )}
                      {entry.grantedAt && (
                        <>
                          ; granted{" "}
                          {new Date(entry.grantedAt).toLocaleDateString()}
                        </>
                      )}
                      {entry.closedAt && (
                        <>
                          ; closed{" "}
                          {new Date(entry.closedAt).toLocaleDateString()}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}
    </section>
  );
}
