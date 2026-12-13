# Synthetic seed data

Run `npm run db:migrate` first. `npm run db:seed:system` registers MATCHING at schema revision 2 and leaves SORTING and LISTENING disabled. Existing revision 1 lesson versions and their references are retained.

`npm run db:seed:demo` ensures the registry exists and then creates the fictional dataset in one transaction. Both commands use the maintenance lock and permit only the named local development and test schemas. The demo transaction uses the reserved `demo.parent.one@mindora.invalid` fixture account as its completion marker. Repeated runs preserve existing records. Use a clean dedicated schema for a fresh fixture. Fixture accounts are disabled and have NULL password verifiers. They have no credentials until explicitly initialized. Set an ignored local `DEMO_AUTH_PASSWORD` and run `npm run db:seed:demo-auth` to enable the seeded fixture accounts and create the optional reserved demo administrator in the isolated local database. The command never changes an initialized verifier.

| Child           | Guardian       | Active specialist episode | Goal                       |
| --------------- | -------------- | ------------------------- | -------------------------- |
| Juniper Example | Riley Example  | Casey Example             | Animal recognition         |
| Rowan Example   | Riley Example  | Avery Example             | Shape identification       |
| Robin Example   | Morgan Example | Avery Example             | Familiar household objects |

Avery also has a revoked Juniper access episode. Each child has a different sensory profile. Juniper has two published matching versions, two assignments, and a completed Practice and terminated Explore run pinned to Version 1. The runs preserve three results, including a retried result with improved final correctness, assisted work and a retained incomplete result. Two care-team notes have corresponding INBOX events with explicit recipients.

The four animal cards and tokens are original raster fixtures drawn locally using programmatic shapes. Their object keys map beneath the private fixture root `database/seeds/media/`. The files supply the recorded sizes and have no real child data. The backend currently has no media-serving route. A later private storage adapter can mount or import these exact fixtures beneath its private root for this dataset.

Run `npm run db:seed:matching-demo` after `npm run db:seed:demo` to add the three revision 2 Match Studio lessons for Juniper. Each lesson has a synthetic goal, an exact published version and an open assignment. Re-running the command retains the existing demo lessons and writes no sessions or trial results.
