# Step 4.2 Authorization and Guide Ownership

Session authentication checks the current account in MySQL and populates `req.user` with a canonical string ID and a supported role. A protected route loads the session and runs `requireAuthentication` before any access guard. Authorization uses that server-side principal. Client headers, query parameters, and submitted user IDs or roles confer no permissions.

## Guide policy matrix

| Policy action | Anonymous learner | Active instructor | Active admin |
| --- | --- | --- | --- |
| `readPublic` | Published only | Published only, regardless of owner | Published only through public lookup |
| `readInternal` | No | Own guide in any recognized state | Any guide in any recognized state |
| `edit`, `submit` | No | Own `draft` or `changes_requested` | No |
| `startRevision` | No | Own `published` | No |
| `approve`, `requestChanges` | No | No | `pending_review` only |
| `hide` | No | No | `published` only |
| `returnToDraft` | No | No | `hidden` only |

Public reads and internal operations use separate policies. A published guide remains public if its owner is deactivated. An admin can inspect instructor content without gaining permission to edit or submit it. The [guide lifecycle](guide-lifecycle.md) specifies the transition reasons, acknowledgement, and completeness requirements that a future write handler must enforce.

## Denial behavior

| Status | Error code | Meaning |
| --- | --- | --- |
| 400 | `INVALID_ID` | A required route ID is malformed or outside the `BIGINT UNSIGNED` range. |
| 401 | `AUTHENTICATION_REQUIRED` | A protected action lacks a valid authenticated principal. |
| 403 | `FORBIDDEN` | The authenticated role cannot perform the action, or the action is unsupported. |
| 404 | `NOT_FOUND` | The record is absent, hidden from public lookup, outside an instructor's internal ownership scope, or a resource does not belong to the guide in the URL. |
| 409 | `INVALID_GUIDE_STATE` | An actor otherwise entitled to perform the operation reached a guide state that does not permit it. |
| 503 | `ACCESS_UNAVAILABLE` | The authorization lookup failed. |

Guards reject missing authentication and wrong roles before querying the record. On an internal route, an instructor who does not own the guide receives the same 404 as for an absent guide, even if a separate public route could show that guide. Denials expose neither private metadata nor database errors. Identifiers are canonical positive decimal strings from 1 through `18446744073709551615`, with no leading zeroes. The SQL projections use strings to preserve precision, and comparisons use exact string equality.

## Reusable middleware

- `requireRoles('admin')` checks the authenticated role. Multiple arguments allow any one of those roles.
- `requireGuideAccess(bridgesRepository, 'readPublic')` reads the `:guideId` route parameter. Other actions require prior authentication. A successful guard attaches `req.guide` with `id`, `ownerId`, and `status`.
- `requireResourceAccess(resourcesRepository, 'readInternal', { nested: true })` reads `:resourceId` and requires `:guideId` for a nested route. Resource lookup joins the actual parent guide. A supplied parent parameter must match it. `readPublic`, `readInternal`, and `edit` inherit their guide policy. The guard attaches the same `req.guide` and a `req.resource` containing only resource and guide IDs. Storage keys, paths, URLs, and file contents are absent from the lookup.

Example middleware composition for a future owner write handler. `sessionAccess` is the existing session middleware interface and the repositories can use the MySQL pool.

```js
const editGuideGuards = [
  sessionAccess.load,
  requireAuthentication(authRepository, sessionAccess.clearCookie),
  requireCsrf,
  requireGuideAccess(bridgesRepository, 'edit')
];
```

For a future admin-only operation without a guide, use session loading and authentication followed by `requireRoles('admin')`. Include CSRF validation for a state-changing operation. Public GET routes and health checks need neither authentication nor CSRF.

## Transactions for future writes

Middleware describes access at lookup time. The service must make the final decision inside the write transaction.

1. Begin a transaction and lock/reload the acting account while enforcing current role and activity.
2. Load and lock the parent guide on that same transaction connection.
3. Call the pure `bridgeAccessDenial(action, actor, lockedGuide)` policy on those fresh rows. It returns `null` on success or a denial status on failure.
4. Validate any child-parent association in the transaction. Check the operation's inputs and transition-specific requirements.
5. Perform the mutation and record any lifecycle action in the same transaction.
6. Commit, or roll back on denial or failure.

The [instructor account API](instructor-account-management.md) uses the admin role guard. The [guide authoring](guide-authoring.md) and [resource authoring](resource-management.md) APIs use the instructor role guard and recheck the current account, ownership, and guide state inside write transactions. [PDF file delivery](file-storage.md#file-delivery) checks current guide visibility and requires an active owner or admin for private guides. Public discovery remains future work.
