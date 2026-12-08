# Phase 1 Business Rules

These rules define intended behavior. Proposed pilot settings are identified in the [pilot plan](pilot-plan.md). Permissions and state transitions are detailed in the [permissions matrix](permissions-matrix.md) and [guide lifecycle](guide-lifecycle.md).

## Guide content and validation

| ID | Rule |
| --- | --- |
| BR-001 | A guide applies to one existing lesson and its subject. The admin manages subjects and lessons. The instructor selects existing entries, and the lesson must belong to the selected subject. |
| BR-002 | A draft needs an active instructor owner and a nonblank working title. Other content may be incomplete. Supplied values must still be structurally valid, including types, allowed values, URL format, unique local IDs, and references within the guide. Author and last updated date are maintained by the system. |
| BR-003 | Submission requires a title, subject, lesson, intended audience, expected prior knowledge (or an explicit statement that none is needed), and scope. Include a primary material reference with its title and relevant chapter or section. Record the author or organization when known, edition/version when applicable, and official URL when available. Mark unknown details explicitly and distinguish them from inapplicable details. The reference carries bibliographic information only. |
| BR-004 | A submission needs at least one learning requirement. Each requirement has a stable ID within the guide, a display order, and an observable expectation that the learner can demonstrate. Reordering preserves the ID and its associations. |
| BR-005 | A resource belongs to one guide and has a title, description, type (uploaded PDF or external URL), source or creator attribution, a rights or permission declaration, and role (main alternative or supplementary). Language and edition notes are optional. Phase 1 defers cross-guide resource reuse. Submission requires at least one usable resource with a working access location and applicable sharing rights. |
| BR-006 | A coverage mapping relates one resource to one learning requirement in the same guide. Each pair has at most one mapping. Record a level, an explanation of what is covered or missing, and a specific page range or section where applicable. Submission requires at least one meaningful mapping and at least one relevant mapping describing what each resource used in the study path contributes. |
| BR-007 | `covered` means the instructor judges that resource sufficient for the requirement within the guide's scope. `partial` means it addresses part of the requirement and the mapping identifies what is missing. `not_covered` means the instructor explicitly assessed it and found it does not address the requirement. An absent mapping means unassessed or unmapped. The product displays no equivalence percentage and derives no combined coverage automatically from partial mappings. |
| BR-008 | Every learning requirement needs an instructor-authored overall summary of what the recommended resources cover, what remains missing, and which supplement addresses a gap if available. Distinguish a deficiency in one resource from a gap still unresolved across the guide. An explicitly disclosed unresolved gap is eligible for review. A guide with such a gap must avoid describing itself as a full substitute. |
| BR-009 | Submission requires at least one study step. Each step has a position, a resource reference in the same guide, a specific reading instruction, and a purpose. Optional prerequisite notes use plain language. Phase 1 uses a linear study path with no dependency graph or adaptive engine. |
| BR-010 | Submission requires at least one multiple-choice self-check question. Each question links to one primary learning requirement in the guide, has at least two distinct nonblank options, exactly one correct option, and a correct-answer explanation. Answers are available for self-study, which makes the questions unsuitable for secure assessment. The product persists no learner answers, scores, grades, or credentials from self-checks. |

## Ownership, publication, and review

| ID | Rule |
| --- | --- |
| BR-011 | The active owner may read and preview their guide and review feedback in any state. Only the active owner may edit content and manage its resources, and only in `draft` or `changes_requested`. Ownership transfer and hard deletion of guides are outside Phase 1. |
| BR-012 | Draft saving preserves state. Apply only the transitions in the [guide lifecycle](guide-lifecycle.md); evaluate authorization, preconditions, and current state together when applying a transition. Phase 1 maintains one current guide. Publication ends immediately on revision or hiding, and republishing requires normal review. |
| BR-013 | On approval, the admin confirms completeness and practical publication readiness, including accessible sources and declared permissions as far as practicable. A declaration alone provides no proof of legal ownership. Record whether subject-matter review occurred and who performed it if applicable. Administrative review alone carries no academic verification, and Phase 1 adds no subject-reviewer account role. |
| BR-014 | Review decisions retain the reviewer, action, timestamp, and reason where required. Review records document decisions; they do not preserve full snapshots of guide content. Admins inspect and decide on publication without rewriting academic content. |
| BR-015 | Admins create and activate or deactivate instructor accounts. Deactivation blocks instructor authentication and authoring, including requests using an existing session. It leaves published guides visible until an admin hides them separately. Initial admin provisioning uses an interactive local CLI, and Phase 1 has no public admin registration. |

## Resources and file access

| ID | Rule |
| --- | --- |
| BR-016 | Phase 1 accepts PDF uploads only from the instructor author or someone with authorization to share the file. Future upload handling must verify extension, MIME type, and file signature and enforce a configurable size limit. The proposed default is 10 MiB per file. Cite official school textbooks and link to official sources when available. Do not upload those files. |
| BR-017 | Generate server-controlled filenames, store uploads outside `public/`, and deliver them only through a backend endpoint that checks the associated guide and caller. Files on published guides may be read publicly. Unpublished files are limited to the active owner and an admin. Never expose storage paths. Hiding a guide stops future public delivery and cannot revoke previously downloaded files. |
| BR-018 | External resources must use HTTP or HTTPS source URLs. The server does not fetch arbitrary external URLs in Phase 1. Admin accessibility checks are manual; automated link checking and scraping are outside scope. |

## Feedback and pilot data

| ID | Rule |
| --- | --- |
| BR-019 | Feedback requires a published guide at submission time and may reference one resource from that guide. Require one category (`broken_link`, `unclear_instruction`, `missing_content`, or `other`) and a nonblank message with at most 1,000 characters after trimming. No name or email is required. Feedback is private to admins, starts `open`, and can be marked `resolved` or reopened. Notifications and discussion threads are outside scope. |
| BR-020 | Add minimal abuse controls before enabling public feedback, including server-side input validation and submission rate limiting. Product analytics must not collect names, emails, IP addresses, or device fingerprints. Use no third-party analytics. If cross-session evaluation requires a participant code, participation and use of the code must be voluntary. Hosting and server logs may contain IP addresses independently. |
