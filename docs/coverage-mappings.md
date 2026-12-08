# Step 6.1 Coverage Mappings

A coverage mapping records an instructor's assessment of one learning requirement against one resource from the same guide. Both external links and uploaded PDFs can be mapped.

| Level | Meaning |
| --- | --- |
| `covered` | The instructor judges the resource sufficient for the requirement within the guide's scope. |
| `partial` | The resource addresses part of the requirement and the explanation identifies what is missing. |
| `not_covered` | The instructor explicitly assessed that the resource does not address the requirement. |

A missing pair is **unmapped**. Clients should leave it unassessed. The API stores individual judgments and derives no overall result, equivalence percentage, or academic verification. It does not open PDF files or fetch links to assess content.

## Endpoints

These routes require an active instructor who owns the guide. Owner reads work in all recognized states. Writes require `draft` or `changes_requested` and the existing `X-CSRF-Token`. All responses use `Cache-Control: no-store`.

| Method and path | Result |
| --- | --- |
| `GET /api/bridges/:guideId/coverage-mappings` | 200 with `data.mappings`. |
| `PUT /api/bridges/:guideId/coverage-mappings/:requirementId/:resourceId` | 201 to create or 200 to replace, with `data.mapping`. |
| `DELETE /api/bridges/:guideId/coverage-mappings/:requirementId/:resourceId` | 204, including an already absent mapping when both children belong to the guide. |
| `GET /api/bridges/:guideId/coverage-matrix` | 200 with the guide, requirements, resources, and mappings. |

Route IDs are canonical positive unsigned BIGINT decimal strings. Missing guides, other-owner guides, and missing or mismatched children return 404. An incompatible role or invalid CSRF returns 403. A valid actor writing to a noneditable guide receives 409.

Example PUT request:

```json
{
  "coverageLevel": "partial",
  "readingLocation": "Section 2, pages 4–6",
  "explanation": "Explains pointer declaration but leaves dereferencing uncovered."
}
```

PUT replaces all editable mapping fields. The explanation is required and allows up to 8,000 characters. Reading location is required for `covered` and `partial`. It accepts up to 400 characters of plain text, such as a heading, page range, or video timestamp. For `not_covered` an omitted or null reading location is stored as null, clearing any previous value. Text is trimmed, nonblank when supplied, and supports Unicode. Extra fields are rejected. The association comes from the route.

## Matrix representation

```json
{
  "success": true,
  "data": {
    "guide": {"id":"12","status":"draft"},
    "requirements": [{"id":"21","position":1,"description":"Explain pointer dereferencing."}],
    "resources": [
      {"id":"30","title":"Overview","resourceRole":"main_alternative","resourceType":"external_url"},
      {"id":"31","title":"Worksheet","resourceRole":"supplementary","resourceType":"uploaded_pdf"}
    ],
    "mappings": [
      {"requirementId":"21","resourceId":"30","coverageLevel":"not_covered","readingLocation":null,"explanation":"The overview stops at declarations."}
    ]
  }
}
```

In this example, pair `21/31` is unassessed. The matrix contains only explicit mapping rows and no resource URL, file internals, or aggregate score. Requirements sort by position, resources by numeric ID, and mappings by requirement position then numeric resource ID. The list and matrix reads authorize and query from a read-only repeatable-read snapshot. [MySQL consistent snapshots](https://dev.mysql.com/doc/refman/8.0/en/commit.html)

## Writes and dependent content

Writes lock and recheck the instructor and parent guide, then verify both children within the transaction. The composite primary key and foreign keys enforce uniqueness and same-guide association. A changed PUT or successful deletion touches the guide's content timestamp. An identical PUT and a DELETE of an already absent pair preserve the timestamp. These writes preserve guide status and requirement-level summaries.

Mappings block deletion of their requirements and resources. Remove a mapping explicitly before deleting either child, and resolve any other references separately. Resource or requirement edits preserve existing mappings. The instructor must review their academic accuracy after those edits. Mapping edits preserve [manual summaries and study steps](study-plans.md). The study plan reports steps that lose their last eligible mapping.
