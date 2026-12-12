# Lesson configuration design

Store a closed JSON object keyed by engine and schema version. Configuration version is the lesson revision number and must equal the relational version number. For each contract, Ajv input schemas validate object shape, lists, string and integer ranges and reject unknown fields. The lesson service validates schema compatibility, local key uniqueness, expected-answer membership, mode selection, media scope/status and role access. Bounded examples below use synthetic decimal IDs. Option assets may be targets or distractors according to the pinned answer key. A Sort trial maps a stimulus to one labeled bin. A Listen trial uses verified audio and image choices.

## Matching

```json
{
  "metadata": {
    "engineKey": "MATCHING",
    "schemaVersion": 1,
    "configurationVersion": 1
  },
  "content": {
    "instruction": "Choose the matching answer.",
    "assets": {
      "pStimulus": "101",
      "eStimulus": "102",
      "pTarget": "103",
      "pDistractor": "104",
      "eTarget": "105",
      "eDistractor": "106"
    },
    "trials": [
      {
        "id": "p1",
        "stimulus": "pStimulus",
        "choiceCount": 2,
        "options": [
          {
            "id": "a",
            "asset": "pTarget"
          },
          {
            "id": "b",
            "asset": "pDistractor"
          }
        ],
        "answer": {
          "kind": "OPTION",
          "expected": "a"
        }
      },
      {
        "id": "e1",
        "stimulus": "eStimulus",
        "choiceCount": 2,
        "options": [
          {
            "id": "a",
            "asset": "eTarget"
          },
          {
            "id": "b",
            "asset": "eDistractor"
          }
        ],
        "answer": {
          "kind": "OPTION",
          "expected": "a"
        }
      }
    ],
    "modes": {
      "PRACTICE": {
        "trialIds": ["p1"],
        "order": "FIXED"
      },
      "EXPLORE": {
        "trialIds": ["e1"],
        "order": "SEEDED"
      },
      "separateStimuli": true
    }
  },
  "support": {
    "promptType": "VISUAL_CUE",
    "promptLevel": 1,
    "assistanceTrigger": "AFTER_INCORRECT",
    "maxAttempts": 2,
    "feedback": "CORRECTNESS"
  }
}
```

## Sorting

```json
{
  "metadata": {
    "engineKey": "SORTING",
    "schemaVersion": 1,
    "configurationVersion": 1
  },
  "content": {
    "instruction": "Choose the category for the pictured object.",
    "assets": {
      "pStimulus": "201",
      "eStimulus": "202"
    },
    "trials": [
      {
        "id": "p1",
        "stimulus": "pStimulus",
        "choiceCount": 2,
        "options": [
          {
            "id": "a",
            "label": "Circle"
          },
          {
            "id": "b",
            "label": "Square"
          }
        ],
        "answer": {
          "kind": "BIN",
          "expected": "a"
        }
      },
      {
        "id": "e1",
        "stimulus": "eStimulus",
        "choiceCount": 2,
        "options": [
          {
            "id": "a",
            "label": "Circle"
          },
          {
            "id": "b",
            "label": "Square"
          }
        ],
        "answer": {
          "kind": "BIN",
          "expected": "a"
        }
      }
    ],
    "modes": {
      "PRACTICE": {
        "trialIds": ["p1"],
        "order": "FIXED"
      },
      "EXPLORE": {
        "trialIds": ["e1"],
        "order": "SEEDED"
      },
      "separateStimuli": true
    }
  },
  "support": {
    "promptType": "VISUAL_CUE",
    "promptLevel": 1,
    "assistanceTrigger": "AFTER_INCORRECT",
    "maxAttempts": 2,
    "feedback": "CORRECTNESS"
  }
}
```

## Listening

```json
{
  "metadata": {
    "engineKey": "LISTENING",
    "schemaVersion": 1,
    "configurationVersion": 1
  },
  "content": {
    "instruction": "Listen to the sound, then choose its picture.",
    "assets": {
      "pStimulus": "301",
      "eStimulus": "302",
      "pTarget": "303",
      "pDistractor": "304",
      "eTarget": "305",
      "eDistractor": "306"
    },
    "trials": [
      {
        "id": "p1",
        "stimulus": "pStimulus",
        "choiceCount": 2,
        "options": [
          {
            "id": "a",
            "asset": "pTarget"
          },
          {
            "id": "b",
            "asset": "pDistractor"
          }
        ],
        "answer": {
          "kind": "OPTION",
          "expected": "a"
        }
      },
      {
        "id": "e1",
        "stimulus": "eStimulus",
        "choiceCount": 2,
        "options": [
          {
            "id": "a",
            "asset": "eTarget"
          },
          {
            "id": "b",
            "asset": "eDistractor"
          }
        ],
        "answer": {
          "kind": "OPTION",
          "expected": "a"
        }
      }
    ],
    "modes": {
      "PRACTICE": {
        "trialIds": ["p1"],
        "order": "FIXED"
      },
      "EXPLORE": {
        "trialIds": ["e1"],
        "order": "SEEDED"
      },
      "separateStimuli": true
    }
  },
  "support": {
    "promptType": "VISUAL_CUE",
    "promptLevel": 1,
    "assistanceTrigger": "AFTER_INCORRECT",
    "maxAttempts": 2,
    "feedback": "CORRECTNESS"
  }
}
```

## Validation and resolution

- Require two or more distinct valid choices for these v1 engines and bound counts and total encoded size below the relevant API limits. Require every trial ID to be unique within the version and every option ID within its trial. Mode trial IDs must resolve in the version. A mode may be absent when intentionally unavailable. When `separateStimuli` is true, compare trial IDs and concrete stimulus asset IDs between banks, including aliases resolving to the same asset.
- Extract every asset ID from defined asset slots through local keys and require the asset map to equal exactly the IDs used by the contract, with no dangling aliases. Under lock replace the draft's edge set with the extracted set. Publish only when all assets are READY, match the engine's MIME expectations and have SYSTEM scope or the lesson's child as owner. After publication, RETIRED assets remain playable through the authorized version. Engine support stays in application code. Instructions and labels are plain text. Reject executable strings or markup in fields where they would be interpreted.
- A sensory record stores a complete closed JSON settings payload with theme, background palette, contrast level, image scale, decoration level, audio volume, instruction audio toggle, motion level, mascot visibility, instruction presentation mode and reduced-motion preference. Defaults use a neutral theme, plain background, standard contrast and image size, low decoration, low volume, instruction audio off, reduced motion, mascot hidden and text/visual instructions. Validate palette and enum allowlists, volume from 0 to 100 and approved image scaling. Ensure a visual instruction channel is available when audio is disabled. Reduced motion overrides conflicting motion settings. A missing row resolves versioned defaults. Settings updates require revision matches and apply to subsequent sessions.
- Start from the exact assignment version, select only the authorized mode, resolve ordered trials and option ordering with the stored seed and freeze the final plan. Resolve and snapshot the full effective sensory settings plus profile revision or default marker. Freeze validated support settings including prompt trigger, type and level, retry limit and feedback. Preserve engine/schema via the assignment, and pin scoring behavior for that contract. Never use theme or motion in the scoring path.
- Child playback returns individual trial presentation and required media, with answer keys and future reserved mode content kept server-side. Backend scoring uses the pinned contract. Studio preview uses synthetic or rights-checked draft content transiently. Focus Mode uses a runtime presentation layout, Interactive Visual Storybook uses a frontend presentation of configured lesson instructions and stimuli, and MIMO uses frontend state with stored mascot visibility and motion settings.
