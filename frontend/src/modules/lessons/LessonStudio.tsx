import { useChildSelection } from "../children/ChildSelection";
import { useEffect, useMemo, useState } from "react";
import { Link, useBeforeUnload, useBlocker, useParams } from "react-router";
import {
  validMatchingReferences,
  type ApiSuccess,
  type LearningGoal,
  type MatchingConfiguration,
  type MatchingTrial,
  type StudioAsset,
  type StudioDetail,
  type StudioVersion,
} from "@mindora/shared";
import { apiClient, errorMessage } from "../../services/api-client";
import { AssetBrowser, useStudioAssets } from "../media/MediaGallery";
import { MatchStudio } from "../matching/MatchStudio";
import { previewRun } from "../matching/matching-runtime";
import { usePatientData } from "../specialist/use-patient-data";
import { newTrial, TrialEditor, type PickAsset } from "./TrialEditor";
import "./lesson-studio.css";

const blank = (): MatchingConfiguration => ({
  metadata: {
    engineKey: "MATCHING",
    schemaVersion: 2,
    configurationVersion: 1,
  },
  title: "",
  learningGoalId: "",
  trials: [],
  support: {
    allowReplayInstruction: true,
    hint: "ON_REQUEST",
    maxAttempts: 2,
    feedback: "CORRECTNESS",
  },
});

function previewIssue(config: MatchingConfiguration, assets: StudioAsset[]) {
  if (!config.title.trim() || !config.learningGoalId)
    return "Enter a lesson title and select a learning goal.";
  if (!config.trials.length) return "Add at least one trial.";
  for (const [index, trial] of config.trials.entries()) {
    if (
      !trial.instruction.trim() ||
      trial.options.length < 2 ||
      !trial.correctOptionId
    )
      return (
        "Trial " +
        (index + 1) +
        " needs instructions, at least two choices, and a correct answer."
      );
    if (
      trial.instructionAudio &&
      !assets.some(
        (asset) =>
          asset.id === trial.instructionAudio && asset.type === "AUDIO",
      )
    )
      return "Replace unavailable instruction audio.";
    for (const stimulus of [
      trial.sample,
      ...trial.options.map((option) => option.stimulus),
    ]) {
      if (
        (stimulus.type === "TEXT" && !stimulus.text.trim()) ||
        (stimulus.type === "IMAGE" &&
          (!stimulus.label.trim() ||
            !assets.some(
              (asset) => asset.id === stimulus.asset && asset.type === "IMAGE",
            )))
      )
        return (
          "Complete the sample and all choices in trial " + (index + 1) + "."
        );
    }
  }
  return validMatchingReferences(config)
    ? undefined
    : "Review your trial and answer selections.";
}

function Editor({
  child,
  root,
  initial,
  studio,
  close,
  changed,
}: {
  child: string;
  root: string;
  initial?: StudioVersion;
  studio: StudioDetail;
  close: () => void;
  changed: () => void;
}) {
  const [stored, setStored] = useState(initial);
  const [config, setConfig] = useState(() => initial?.configuration ?? blank());
  const [description, setDescription] = useState(initial?.description ?? "");
  const [current, setCurrent] = useState(0);
  const [reset, setReset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [picker, setPicker] = useState<Parameters<PickAsset>>();
  const [panel, setPanel] = useState("Properties");
  const library = useStudioAssets(child);
  const goals = usePatientData<LearningGoal[]>(
    "/children/" + child + "/goals?status=ACTIVE",
  );
  const dirty =
    JSON.stringify(config) !==
      JSON.stringify(stored?.configuration ?? blank()) ||
    description !== (stored?.description ?? "");
  const blocker = useBlocker(dirty);
  useBeforeUnload((event) => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  const lesson = studio.lessons.find((item) => item.id === stored?.lessonId);
  const fixedGoal = lesson?.versions.some((item) => item.status !== "DRAFT");
  const editable = !stored || stored.status === "DRAFT";
  const trial = config.trials[current];
  const issue = library.loading
    ? "Loading media..."
    : library.error || previewIssue(config, library.assets);
  const serialized = JSON.stringify(config);
  const { imageScale, contrast, instructionVolume } = studio.sensory;
  const run = useMemo(
    () => previewRun(config, { imageScale, contrast, instructionVolume }),
    [config, imageScale, contrast, instructionVolume],
  );
  const path = stored
    ? root + "/" + stored.lessonId + "/versions/" + stored.id
    : root;

  const choose: PickAsset = (type, apply) => {
    setPicker([type, apply]);
    setPanel("Assets");
  };
  function updateTrial(value: MatchingTrial) {
    setConfig((previous) => ({
      ...previous,
      trials: previous.trials.map((item) =>
        item.id === value.id ? value : item,
      ),
    }));
  }
  function move(index: number) {
    const trials = config.trials.slice();
    const [item] = trials.splice(current, 1);
    if (!item) return;
    trials.splice(index, 0, item);
    setConfig({ ...config, trials });
    setCurrent(index);
  }
  async function action(kind: "save" | "publish" | "assign") {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (kind === "assign") {
        await apiClient.post("/children/" + child + "/assignments", {
          versionId: stored?.id,
        });
        setNotice("Version assigned.");
      } else {
        const configPayload = { configuration: config, description };
        const result =
          kind === "publish"
            ? await apiClient.post<ApiSuccess<StudioVersion>>(
                path + "/publish",
                { revision: stored?.revision },
              )
            : stored
              ? await apiClient.patch<ApiSuccess<StudioVersion>>(path, {
                  ...configPayload,
                  revision: stored.revision,
                })
              : await apiClient.post<ApiSuccess<StudioVersion>>(
                  path,
                  configPayload,
                );
        setStored(result.data.data);
        setConfig(result.data.data.configuration);
        setDescription(result.data.data.description ?? "");
        setNotice(kind === "save" ? "Draft saved." : "Version published.");
      }
      changed();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="studio-actions">
        <button
          type="button"
          onClick={() => {
            if (!dirty || window.confirm("Discard unsaved lesson changes?"))
              close();
          }}
        >
          Back to lessons
        </button>
        <span role="status">
          {dirty
            ? "Unsaved changes"
            : notice ||
              (stored
                ? "Version " +
                  stored.number +
                  " · " +
                  stored.status.toLowerCase()
                : "New draft")}
        </span>
        {editable && (
          <button
            type="button"
            disabled={
              busy || !dirty || !config.title.trim() || !config.learningGoalId
            }
            onClick={() => void action("save")}
          >
            Save draft
          </button>
        )}
        {stored?.status === "DRAFT" && (
          <button
            type="button"
            disabled={busy || dirty || Boolean(issue)}
            onClick={() => void action("publish")}
          >
            Publish
          </button>
        )}
        {stored?.status === "PUBLISHED" && (
          <button
            type="button"
            disabled={
              busy ||
              studio.assignments.some(
                (item) =>
                  item.versionId === stored.id && item.status === "OPEN",
              )
            }
            onClick={() => void action("assign")}
          >
            Assign this version
          </button>
        )}
      </header>
      {error && <p role="alert">{error}</p>}
      {blocker.state === "blocked" && (
        <div role="alert" className="studio-actions">
          <p>Leave this lesson and discard unsaved changes?</p>
          <button type="button" onClick={() => blocker.reset()}>
            Keep editing
          </button>
          <button type="button" onClick={() => blocker.proceed()}>
            Discard and leave
          </button>
        </div>
      )}
      <div
        className="studio-panel-switch studio-actions"
        aria-label="Editor panels"
      >
        {["Assets", "Live preview", "Properties"].map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={panel === name}
            onClick={() => setPanel(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="studio-columns">
        <section aria-label="Assets" data-visible={panel === "Assets"}>
          <h2>Assets</h2>
          <p>Template: Matching</p>
          <Link to={"/specialist/patients/" + child + "/media"}>
            Manage personal media
          </Link>
          {library.error && <p role="alert">{library.error}</p>}
          {picker && (
            <div className="studio-actions">
              <strong>Choose {picker[0].toLowerCase()}</strong>
              <button
                type="button"
                onClick={() => {
                  setPicker(undefined);
                  setPanel("Properties");
                }}
              >
                Cancel selection
              </button>
            </div>
          )}
          <AssetBrowser
            key={picker?.[0] || "browse"}
            assets={library.assets}
            type={picker?.[0]}
            onSelect={
              picker &&
              ((asset) => {
                picker[1](asset);
                setPicker(undefined);
                setPanel("Properties");
              })
            }
          />
        </section>
        <section
          aria-label="Live preview"
          data-visible={panel === "Live preview"}
        >
          <h2>Live preview</h2>
          {issue ? (
            <p role="status">{issue}</p>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setReset((value) => value + 1)}
              >
                Restart preview
              </button>
              <MatchStudio
                key={
                  serialized +
                  ":" +
                  reset +
                  ":" +
                  imageScale +
                  ":" +
                  contrast +
                  ":" +
                  instructionVolume
                }
                title={config.title}
                run={run}
                preview
              />
            </>
          )}
        </section>
        <section aria-label="Properties" data-visible={panel === "Properties"}>
          <h2>Properties</h2>
          {goals?.error && <p role="alert">{goals.error}</p>}
          <fieldset disabled={!editable || busy || Boolean(picker)}>
            <legend>Lesson</legend>
            <label>
              Lesson title{" "}
              <input
                maxLength={160}
                value={config.title}
                onChange={(event) =>
                  setConfig({ ...config, title: event.target.value })
                }
              />
            </label>
            <label>
              Description (optional)
              <textarea
                maxLength={2000}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
            <label>
              Learning goal{" "}
              <select
                disabled={fixedGoal}
                value={config.learningGoalId}
                onChange={(event) =>
                  setConfig({ ...config, learningGoalId: event.target.value })
                }
              >
                <option value="">Select an active goal</option>
                {config.learningGoalId &&
                  !goals?.data?.some(
                    (item) => item.id === config.learningGoalId,
                  ) && (
                    <option value={config.learningGoalId}>
                      Saved goal (unavailable)
                    </option>
                  )}
                {goals?.data?.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Trial{" "}
              <select
                value={trial?.id ?? ""}
                onChange={(event) =>
                  setCurrent(
                    config.trials.findIndex(
                      (item) => item.id === event.target.value,
                    ),
                  )
                }
              >
                {!trial && <option value="">No trials</option>}
                {config.trials.map((item, index) => (
                  <option value={item.id} key={item.id}>
                    Trial {index + 1}
                  </option>
                ))}
              </select>
            </label>
            <div className="studio-actions">
              <button
                type="button"
                disabled={config.trials.length >= 30}
                onClick={() => {
                  setCurrent(config.trials.length);
                  setConfig({
                    ...config,
                    trials: [...config.trials, newTrial()],
                  });
                }}
              >
                Add trial
              </button>
              {trial && (
                <>
                  <button
                    type="button"
                    disabled={current === 0}
                    onClick={() => move(current - 1)}
                  >
                    Move up
                  </button>
                  <button
                    type="button"
                    disabled={current === config.trials.length - 1}
                    onClick={() => move(current + 1)}
                  >
                    Move down
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const trials = config.trials.filter(
                        (item) => item.id !== trial.id,
                      );
                      setConfig({ ...config, trials });
                      setCurrent(
                        Math.max(0, Math.min(current, trials.length - 1)),
                      );
                    }}
                  >
                    Remove trial
                  </button>
                </>
              )}
            </div>
            {trial && (
              <TrialEditor
                key={trial.id}
                trial={trial}
                change={updateTrial}
                assets={library.assets}
                pick={choose}
              />
            )}
            <details>
              <summary>Learning support and feedback</summary>
              <label>
                <input
                  type="checkbox"
                  checked={config.support.allowReplayInstruction}
                  onChange={(event) =>
                    setConfig({
                      ...config,
                      support: {
                        ...config.support,
                        allowReplayInstruction: event.target.checked,
                      },
                    })
                  }
                />{" "}
                Replay instructions
              </label>
              <label>
                Visual hint{" "}
                <select
                  value={config.support.hint}
                  onChange={(event) =>
                    setConfig({
                      ...config,
                      support: {
                        ...config.support,
                        hint: event.target
                          .value as MatchingConfiguration["support"]["hint"],
                      },
                    })
                  }
                >
                  <option value="DISABLED">Disabled</option>
                  <option value="ON_REQUEST">On request</option>
                  <option value="AFTER_INCORRECT">
                    After an incorrect answer
                  </option>
                </select>
              </label>
              <label>
                Attempts per trial{" "}
                <select
                  value={config.support.maxAttempts}
                  onChange={(event) =>
                    setConfig({
                      ...config,
                      support: {
                        ...config.support,
                        maxAttempts: Number(event.target.value),
                      },
                    })
                  }
                >
                  {[1, 2, 3, 4, 5].map((count) => (
                    <option key={count}>{count}</option>
                  ))}
                </select>
              </label>
              <label>
                Feedback{" "}
                <select
                  value={config.support.feedback}
                  onChange={(event) =>
                    setConfig({
                      ...config,
                      support: {
                        ...config.support,
                        feedback: event.target
                          .value as MatchingConfiguration["support"]["feedback"],
                      },
                    })
                  }
                >
                  <option value="CORRECTNESS">
                    Supportive correctness feedback
                  </option>
                  <option value="NEUTRAL">Neutral feedback</option>
                </select>
              </label>
            </details>
          </fieldset>
        </section>
      </div>
    </>
  );
}

function Workspace({ child }: { child: string }) {
  const [refresh, setRefresh] = useState(0);
  const [editing, setEditing] = useState<StudioVersion | "new">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const root = "/children/" + child + "/lessons";
  const result = usePatientData<StudioDetail>(root, refresh, true);
  const studio = result?.data;
  const changed = () => setRefresh((value) => value + 1);
  async function createVersion(base: StudioVersion) {
    setBusy(true);
    setError("");
    try {
      const { data } = await apiClient.post<ApiSuccess<StudioVersion>>(
        root + "/" + base.lessonId + "/versions",
        { versionId: base.id },
      );
      setEditing(data.data);
      changed();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  async function closeAssignment(id: string, status: string) {
    if (
      !window.confirm("Close this assignment and end any unfinished practice?")
    )
      return;
    setBusy(true);
    setError("");
    try {
      await apiClient.post(
        "/children/" + child + "/assignments/" + id + "/status",
        { status },
      );
      changed();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="lesson-studio">
      <Link to={"/specialist/patients/" + child}>Patient Hub</Link>
      <h1>Interactive Lesson Studio</h1>
      {(result?.error || error) && <p role="alert">{result?.error || error}</p>}
      {!studio && !result?.error && <p role="status">Loading lessons...</p>}
      {studio &&
        (editing ? (
          <Editor
            child={child}
            root={root}
            close={() => setEditing(undefined)}
            studio={studio}
            initial={editing === "new" ? undefined : editing}
            changed={changed}
          />
        ) : (
          <>
            <button type="button" onClick={() => setEditing("new")}>
              New Matching lesson
            </button>
            {!studio.lessons.length && <p>No lessons yet.</p>}
            {studio.lessons.map((lesson) => (
              <section key={lesson.id}>
                <h2>{lesson.title}</h2>
                <ul>
                  {lesson.versions.map((version) => (
                    <li className="studio-actions" key={version.id}>
                      <span>
                        Version {version.number} ·{" "}
                        {version.status.toLowerCase()}
                      </span>
                      <button type="button" onClick={() => setEditing(version)}>
                        {version.status === "DRAFT"
                          ? "Open draft"
                          : "View version"}
                      </button>
                      {version.status === "PUBLISHED" &&
                        !lesson.versions.some(
                          (item) => item.status === "DRAFT",
                        ) && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void createVersion(version)}
                          >
                            Create new version
                          </button>
                        )}
                      {studio.assignments
                        .filter(
                          (assignment) => assignment.versionId === version.id,
                        )
                        .map((assignment) => (
                          <div className="studio-actions" key={assignment.id}>
                            <span>
                              Assignment {assignment.id} ·{" "}
                              {assignment.status.toLowerCase()} ·{" "}
                              {assignment.progress
                                .toLowerCase()
                                .replace("_", " ")}
                            </span>
                            {assignment.status === "OPEN" && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void closeAssignment(
                                    assignment.id,
                                    "CANCELLED",
                                  )
                                }
                              >
                                Cancel assignment
                              </button>
                            )}
                            {assignment.status !== "ARCHIVED" && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void closeAssignment(
                                    assignment.id,
                                    "ARCHIVED",
                                  )
                                }
                              >
                                Archive assignment
                              </button>
                            )}
                          </div>
                        ))}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        ))}
    </div>
  );
}

export function LessonStudio() {
  const { childId = "" } = useParams();
  const { children, loading, select } = useChildSelection();
  const allowed = children.some(
    (child) => child.id === childId && child.status === "ACTIVE",
  );
  useEffect(() => {
    if (!loading && allowed) select(childId);
  }, [allowed, childId, loading, select]);
  if (!allowed)
    return (
      <p role="status">
        {loading
          ? "Loading child profile..."
          : "This child profile is unavailable."}
      </p>
    );
  return <Workspace key={childId} child={childId} />;
}
