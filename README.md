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
| `database/` | MySQL schema, development-only seed, read-only verification queries, and setup instructions |

The application is still a structural skeleton. The Phase 1 MySQL schema can be loaded independently. Dependency manifests, lockfiles, and application startup tooling are intentionally omitted.

## Phase 1 requirements

- [Scope](docs/phase-1-scope.md) and [business rules](docs/business-rules.md)
- [Permissions matrix](docs/permissions-matrix.md), [guide lifecycle](docs/guide-lifecycle.md), and [workflows](docs/workflows.md)
- [Future acceptance criteria](docs/acceptance-criteria.md) and [illustrative Pointer Basics guide](docs/examples/pointers-bridge-guide.md)
- [Architecture](docs/architecture.md), [relational data model](docs/data-model-draft.md), and [API plan](docs/api-plan.md)
- [MySQL setup](database/README.md) and [database ERD](docs/database/erd.md)
- [Pilot plan](docs/pilot-plan.md) and [implementation roadmap](docs/implementation-roadmap.md)

The next task is **Step 3 — Initialize Express and connect MySQL**.
