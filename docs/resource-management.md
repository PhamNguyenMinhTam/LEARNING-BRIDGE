# Resource Management

Use the existing [session and CSRF flow](authentication.md). These routes are for the authenticated instructor who owns the guide. Reads work in any guide state, including published guides. Writes require the current `X-CSRF-Token` and a guide in `draft` or `changes_requested`. Responses use `Cache-Control: no-store`.

| Method and path | Result |
| --- | --- |
| `GET /api/bridges/:guideId/resources` | 200 with `data.resources`, sorted by numeric ID, or an empty array. |
| `GET /api/bridges/:guideId/resources/:resourceId` | 200 with `data.resource` for a resource in that guide. |
| `POST /api/bridges/:guideId/resources` | 201 with the created external resource in `data.resource`. |
| `PATCH /api/bridges/:guideId/resources/:resourceId` | 200 with the updated resource metadata in `data.resource`. |
| `DELETE /api/bridges/:guideId/resources/:resourceId` | 204 with no body after deleting an unreferenced resource. |

IDs use canonical unsigned BIGINT decimal strings. A guide owned by another instructor and a mismatched resource ID both return 404. Incompatible roles or invalid CSRF return 403. An authenticated admin has no authoring permission through these routes.

## Metadata

```json
{
  "title": "Pointer basics reading",
  "externalUrl": "https://example.org/Pointer/Intro?edition=2#examples",
  "resourceRole": "supplementary",
  "attribution": "Example publisher",
  "rightsDeclaration": "Link to the publisher's original page",
  "languageNote": "English"
}
```

Create requires a title and URL. The server derives the guide from the route, sets `resourceType` to `external_url`, and defaults an omitted `resourceRole` to `main_alternative`. The other role is `supplementary`. The limit is **50 resources of all types per guide**, checked under the parent lock on creation.

PATCH accepts only a nonempty subset of the create fields and preserves the resource ID and omitted values. Optional fields `description`, `attribution`, `rightsDeclaration`, `languageNote`, and `editionNote` may be cleared with `null`. Title allows 240 characters, URLs 2,048, language 120, edition 160, and long text fields 8,000 characters each. Normal text is trimmed and treated as plain text.

Drafts can omit attribution and rights information. Publication validation will require those details separately. A rights declaration records what the author reports. Linking to material and redistributing its files have different requirements.

Reads return ID, guide ID, title, description, attribution, rights declaration, role, type, language note, edition note, and the external URL if applicable. PDF rows expose common metadata with `externalUrl` set to `null`. The metadata response contains no original filenames, storage keys, paths, or file bytes. For PDFs, PATCH accepts the common fields and rejects changing the URL, type, or file properties.

## External URL rules

The server parses an absolute HTTP or HTTPS URL and checks the hostname for obvious local destinations. It rejects user information, control characters, loopback and private addresses, other non-public ranges, and common local hostname suffixes. The saved string preserves path case, query, and fragment. Submit links intended for public access and exclude private or signed URLs. Complete submitted URLs should stay out of logs because query strings may contain secrets.

The check performs no DNS lookup, redirect handling, or server request. A hostname can resolve differently later, and an accepted URL can redirect elsewhere. Automatic fetching would require separate SSRF protections. [Node.js IP range checks](https://nodejs.org/download/release/v24.15.0/docs/api/net.html#class-netblocklist)

## References and lifecycle

Writes lock and recheck the actor and guide in one transaction and update the parent content timestamp on success. They preserve guide status. Updating a link keeps its references. The instructor must review any dependent coverage mappings or study steps before resubmitting.

Deleting a resource referenced by a coverage mapping, study step, requirement supplement, feedback record, or pilot event returns 409 `RESOURCE_IN_USE`. [Remove mappings explicitly](coverage-mappings.md) and [delete or reassign steps and supplement links](study-plans.md) before attempting resource deletion. Deleting an eligible PDF commits first, then cleans up the binary.

`POST /api/bridges/:guideId/resources/pdf` uploads a PDF as a new resource. `GET` and `HEAD /api/resources/:resourceId/file` serve an authorized attachment. See the [PDF storage contract](file-storage.md) for multipart fields, limits, deletion, and offline cleanup.

## Public guide detail

The [public detail API](public-guide-detail.md) returns validated external link targets and controlled PDF URLs with safe display metadata. The PDF endpoint rechecks guide visibility on every request.

Resources referenced by [learner feedback](feedback.md) remain protected from deletion with RESOURCE_IN_USE after resolution.
