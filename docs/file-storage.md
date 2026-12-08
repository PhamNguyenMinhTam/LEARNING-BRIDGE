# Step 5.3 PDF Storage and Access

## Upload contract and limits

Send `POST /api/bridges/:guideId/resources/pdf` as `multipart/form-data` using the existing session and `X-CSRF-Token` header. Include exactly one PDF part named `file`, and one each of `title`, `attribution`, and `rightsDeclaration`. Optional parts are `description`, `resourceRole`, `languageNote`, and `editionNote`. The role defaults to `main_alternative`. A successful upload returns 201 and the same safe resource metadata shape as an external link.

The active instructor owner must be editing a `draft` or `changes_requested` guide. Authentication, role, CSRF, and an initial guide check run before the multipart parser. The transaction rechecks the account, owner, state, and 50-resource cap. The server allows two simultaneous uploads per process. It bounds multipart parsing to 30 seconds, seven metadata fields, 32,000 bytes per field, and a total request size of the file limit plus 256 KiB. The streaming parser also bounds part headers. Excess capacity returns 429, excess size 413, and an expired parse deadline 408. [Busboy parser limits](https://github.com/mscdex/busboy)

`PDF_UPLOAD_MAX_MIB` defaults to 10 and accepts integers from 1 through 25. The upload must have a case-insensitive `.pdf` extension, declare `application/pdf`, and begin with the bytes `%PDF-`. Files are staged on disk and only the signature bytes are read into memory. These checks identify plausible PDFs. They do not establish full validity or safety, and the server performs no malware scanning. Upload only instructor-authored or otherwise authorized material. A rights declaration is not ownership proof. The product references official textbooks by link.

## File delivery

`GET /api/resources/:resourceId/file` and `HEAD` use the same authorization. Published PDFs are publicly accessible. For all other states the current active owner or active admin must be authenticated. Missing or inaccessible files return 404. External resources return 409 to authorized callers. The endpoint never redirects. Add `?download=1` or omit the query. Both cases use attachment delivery.

Responses use `application/pdf`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, and a sanitized Unicode download filename. The server opens a specific generated key, checks the file type and size, and streams without conditional cache responses. Visibility is checked at request time. A subsequent hide cannot recall transmitted bytes or revoke downloaded copies.

## Storage and consistency

- `storage/tmp/` holds staged files. `storage/uploads/` holds final files. Both are outside the public web root and must stay on the same filesystem with hard-link support. Grant write access only to the app and operator.
- Generated names use 48 lowercase hex characters and `.pdf`; staged names add `.part`. Keys are validated before path resolution. Direct symlinks and unexpected file types are refused. On supported platforms the file is opened without following symlinks, and the open file is checked against the inspected entry. Client filenames never supply filesystem paths.
- A validated staged file is hard-linked exclusively into its final name inside the edit transaction. The transaction inserts metadata, touches the guide's content timestamp, and commits. The staged name is removed afterward. A pre-commit failure removes a promoted file when possible. If a commit may have succeeded but its result is uncertain, the final file is retained for reconciliation. Once commit succeeds, a failed HTTP response leaves the file in place.
- Deleting a PDF first commits database deletion. Any retained reference blocks it with 409. Physical removal follows confirmed commit. If removal fails, an operator warning is logged and the file is left for cleanup. A crash can leave staged files, final files with no row, or both names for a referenced file. Database and filesystem changes do not share an atomic transaction.

Deploy with persistent storage and coordinate backups and restores of the database and final files. Ephemeral local storage is unsuitable. This layout uses one active server process per storage root, enforced by an exclusive maintenance lock. Metadata edits preserve the original binary, filename, key, MIME type, and size. To change a PDF's bytes, create a separate resource.

## Offline cleanup

Run `npm run storage:cleanup` to review candidates. It identifies temporary files and unreferenced final files older than **24 hours**, reports generated names and counts, and makes no deletions.

1. Stop every server or legacy process using the storage root and ensure it is offline. Apply cleanup only against the corresponding database and storage together.
2. Review the dry run. Keep files in any window where backups, a recent restore, or uncertain database references require investigation.
3. Run `npm run storage:cleanup -- --apply`. It takes the same exclusive lock as the server, refuses if the lock exists, and rechecks each final key against MySQL immediately before removal.

Cleanup scans only the two known roots and skips directories, symlinks, Git markers, unexpected names, and recent files. Database lookup failure aborts cleanup instead of treating uncertainty as an orphan. Following a crash, a stale `storage/.maintenance.lock` can remain. An operator may remove that lock only after independently confirming all servers and cleanup processes are stopped. Do not store real files under `public/`.
