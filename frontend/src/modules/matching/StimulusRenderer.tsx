import { isPersonalAsset } from "@mindora/shared";
import { MediaPreview } from "../media/MediaPreview";
import type { Stimulus } from "@mindora/shared";

export function StimulusRenderer({
  stimulus,
  mediaScope,
}: {
  stimulus: Stimulus;
  mediaScope?: string;
}) {
  switch (stimulus.type) {
    case "IMAGE":
      if (isPersonalAsset(stimulus.asset))
        return (
          <MediaPreview
            id={stimulus.asset}
            type="IMAGE"
            title={stimulus.label}
            scope={mediaScope}
          />
        );
      return (
        <img
          className="match-stimulus"
          src={import.meta.env.BASE_URL + "matching/" + stimulus.asset + ".svg"}
          alt={stimulus.label}
        />
      );
    case "TEXT":
      return <span>{stimulus.text}</span>;
    case "SHAPE":
      return (
        <span
          role="img"
          aria-label={stimulus.shape}
          className={"match-stimulus match-shape match-" + stimulus.shape}
        />
      );
    case "COLOR":
      return (
        <span
          role="img"
          aria-label={stimulus.color}
          className={"match-stimulus match-color match-" + stimulus.color}
        />
      );
  }
}
