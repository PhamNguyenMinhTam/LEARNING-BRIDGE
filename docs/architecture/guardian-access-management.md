# Guardian Access Management

The parent role is not itself authority over every child. Authority is a child-scoped active guardian link. A guardian creates a pending specialist link for a known active Specialist account. The intended specialist alone can accept or decline; pending links do not authorize profile reads.

Specialist acceptance records `accepted_at` while the invitation remains `PENDING`; a guardian must then approve it to transition to `ACTIVE`. Decline and guardian cancellation both close a pending invitation as `DECLINED`, because the approved schema has no `CANCELLED` state; security events distinguish the action. Revocation transitions `ACTIVE` to `REVOKED`. Expiration is checked during decision operations and an expired pending episode is closed when a new invitation is created for the same recipient.

History projects `CANCELLED` or `DECLINED` from matching security events. If the evidence is missing or contradictory, history reports `CLOSED_UNSPECIFIED` rather than inferring an actor's action. Guardians see relationship history for children they can access; specialists see only their own relationship IDs, state and dates, with no child identifiers or profile details. History conveys no access to the child.

Mutations lock the child row, recheck guardian authority and write security events in the same transaction. Future child-related writes must use the same lock and recheck live authority. One physical MySQL test covers the acceptance, approval and revocation path; concurrency and failure injection still need verification. A guardian declaration is self-attested and does not establish legal guardianship. Revocation does not erase information already downloaded.
