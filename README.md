# Learning Bridge

Learning Bridge helps learners continue a lesson when its primary material is unavailable. A Learning Bridge Guide maps learning requirements to accessible alternatives and explains what to read and where gaps remain.

Phase 1 serves one organization and pilots one subject. Learners browse publicly. Instructors prepare guides, and admins manage instructor accounts and publication reviews.

## Project structure

| Directory | Responsibility |
| --- | --- |
| `public/` | Minimal HTML documents and placeholders for plain CSS and JavaScript, organized by role |
| `server/` | Placeholders for the planned Node.js and Express application, ES modules, and domain routes |
| `storage/uploads/` | Private location for future uploads |
| `docs/` | Phase 1 requirements, planning, and an illustrative guide |

This structural skeleton is not runnable yet. Dependency manifests, lockfiles, and startup tooling are intentionally omitted. MySQL is planned for persistence.

## Phase 1 requirements

- [Scope](docs/phase-1-scope.md) and [business rules](docs/business-rules.md)
- [Permissions matrix](docs/permissions-matrix.md), [guide lifecycle](docs/guide-lifecycle.md), and [workflows](docs/workflows.md)
- [Future acceptance criteria](docs/acceptance-criteria.md) and [illustrative Pointer Basics guide](docs/examples/pointers-bridge-guide.md)
- [Architecture](docs/architecture.md), [data model draft](docs/data-model-draft.md), and [API plan](docs/api-plan.md)
- [Pilot plan](docs/pilot-plan.md) and [implementation roadmap](docs/implementation-roadmap.md)

The next task is **Step 2.1 — Conceptual Database Model and Relationships**.
