# Database validation checklist

The following are design reviews with proposed Step 04 tests. Expected outcomes follow from the blueprint. Physical constraints, SQL plans, storage delivery and request handling require implementation verification.

| Scenario                 | Reviewed outcome                                                                                                            | Design mechanism                                                                |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| A · Multiple children    | One specialist and one parent can each access several linked profiles while unrelated records are excluded                  | Many-to-many access episodes, live owner-scoped queries and active roles        |
| B · Access revocation    | An already signed-in specialist loses protected access while authored history remains attributable                          | Terminal episode, child lock, authoritative checks and private proxy revocation |
| C · Cross-child media    | Private assets from another child fail draft save and publication                                                           | Resolve JSON refs, validate scope/owner under lock and enforce edge FKs         |
| D · Versioning           | A v1 assignment and its results still resolve to v1 after v2 publishes                                                      | Immutable version, exact FK and same-child assignment ownership                 |
| E · Sensory changes      | Runs preserve different effective settings with identical scoring contract                                                  | Snapshot copy at start and separate semantic configuration                      |
| F · Practice and Explore | Reserved banks remain separate and executions report independently                                                          | Mode, resolved ordered plans and validation of concrete asset overlap           |
| G · Assistance           | Prompted correctness is excluded from system-independent numerator. External help is independently recorded                 | system_assisted and external_assistance have separate meanings                  |
| H · Early termination    | With 2 completed trials in a plan of 5, completion is 40%. Existing results survive                                         | Terminal run transition and frozen planned count                                |
| I · Media deletion       | Routine deletion preserves referenced media. Approved child erasure removes dependencies and retries failed storage cleanup | Restrictive FKs, retirement, private manifests and controlled purge             |
| J · Preview              | Specialist preview produces no child session or trial record                                                                | Separate ephemeral preview and guardian-only actual start                       |
| K · Duplicate submission | Same sequence and digest returns one persisted result. Mismatched replay conflicts                                          | Run lock and unique (session_id, sequence_no)                                   |
| L · Child Mode           | Guardian starts a child-scoped run. Child credential cannot call specialist or admin operations                             | Dedicated capability audience, live sign-in link and scoped endpoints           |

## Step 04 acceptance checks

- Verify competing guardian changes, account disable and specialist revocation against concurrent reads and writes. Test streaming ranges and revoked credentials against live routes.
- Verify generated unique slots with multiple terminal rows, composite FK rejection, optional contextual FKs and UTC conversion under non-UTC client settings. Round-trip IDs above JavaScript's safe integer range and Vietnamese display text.
- Exercise empty denominators, answered incomplete trials, retries before or after prompts, and missing external observations. Test assignment and run idempotency against ambiguous commit responses.
- Verify transaction rollback on media sync and event creation failure. Exercise auth-session revocation, stale draft writes, stale sensory revision, pause, resume, cancellation and abandonment.
- Validate private object and cache policy, signed receipt expiry, controlled erasure order, interrupted cleanup and restore suppression with synthetic storage data.
- Verify index choices with EXPLAIN and representative seeded data once the schema exists.
