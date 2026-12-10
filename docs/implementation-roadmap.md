# Implementation Roadmap

1. **Step 1 — Phase 1 Requirements and Business Rules.** Define guide content, validation, permissions, lifecycle, and pilot assumptions. Use the [illustrative guide](examples/pointers-bridge-guide.md) and [future acceptance criteria](acceptance-criteria.md) as references.
2. **Step 2 — MySQL Database Design and SQL Deliverables.** Define the [relational model](data-model-draft.md) and provide the [schema, development seed, and verification queries](../database/README.md).
3. **Step 3 — Initialize Express and connect MySQL.** The [application foundation](local-development.md) provides Express startup, static serving, a MySQL pool, and liveness and connectivity readiness. Local database settings and manual schema setup are required.
4. **Authentication and authorization.** **Step 4.1** provides [backend session authentication and local initial admin provisioning](authentication.md). **Step 4.2** provides [reusable role, guide, and resource access policies](authorization.md). **Step 4.3** provides [admin-only instructor account management](instructor-account-management.md).
5. **Guide authoring and resource management.** **Step 5.1** provides [draft authoring, authenticated lesson selection, and learning requirements](guide-authoring.md). **Step 5.2** provides [external learning resources and resource metadata](resource-management.md). **Step 5.3** provides [PDF upload, protected file access, and file cleanup](file-storage.md).
6. **Coverage mapping, review and publication.** **Step 6.1** provides [resource-to-requirement mappings and the coverage matrix API](coverage-mappings.md). **Step 6.2** provides [manual gap summaries and ordered study steps](study-plans.md). **Step 6.3** adds [self-check authoring](self-check-questions.md), owner preview, and [readiness validation](guide-readiness.md). **Step 7.1** adds [instructor submission, starting a revision, and lifecycle history](guide-submission.md). Next is **Step 7.2 — Admin Review, Publication, Hiding, and Returning Hidden Guides for Revision**.
7. **Learner access and self-checks.** Deliver published guides and files and support self-study without stored learner answers.
8. **Feedback and pilot preparation.** Add feedback and abuse controls, confirm the pilot plan, and verify intended behavior before deployment.

UI and UX implementation belongs in a separate task.
