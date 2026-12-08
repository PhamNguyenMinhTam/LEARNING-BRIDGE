# Learning Bridge

Learning Bridge helps learners continue a lesson when its primary material is unavailable. A Learning Bridge Guide maps learning requirements to accessible alternatives and explains what to read and where gaps remain.

Phase 1 serves one organization and pilots one subject. Learners browse publicly. Instructors prepare guides, and administrators manage instructor accounts and publication reviews.

## Project structure

| Directory | Responsibility |
| --- | --- |
| `public/` | Minimal HTML documents and placeholders for plain CSS and JavaScript, organized by role |
| `server/` | Placeholders for the planned Node.js and Express application, ES modules, and domain routes |
| `storage/uploads/` | Private location for future uploads |
| `docs/` | Scope, architecture, workflows, data model, API plan, pilot, and roadmap |

This structural skeleton is not runnable yet. Dependency manifests, lockfiles, and startup tooling are intentionally omitted. MySQL is planned for persistence.

The next task is to initialize the Node.js project and Express entry point so one application can serve `public/` and mount `/api`. UI and UX implementation is a separate task.

See the [architecture](docs/architecture.md) and [implementation roadmap](docs/implementation-roadmap.md).
