import { useEffect, useId, useMemo, useState } from "react";
import { Link, useBlocker, useParams } from "react-router";
import {
  defaultSensory,
  matchingDemos,
  sensoryThemes,
  type SensoryProfile,
  type SensorySettings,
} from "@mindora/shared";
import { apiClient, errorMessage } from "../../services/api-client";
import { useChildSelection } from "../children/ChildSelection";
import { MatchStudio } from "../matching/MatchStudio";
import { previewRun } from "../matching/matching-runtime";
import "../sensory/sensory.css";

const demo = matchingDemos()[0]!;

function Settings({ childId }: { childId: string }) {
  const fieldId = useId();
  const path = `/children/${childId}/sensory-profile`;
  const [saved, setSaved] = useState<SensoryProfile>();
  const [draft, setDraft] = useState<SensorySettings>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const dirty = Boolean(
    draft && saved && JSON.stringify(draft) !== JSON.stringify(saved.settings),
  );
  const blocker = useBlocker(dirty || busy);
  const run = useMemo(() => previewRun(demo), []);

  useEffect(() => {
    const controller = new AbortController();
    void apiClient
      .get<{ data: SensoryProfile }>(path, { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setSaved(data.data);
        setDraft(data.data.settings);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      });
    return () => controller.abort();
  }, [path, reload]);

  useEffect(() => {
    if (!dirty && !busy) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);

  function change(update: Partial<SensorySettings>) {
    setDraft((value) => value && { ...value, ...update });
    setNotice("");
  }

  async function save() {
    if (!saved || !draft || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data } = await apiClient.patch<{ data: SensoryProfile }>(path, {
        revision: saved.revision,
        settings: draft,
      });
      setSaved(data.data);
      setDraft(data.data.settings);
      setNotice("Sensory settings saved.");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {blocker.state === "blocked" && (
        <div className="sensory-notice" role="alert">
          {busy ? "Saving settings…" : "Leave without saving your changes?"}
          <button type="button" onClick={() => blocker.reset()}>
            Stay
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => blocker.proceed()}
          >
            Discard and leave
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!draft &&
        (error ? (
          <button
            type="button"
            onClick={() => {
              setError("");
              setReload(reload + 1);
            }}
          >
            Try again
          </button>
        ) : (
          <p role="status">Loading sensory settings…</p>
        ))}
      {draft && (
        <div className="sensory-grid">
          <fieldset disabled={busy} className="sensory-settings">
            <legend>Sensory settings</legend>
            <fieldset className="sensory-themes">
              <legend>Theme</legend>
              {sensoryThemes.map((theme) => (
                <label key={theme} className="sensory-theme" data-theme={theme}>
                  <input
                    name="theme"
                    type="radio"
                    checked={
                      (draft.theme === "neutral" ? "cloud" : draft.theme) ===
                      theme
                    }
                    onChange={() => change({ theme })}
                  />
                  {theme}
                </label>
              ))}
            </fieldset>
            <label>
              <span id={fieldId + "-image-size"}>Image size</span>
              <select
                aria-labelledby={fieldId + "-image-size"}
                value={draft.imageScale > 1 ? "large" : "normal"}
                onChange={(event) =>
                  change({
                    imageScale: event.target.value === "large" ? 1.5 : 1,
                  })
                }
              >
                <option value="normal">Normal</option>
                <option value="large">Large</option>
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={draft.instructionAudio}
                onChange={(event) =>
                  change({ instructionAudio: event.target.checked })
                }
              />{" "}
              Enable audio
            </label>
            <label>
              Volume {draft.audioVolume}%
              <input
                type="range"
                min="0"
                max="100"
                disabled={!draft.instructionAudio}
                value={draft.audioVolume}
                onChange={(event) =>
                  change({ audioVolume: Number(event.target.value) })
                }
              />
            </label>
            <label>
              <span id={fieldId + "-motion"}>Motion</span>
              <select
                aria-labelledby={fieldId + "-motion"}
                value={
                  draft.motionLevel === "normal" && draft.reducedMotion
                    ? "reduced"
                    : draft.motionLevel
                }
                onChange={(event) => {
                  const motionLevel = event.target
                    .value as SensorySettings["motionLevel"];
                  change({
                    motionLevel,
                    reducedMotion: motionLevel !== "normal",
                  });
                }}
              >
                <option value="normal">Normal</option>
                <option value="reduced">Reduced</option>
                <option value="disabled">Disabled</option>
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={draft.decorationLevel !== "off"}
                onChange={(event) =>
                  change({
                    decorationLevel: event.target.checked ? "normal" : "off",
                  })
                }
              />{" "}
              Show background decoration
            </label>
            <label>
              <input
                type="checkbox"
                checked={draft.mascotVisible}
                onChange={(event) =>
                  change({ mascotVisible: event.target.checked })
                }
              />{" "}
              Show MIMO
            </label>
            <div className="match-controls">
              <button type="button" onClick={() => change(defaultSensory)}>
                Restore defaults
              </button>
              <button
                type="button"
                disabled={!dirty}
                onClick={() => void save()}
              >
                Save settings
              </button>
            </div>
          </fieldset>
          <div className="match-page">
            <h2>Live learning preview</h2>
            <MatchStudio
              title={demo.title}
              run={run}
              preview
              appearance={draft}
              startOnMount
            />
          </div>
        </div>
      )}
    </>
  );
}

export function SensoryStudio({ parent = false }: { parent?: boolean }) {
  const { childId } = useParams();
  const { children, select, loading, error } = useChildSelection();
  const child = children.find(
    (entry) => entry.id === childId && entry.status === "ACTIVE",
  );
  const base = parent ? "/parent/children" : "/specialist/patients";
  useEffect(() => {
    if (child) select(child.id);
  }, [child, select]);
  return (
    <section className="sensory-studio">
      <h1>Sensory Studio</h1>
      <nav className="sensory-children" aria-label="Choose a child">
        {children
          .filter((entry) => entry.status === "ACTIVE")
          .map((entry) => (
            <Link
              key={entry.id}
              to={`${base}/${entry.id}/sensory`}
              aria-current={entry.id === childId ? "page" : undefined}
            >
              {entry.displayName}
            </Link>
          ))}
      </nav>
      {error && <p role="alert">{error}</p>}
      {loading && !child && <p role="status">Loading children…</p>}
      {child ? (
        <Settings key={child.id} childId={child.id} />
      ) : (
        !loading && !error && <p>Select an active child profile.</p>
      )}
    </section>
  );
}
