import {
  matchingColors,
  matchingShapes,
  type MatchingTrial,
  type Stimulus,
  type StudioAsset,
  type MediaType,
} from "@mindora/shared";

export type PickAsset = (
  type: MediaType,
  apply: (asset: StudioAsset) => void,
) => void;
const placeholder: Stimulus = { type: "TEXT", text: "" };
export function newTrial(): MatchingTrial {
  return {
    id: crypto.randomUUID(),
    instruction: "",
    sample: placeholder,
    options: Array.from({ length: 2 }, () => ({
      id: crypto.randomUUID(),
      stimulus: placeholder,
    })),
    correctOptionId: "",
  };
}

function StimulusField({
  value,
  change,
  pick,
}: {
  value: Stimulus;
  change: (value: Stimulus) => void;
  pick: PickAsset;
}) {
  function chooseImage() {
    pick("IMAGE", (asset) =>
      change({
        type: "IMAGE",
        asset: asset.id as Extract<Stimulus, { type: "IMAGE" }>["asset"],
        label: asset.title.slice(0, 80),
      }),
    );
  }
  return (
    <>
      <label>
        Stimulus type{" "}
        <select
          value={value.type}
          onChange={(event) => {
            switch (event.target.value) {
              case "IMAGE":
                chooseImage();
                break;
              case "TEXT":
                change(placeholder);
                break;
              case "SHAPE":
                change({ type: "SHAPE", shape: "circle" });
                break;
              case "COLOR":
                change({ type: "COLOR", color: "red" });
                break;
            }
          }}
        >
          <option value="TEXT">Text</option>
          <option value="SHAPE">Shape</option>
          <option value="COLOR">Color</option>
          <option value="IMAGE">Image</option>
        </select>
      </label>
      {value.type === "TEXT" && (
        <label>
          Text{" "}
          <input
            maxLength={120}
            value={value.text}
            onChange={(event) => change({ ...value, text: event.target.value })}
          />
        </label>
      )}
      {value.type === "SHAPE" && (
        <label>
          Shape{" "}
          <select
            value={value.shape}
            onChange={(event) =>
              change({
                ...value,
                shape: event.target.value as typeof value.shape,
              })
            }
          >
            {matchingShapes.map((shape) => (
              <option key={shape}>{shape}</option>
            ))}
          </select>
        </label>
      )}
      {value.type === "COLOR" && (
        <label>
          Color{" "}
          <select
            value={value.color}
            onChange={(event) =>
              change({
                ...value,
                color: event.target.value as typeof value.color,
              })
            }
          >
            {matchingColors.map((color) => (
              <option key={color}>{color}</option>
            ))}
          </select>
        </label>
      )}
      {value.type === "IMAGE" && (
        <>
          <label>
            Image description{" "}
            <input
              maxLength={80}
              value={value.label}
              onChange={(event) =>
                change({ ...value, label: event.target.value })
              }
            />
          </label>
          <button type="button" onClick={chooseImage}>
            Change image
          </button>
        </>
      )}
    </>
  );
}

export function TrialEditor({
  trial,
  change,
  pick,
  assets,
}: {
  trial: MatchingTrial;
  change: (trial: MatchingTrial) => void;
  pick: PickAsset;
  assets: StudioAsset[];
}) {
  return (
    <>
      <label>
        Instructions{" "}
        <textarea
          maxLength={240}
          value={trial.instruction}
          onChange={(event) =>
            change({ ...trial, instruction: event.target.value })
          }
        />
      </label>
      <div className="studio-actions">
        <button
          type="button"
          onClick={() =>
            pick("AUDIO", (asset) =>
              change({
                ...trial,
                instructionAudio: asset.id as MatchingTrial["instructionAudio"],
              }),
            )
          }
        >
          {trial.instructionAudio
            ? "Change instruction audio"
            : "Choose instruction audio"}
        </button>
        {trial.instructionAudio && (
          <>
            <span>
              {assets.find((asset) => asset.id === trial.instructionAudio)
                ?.title ?? "Unavailable audio"}
            </span>
            <button
              type="button"
              onClick={() => change({ ...trial, instructionAudio: undefined })}
            >
              Remove audio
            </button>
          </>
        )}
      </div>
      <fieldset>
        <legend>Sample</legend>
        <StimulusField
          value={trial.sample}
          change={(sample) => change({ ...trial, sample })}
          pick={pick}
        />
      </fieldset>
      <fieldset>
        <legend>Answer choices</legend>
        {trial.options.map((option, index) => (
          <fieldset key={option.id}>
            <legend>Choice {index + 1}</legend>
            <StimulusField
              value={option.stimulus}
              change={(stimulus) =>
                change({
                  ...trial,
                  options: trial.options.map((item) =>
                    item.id === option.id ? { ...item, stimulus } : item,
                  ),
                })
              }
              pick={pick}
            />
            <label>
              <input
                type="radio"
                name={"correct-" + trial.id}
                checked={trial.correctOptionId === option.id}
                onChange={() =>
                  change({ ...trial, correctOptionId: option.id })
                }
              />{" "}
              Correct answer
            </label>
            <button
              type="button"
              onClick={() =>
                change({
                  ...trial,
                  options: trial.options.filter(
                    (item) => item.id !== option.id,
                  ),
                  correctOptionId:
                    trial.correctOptionId === option.id
                      ? ""
                      : trial.correctOptionId,
                })
              }
            >
              Remove choice {index + 1}
            </button>
          </fieldset>
        ))}
        <button
          type="button"
          disabled={trial.options.length >= 6}
          onClick={() =>
            change({
              ...trial,
              options: [
                ...trial.options,
                { id: crypto.randomUUID(), stimulus: placeholder },
              ],
            })
          }
        >
          Add choice
        </button>
      </fieldset>
    </>
  );
}
