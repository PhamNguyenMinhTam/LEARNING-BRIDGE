# Step 6.2 Manual Gap Summaries and Study Steps

An [individual coverage mapping](coverage-mappings.md) evaluates one resource against one requirement. A requirement-level summary records the instructor's judgment across recommended resources. Mapping changes preserve this judgment and never produce an aggregate coverage score.

## Requirement summaries

Use the existing `PATCH /api/bridges/:guideId/requirements/:requirementId`. Supported fields include:

```json
{
  "overallAssessment": "The overview and worked example together cover declaration.",
  "gapStatus": "unresolved",
  "unresolvedGap": "The guide still needs an example of dereferencing.",
  "supplementResourceId": "21"
}
```

`overallAssessment` is plain-text explanation. The existing schema's `gapStatus` values are `none` for no remaining gap, `unresolved` for a remaining gap, and `null` for unassessed. Pair-level values such as `partial` are separate. Updating gap fields validates the merged state. `none` requires clearing remaining-gap text and `unresolved` requires a nonblank remaining-gap explanation. Incomplete explanatory text is allowed while drafting. Setting `gapStatus` to null preserves existing text and any supplement unless the same PATCH explicitly clears those fields. Legacy inconsistent summaries can be repaired through PATCH and are identified by the plan.

`supplementResourceId` is one optional resource within the same guide that contributes to addressing a gap. It uses the existing composite foreign key, without a new association table or automatic coverage judgment. Use null to clear it. Text can be cleared with null where the schema permits. Summary strings accept up to 8,000 characters.

## Study-step endpoints

All paths require an active instructor who owns the guide. Reads work in every guide state. Writes require CSRF and an editable guide in `draft` or `changes_requested`. Authoring responses use `Cache-Control: no-store`. IDs are canonical positive unsigned BIGINT decimal strings.

| Method and path | Result |
| --- | --- |
| `GET /api/bridges/:guideId/study-steps` | 200 with `data.steps` in position order. |
| `POST /api/bridges/:guideId/study-steps` | 201 with an appended `data.step`. |
| `PATCH /api/bridges/:guideId/study-steps/:stepId` | 200 with the updated `data.step`. |
| `DELETE /api/bridges/:guideId/study-steps/:stepId` | 204 after removing the step. |
| `PUT /api/bridges/:guideId/study-steps/order` | 200 with reordered `data.steps`. |
| `GET /api/bridges/:guideId/study-plan` | 200 with guide identity and status, ordered requirements and steps, safe resource descriptors, and structural issues. |

Create accepts `{"resourceId":"21","purpose":"Practice dereferencing","readingInstruction":"Read section 2 and trace the example.","prerequisiteNote":"Know how to declare variables."}`. Only the last field is optional and nullable. PATCH accepts a nonempty subset and preserves omitted fields. Text is trimmed, nonblank when supplied as a string, and limited to 8,000 characters per field. The server assigns IDs and positions. Reorder accepts `{"stepIds":["33","31"]}` with each current ID exactly once. Temporary unused positions avoid uniqueness collisions in a single transaction. Deleting a step can leave gaps. The maximum is **100 steps per guide** under the parent lock.

Create or resource reassignment requires a same-guide resource with at least one `covered` or `partial` mapping. An existing resource with only `not_covered` mappings or no mappings returns 409 `STEP_RESOURCE_NOT_ELIGIBLE`. A missing or different-guide resource returns 404. Multiple steps can use the same resource. Edits to notes on an existing step remain available if later mapping changes make its resource ineligible. Mapping changes preserve steps and may leave an incomplete plan.

## Draft structural issues

The combined plan reads all components from a read-only repeatable-read snapshot. It returns issue objects with a code, a readable message, and relevant requirement, step, or resource IDs. Resource descriptors exclude URLs and file internals.

| Issue code | Meaning |
| --- | --- |
| `REQUIREMENT_NOT_ASSESSED` | Gap status is null. |
| `ASSESSMENT_EXPLANATION_MISSING` | Overall assessment text is missing. |
| `GAP_EXPLANATION_MISSING` | A legacy unresolved assessment lacks an explanation. |
| `GAP_STATUS_CONFLICT` | A legacy no-gap assessment includes remaining-gap text. |
| `NO_STUDY_STEPS` | The study path is empty. |
| `STEP_RESOURCE_NOT_MAPPED` | The step's resource has no mapping. |
| `STEP_RESOURCE_NOT_COVERING` | The step's resource is mapped only as not covered. |

A valid database reference establishes identity. Eligibility and summary issues describe draft completeness. The instructor remains responsible for academic correctness. The plan is limited to these components, and an empty issue list does not establish publication readiness. [Guide readiness](guide-readiness.md) reuses these checks and blocks study steps using resources without at least one covered or partial mapping.

Writes use the acting-account and parent-guide locks, scope associations to the guide, and touch its content timestamp in the same transaction. Deleting a step preserves all resources, mappings, and summaries. A resource referenced by a step or supplement still returns 409 when deleted. Requirements remain protected by mappings and self-check references.
