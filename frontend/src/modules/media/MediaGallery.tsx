import { useChildSelection } from "../children/ChildSelection";
import { useEffect, useState, type FormEvent } from "react";
import type { MediaType, StudioAsset } from "@mindora/shared";
import { useParams } from "react-router";
import { apiClient, errorMessage } from "../../services/api-client";
import { usePatientData } from "../specialist/use-patient-data";
import { MediaPreview } from "./MediaPreview";
import "../lessons/lesson-studio.css";

export function useStudioAssets(child: string, revision = 0) {
  const system = usePatientData<StudioAsset[]>("/media-assets/system");
  const personal = usePatientData<StudioAsset[]>(
    child ? "/children/" + child + "/media-assets" : "",
    revision,
  );
  return {
    assets: [...(system?.data ?? []), ...(personal?.data ?? [])],
    loading: !system || !personal,
    error: personal?.error || system?.error,
  };
}

export function AssetBrowser({
  assets,
  type,
  onSelect,
  onManage,
}: {
  assets: StudioAsset[];
  type?: MediaType;
  onSelect?: (asset: StudioAsset) => void;
  onManage?: (asset: StudioAsset) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [preview, setPreview] = useState("");
  const filtered = assets.filter(
    (asset) =>
      (!(type || filter) || asset.type === (type || filter)) &&
      [asset.title, ...asset.tags].some((value) =>
        value.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  return (
    <>
      <label>
        Search media{" "}
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {!type && (
        <label>
          Media type{" "}
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="">All</option>
            <option value="IMAGE">Image</option>
            <option value="AUDIO">Audio</option>
          </select>
        </label>
      )}
      {!filtered.length && <p>No matching assets.</p>}
      <ul className="studio-gallery">
        {filtered.map((asset) => (
          <li key={asset.id}>
            {asset.type === "IMAGE" && preview !== asset.id && (
              <MediaPreview
                id={asset.id}
                type={asset.type}
                title={asset.title}
              />
            )}
            {asset.type === "AUDIO" && <span aria-hidden="true">&#9835;</span>}
            <strong>{asset.title}</strong>
            <small>
              {asset.scope === "SYSTEM" ? "System" : "Personal"} ·{" "}
              {asset.type.toLowerCase()}
            </small>
            {!!asset.tags.length && <small>{asset.tags.join(", ")}</small>}
            <button
              type="button"
              onClick={() => setPreview(preview === asset.id ? "" : asset.id)}
            >
              {preview === asset.id ? "Close preview" : "Preview"}
            </button>
            {preview === asset.id && (
              <MediaPreview
                id={asset.id}
                type={asset.type}
                title={asset.title}
              />
            )}
            {onSelect && (
              <button type="button" onClick={() => onSelect(asset)}>
                Select {asset.title}
              </button>
            )}
            {onManage && asset.scope === "CHILD" && (
              <button type="button" onClick={() => onManage(asset)}>
                Manage {asset.title}
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function Gallery({ child }: { child: string }) {
  const [revision, setRevision] = useState(0);
  const library = useStudioAssets(child, revision);
  const [editing, setEditing] = useState<StudioAsset>();
  const [type, setType] = useState<MediaType>("IMAGE");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const metadata = {
      title: fields.get("title"),
      tags: String(fields.get("tags"))
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    };
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (editing)
        await apiClient.patch("/media-assets/" + editing.id.slice(6), metadata);
      else {
        const file = fields.get("file");
        if (!(file instanceof File) || !file.size)
          throw new Error("Choose a file.");
        await apiClient.post("/children/" + child + "/media-assets", file, {
          params: { type },
          timeout: 60000,
          headers: {
            "Content-Type": "application/octet-stream",
            "X-Media-Metadata": encodeURIComponent(JSON.stringify(metadata)),
          },
        });
      }
      setNotice(editing ? "Media updated." : "Upload complete.");
      setEditing(undefined);
      setRevision((value) => value + 1);
      form.reset();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  async function archive() {
    if (
      !editing ||
      !window.confirm(
        "Archive this asset? Existing assigned lessons keep their media.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await apiClient.post("/media-assets/" + editing.id.slice(6) + "/archive");
      setEditing(undefined);
      setNotice("Media archived.");
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="lesson-studio">
      <h1>Personal Media Studio</h1>
      {(error || library.error) && <p role="alert">{error || library.error}</p>}
      {library.loading && <p role="status">Loading media library...</p>}
      <p role="status">{busy ? "Saving media..." : notice}</p>
      {!library.error && (
        <form
          key={editing?.id ?? "upload"}
          onSubmit={(event) => void submit(event)}
        >
          <h2>{editing ? "Edit media" : "Upload media"}</h2>
          <fieldset disabled={busy}>
            {!editing && (
              <>
                <label>
                  Upload type{" "}
                  <select
                    value={type}
                    onChange={(event) =>
                      setType(event.target.value as MediaType)
                    }
                  >
                    <option value="IMAGE">Image</option>
                    <option value="AUDIO">Audio</option>
                  </select>
                </label>
                <label>
                  File{" "}
                  <input
                    type="file"
                    name="file"
                    required
                    accept={
                      type === "IMAGE"
                        ? "image/jpeg,image/png,image/webp"
                        : ".wav,audio/wav"
                    }
                  />
                </label>
              </>
            )}
            <label>
              Asset name{" "}
              <input
                required
                maxLength={160}
                name="title"
                defaultValue={editing?.title}
              />
            </label>
            <label>
              Tags, separated by commas{" "}
              <input
                name="tags"
                maxLength={410}
                defaultValue={editing?.tags.join(", ")}
              />
            </label>
            <button type="submit">
              {editing ? "Save metadata" : "Upload"}
            </button>
            {editing && (
              <>
                <button type="button" onClick={() => void archive()}>
                  Archive
                </button>
                <button type="button" onClick={() => setEditing(undefined)}>
                  Cancel
                </button>
              </>
            )}
          </fieldset>
        </form>
      )}
      <AssetBrowser assets={library.assets} onManage={setEditing} />
    </div>
  );
}

export function MediaGallery() {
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
  return <Gallery key={childId} child={childId} />;
}
