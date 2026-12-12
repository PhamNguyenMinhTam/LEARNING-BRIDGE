# Authorization architecture

`requireAuthentication` validates the current cookie and attaches the public user and an internal session ID. `requireRole(...roles)` allows only its explicit role list. Authentication failures use 401, insufficient permissions use 403. Roles come from MySQL. ADMIN is a technical role with no automatic access to child records or private media.

## Record and guardian checks

`createChildAccess` exposes `canAccessChild` and middleware for operation-specific checks, guardian authority, and specialist access. The policy reads the current account, child state, and access episode in MySQL on each call. A Parent needs an ACTIVE GUARDIAN link. A Specialist needs an ACTIVE SPECIALIST link with recorded acceptance, grant, and consent evidence. The grant must come from a Parent with guardian authority for that child at the recorded approval time. The invitation deadline applies to pending activation. Effective specialist access lasts until the active episode closes. Archived child profiles allow guardian profile reads. Archival denies other operations currently covered by this policy. Erasure-pending profiles deny all of them.

The operation allowlist covers profile reads, specialist grants and revocation, sensory updates, private media reads, and guardian-initiated Child Learning Mode. This is a child-level gate. Future media, notes, lessons and assignments must also enforce their resource-specific state, visibility and same-child ownership. Resolve the actual child from the requested resource in the repository. An unrelated or missing record receives a non-disclosing response. Frontend routing is only a presentation control.

Successful revocation denies subsequent protected access using the same adult session. For future writes, use the documented lock order and recheck the account, owning child and access episode inside the domain transaction before writing. Supply that transaction connection to `canAccessChild`. For future private media, recheck access for every delivery and range request through the authorized proxy. See the database authorization matrix for stream cutoff behavior.

## Child Learning Mode

The shared contract defines the child-run audience and binds future credentials to an adult session, exact child, assignment and run, with an expiration. The runtime guard currently denies every request. The frontend displays a restricted placeholder, including for signed-in parents. Adult authentication rejects the reserved child-capability header even when an adult cookie is present.

Future issuance must verify active guardian authority and resolve the eligible assignment and run server-side. The child surface will use a separate credential transport and origin or cookie isolation so it cannot use ambient adult privileges. The adult re-entry gate must be in place before enabling Child Mode. The future verifier must check signature and audience, expiration, revocation, parent sign-in, live guardian authority, exact child and run, and operation-specific run state. Permitted operations are viewing the assigned activity, starting an authorized run, submitting a trial, requesting help, pausing and ending the run. All administration, authoring and access-management operations remain adult-only.
