# Child Profile Management

Child profiles are educational records, not user accounts. A parent creates a profile and receives the initial `GUARDIAN/ACTIVE` link in the same transaction as the profile and conservative sensory defaults. Profile reads are filtered in SQL through active links; the client never receives an unfiltered child collection.

The current lifecycle is the approved schema lifecycle: `ACTIVE`, `ARCHIVED`, and `ERASURE_PENDING`. Archive is operational and does not erase learning history. Parent identity fields are allowlisted; specialists cannot edit them.

The authenticated workspace shares an in-memory child selection provider. It loads `GET /api/v1/children`, validates selection and route IDs against that list, clears visible state when the account changes, discards stale account responses, and refreshes on window focus. Revalidation is not instantaneous while a page stays continuously focused; protected requests must always enforce live server authorization. A list failure clears the current selection. Selection is never an authorization credential.
