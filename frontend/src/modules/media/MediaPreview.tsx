import { useEffect, useState, type Ref } from "react";
import { isPersonalAsset, type MediaType } from "@mindora/shared";
import { apiClient } from "../../services/api-client";

let playing: HTMLAudioElement | undefined;

export function MediaPreview({
  id,
  type,
  title,
  scope,
  audioRef,
  replayOnly,
}: {
  id: string;
  type: MediaType;
  title: string;
  scope?: string;
  audioRef?: Ref<HTMLAudioElement>;
  replayOnly?: boolean;
}) {
  const remote = isPersonalAsset(id);
  const path = scope
    ? scope + "/media/" + id.slice(6)
    : "/media-assets/" + id.slice(6) + "/content";
  const [object, setObject] = useState<{ path: string; url?: string }>();
  useEffect(() => {
    if (!remote) return;
    const controller = new AbortController();
    let url: string | undefined;
    void apiClient
      .get<Blob>(path, { responseType: "blob", signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          url = URL.createObjectURL(data);
          setObject({ path, url });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setObject({ path });
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [path, remote]);
  const url = remote
    ? object?.path === path
      ? object.url
      : undefined
    : import.meta.env.BASE_URL +
      "matching/" +
      id +
      (type === "IMAGE" ? ".svg" : ".wav");
  if (!url)
    return (
      <small role="status">
        {object?.path === path ? "Media unavailable" : "Loading media"}
      </small>
    );
  return type === "IMAGE" ? (
    <img className="match-stimulus" src={url} alt={title} />
  ) : (
    <audio
      ref={audioRef}
      src={url}
      controls={!replayOnly}
      aria-label={title}
      preload={replayOnly ? "auto" : "metadata"}
      onPlay={(event) => {
        const current = event.currentTarget;
        if (playing !== current) playing?.pause();
        playing = current;
      }}
      onPause={(event) => {
        if (playing === event.currentTarget) playing = undefined;
      }}
    />
  );
}
