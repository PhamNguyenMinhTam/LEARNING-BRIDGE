# Access Management API

- `POST /children/:childId/invitations` with `{specialistId}` creates a 7-day pending invitation.
- `GET /children/invitations/incoming` lists the authenticated specialist's pending invitations.
- `POST /children/invitations/:invitationId/accept|decline` performs the intended specialist decision.
- `POST /children/invitations/:invitationId/approve|cancel` allows an authorized guardian to approve an accepted invitation or cancel it.
- `GET /children/:childId/access` lists specialist relationship history for a guardian.
- `GET /children/access-history` lists only the signed-in specialist's relationship episodes. It returns an opaque relationship `id`, `status`, `createdAt`, `acceptedAt`, `grantedAt`, and `closedAt`; it does not return child IDs, names, profile details, or another specialist's history. A valid session and SPECIALIST role are required. Revoked relationships do not grant child access.
- `POST /children/:childId/access/:linkId/revoke` revokes active specialist access.

Acceptance leaves the invitation pending until a guardian approves it. Cancellation is stored as `DECLINED` in the approved relationship schema and identified by the transactional `INVITATION_CANCEL` security event. The guardian response preserves the underlying `status` and adds `history_status`; specialist history and the cancellation decision response report `CANCELLED`. An `INVITATION_DECLINE` event yields `DECLINED`. Missing or conflicting closure events yield `CLOSED_UNSPECIFIED`; no historical reason is guessed. `REVOKED` represents an active grant that was later revoked. The database unique open-slot constraint and child-row locks protect open relationships and transitions. These routes use the `/api/v1` prefix, cookie authentication, and CSRF verification for writes.
