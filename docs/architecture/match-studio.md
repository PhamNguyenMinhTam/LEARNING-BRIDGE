# Match Studio

Match Studio runs fixed-order Matching practice. The `@mindora/shared` package defines schema revision 2, example configurations, ID-based scoring, support rules and session transitions. Express compiles the schema with Ajv and checks goal, published revision and option references. React uses the same trial presentation, scoring rules in local preview, and lifecycle controls through a small execution interface. Assigned practice delegates scoring and persistence to the API.

| Configuration field       | Purpose                                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `metadata`                | `engineKey: "MATCHING"`, `schemaVersion: 2` and the exact `configurationVersion`                             |
| `title`, `learningGoalId` | Lesson title and same-child goal reference                                                                   |
| `trials[]`                | One to 30 trials with stable IDs, text instructions, a sample, two to six options, and a `correctOptionId`   |
| `support`                 | Text replay, configurable visual hint eligibility, one to five attempts, and correctness or neutral feedback |

Option IDs are unique within each trial. The correct option must belong to that trial. Stimuli support images with alt text, plain text, shapes, and color swatches with accessible names. Bundled tokens resolve to packaged illustrations and recordings. Step 09 extends revision 2 with `media-<id>` references in its image and instruction-audio fields. Existing revision 1 data predates the engine and remains readable as historical records.

The runtime waits for Start, presents one trial, accepts an answer or eligible hint, and then displays feedback. A wrong answer can be retried until the attempt limit. A correct answer or the last allowed attempt finalizes the trial. The learner chooses Next trial or Finish activity after feedback. Pause suspends answers and hides the trial. End preserves results and closes the run. Instruction replay refocuses the text. A requested visual cue identifies the configured option and counts as system assistance. Text replay and retry alone do not count. Optional bundled instruction recordings play only when Replay is selected. Assigned practice applies the saved instruction-audio toggle and volume along with image scale and contrast. The interface uses static visuals. The UI exposes a small event callback for start, instruction presentation, hints, answer evaluation, pause, resume and completion.

Specialist Preview runs the same interface with local state and records no learning data. Assigned practice is available in [restricted Child Mode](child-learning-experience.md). Development and test also retain the guardian practice screen.

The server freezes ordered trials, sensory preferences and support in `learning_sessions`. The session links through the immutable assignment to the exact lesson version. The server authorizes one trial action at a time and maintains one aggregate per position in `trial_results`. While a position is active, its aggregate may be `INCOMPLETE`. A bounded list of command fingerprints in `presentation` makes retries idempotent without storing full interaction transcripts. Early termination preserves completed aggregates and the current partial aggregate, if any. Positions never reached have no result row. External assistance remains `UNKNOWN`. Child Mode uses the same server-evaluated commands under a rotated, child-scoped session.

See the [API reference](../api/child-profiles-api.md#match-studio) and [test report](../testing/match-studio-test-report.md).

Lesson Studio saves the same Matching configuration used by Preview and Practice. The server derives database-backed references from known fields and updates `lesson_version_media` under the child lock. Publication freezes the configuration, references and title, description and goal snapshot. Archive marks media retired for new authoring while retaining bytes for already pinned sessions. Practice requests authenticate the parent, verify the live child relationship and match the requested media to the session's published version. [Step 09 API](../api/lesson-studio-api.md).
