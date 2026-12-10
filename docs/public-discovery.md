# Public discovery

These read-only endpoints are available without an account or CSRF token. They ignore sign-in cookies and apply the same visibility rules for every caller. Responses use `Cache-Control: no-store`. Successful discovery responses have no ETag or conditional 304.

| Route | Response data |
| --- | --- |
| GET `/api/public/subjects` | `subjects` with `id`, `title`, and `publishedGuideCount`. Only subjects with published guides appear, ordered by title then ID. |
| GET `/api/public/subjects/:subjectId/lessons` | `lessons` with `id`, `title`, and `publishedGuideCount`. Only lessons in this subject with published guides appear, ordered by title then ID. Unknown and nonpublic subjects return the same 404. |
| GET `/api/public/bridges` | `guides` with `id`, `title`, `subject`, `lesson`, `audience`, `scope`, `primaryMaterial` (title and edition), `instructor.displayName`, and content `updatedAt`. A legacy unclassified guide has null subject and lesson. |

Results use the usual `{ success: true, data: ... }` envelope. Each endpoint returns `data.pagination` with `page`, `pageSize`, `total`, and `totalPages`. Page defaults to 1 and is bounded at 1,000,000. Page size defaults to 20 and is bounded at 100. A valid page beyond the end returns an empty array. An empty result has zero total pages. IDs use exact positive BIGINT strings. Unknown or repeated parameters and malformed values return 400.

## Search

`q` is optional. Leading and trailing whitespace is trimmed and a blank query matches all published guides in the selected filters. The server accepts up to 120 Unicode code points after trimming. Search is a literal substring match against title, audience, scope, and primary material title. Characters such as `%`, `_`, `!`, and backslash have no wildcard meaning in user input. The schema's `utf8mb4_0900_ai_ci` collation makes matching case- and accent-insensitive. Search does not provide stemming, typo correction, semantic matching, or PDF full-text search. Ordinary text indexes generally cannot accelerate leading-wildcard LIKE searches.

Optional `subjectId` and `lessonId` filters apply together. Unknown, nonpublic, and incompatible combinations return empty results. Results sort by numeric guide ID descending. This gives a stable order even for legacy published guides without an approval event. `updatedAt` is the content update time.

## Visibility and consistency

Only current `published` guides appear in search and counts. Instructor deactivation alone does not affect visibility. Each response uses a short read-only database snapshot for totals and rows. A later request uses a new snapshot, so hiding or starting a revision can change results and remove public catalog entries. Results describe visibility at read time. [Public guide detail](public-guide-detail.md) checks current visibility independently.
