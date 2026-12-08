# Step 4.3 Instructor Account Management

The `/api/instructors` API uses the existing session cookie. Every request requires an authenticated, active admin. POST and PATCH also require the session-bound token in `X-CSRF-Token`. See [authentication](authentication.md) for how to obtain and rotate that token. Responses use `Cache-Control: no-store`.

## Endpoints

| Method and path | Input | Success |
| --- | --- | --- |
| `GET /api/instructors` | Optional `page`, `pageSize`, `search`, and `active` query parameters | 200 with `data.instructors` and `data.pagination` |
| `GET /api/instructors/:id` | Instructor ID | 200 with `data.instructor` |
| `POST /api/instructors` | Exactly `loginName`, `displayName`, and `initialPassword` | 201 with the newly active instructor in `data.instructor` |
| `PATCH /api/instructors/:id` | Exactly `displayName` | 200 with the resulting `data.instructor` |
| `PATCH /api/instructors/:id/status` | Exactly `active`, a JSON boolean | 200 with the resulting `data.instructor` |

Each account representation contains `id` (decimal string), `loginName`, `displayName`, `active` (boolean), and `createdAt` (UTC ISO timestamp). The API does not return a password or password hash. Queries select only instructor rows, including when targeting an ID. The server always assigns the instructor role and active status on creation.

Example creation body, after signing in as an admin and obtaining the current CSRF token:

```json
{
  "loginName": "<instructor login name>",
  "displayName": "<instructor display name>",
  "initialPassword": "<admin-selected initial password>"
}
```

Display-name and status changes use bodies such as `{"displayName":"<new display name>"}` and `{"active":false}` respectively. Use `true` to reactivate.

## Validation, paging, and errors

- Login names use the [same normalization as sign-in](authentication.md#endpoints). Database collation and the global unique login-name index are authoritative, including collisions with an admin account.
- Display names support Unicode, are trimmed, and must contain 1–160 characters after trimming. Initial passwords must have at least 15 characters and at most 1,024 UTF-8 bytes, with no trimming or normalization. They use the same scrypt hashing as initial admin provisioning.
- Target IDs must be canonical positive `BIGINT UNSIGNED` decimal strings. Unknown write fields, including role, creator, password hash, and status on the create endpoint, produce a 400.
- Page defaults to 1 and must be at most 1,000,000. Page size defaults to 20 and must be between 1 and 100. Rows are ordered by display name, then numeric ID. Pagination contains `page`, `pageSize`, and `hasNextPage`. The API reads one extra row to determine whether more rows remain. Pages beyond the results are empty.
- Search is a literal substring match on display name or login name using the database collation. It accepts up to 120 characters, with an empty or whitespace-only search applying no filter. Percent, underscore, and the escape character are treated literally. `active` accepts query strings `true` and `false`; omission includes both. Unrecognized parameters and repeated values are invalid.
- Missing or invalid authentication returns 401. Wrong role or invalid CSRF returns 403. Missing and non-instructor targets both return 404. A conflict on the login-name constraint returns 409. Unexpected infrastructure errors use the project's generic 500 envelope.

## Activation and password handoff

An unchanged name or repeated status request succeeds. Write transactions recheck that the acting admin is still active, and updates lock the instructor row before deciding whether a change is needed. While the account is inactive, logins and authenticated requests fail. A denied authenticated request clears that session when possible. A session that was never checked during deactivation may remain usable after reactivation until it expires. Deactivation does not cancel requests already in progress or change guide visibility, resources, reviews, or history.

The admin must communicate the initial password through an appropriate separate channel. The application neither sends nor returns the password. Account creation does not currently force a password change and provides no password reset or recovery. Address those limitations before broader deployment.

## Setup and verification

Use [local development](local-development.md) and [initial admin provisioning](authentication.md#setup-and-initial-admin) to prepare a local database and admin session. This feature adds no schema migration. Use `npm test` for isolated HTTP tests using the existing login and CSRF flow, and `npm run check` for syntax.

Email changes, role changes, account deletion, public registration, invitations, password changes, and frontend account management are outside this step.
