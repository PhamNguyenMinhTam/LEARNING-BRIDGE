# Learning Bridge

Learning Bridge helps learners continue a lesson when its primary material is unavailable. A Learning Bridge Guide maps learning requirements to accessible alternatives and explains what to read and where gaps remain.

Phase 1 serves one organization and pilots one subject. Learners browse publicly. Instructors prepare guides, and admins manage instructor accounts and publication reviews.

## Project structure

| Directory | Responsibility |
| --- | --- |
| `public/` | Minimal HTML documents and placeholders for plain CSS and JavaScript, organized by role |
| `server/` | Express startup, MySQL connectivity, health routes, and instructor/admin sessions |
| `storage/` | Private PDF staging and persistent uploads |
| `docs/` | Phase 1 requirements, planning, and an illustrative guide |
| `database/` | MySQL schema, development-only seed, read-only verification queries, and setup instructions |

The application serves the existing static placeholders and provides HTTP health, MySQL readiness, session authentication, admin-only instructor account management, and instructor draft authoring. Use Node.js 24 LTS (24.10.0 or later in the 24.x line), MySQL 8.0.16 or later, and a locally configured database account.

Run `npm install`, create a local `.env` from `.env.example`, and set the MySQL settings and session secret. Follow the [database setup or migration](database/README.md) before running `npm run dev` or `npm start`. See [local development](docs/local-development.md) for checks and [authentication](docs/authentication.md) for endpoints and initial admin provisioning.

## Phase 1 requirements

- [Scope](docs/phase-1-scope.md) and [business rules](docs/business-rules.md)
- [Permissions matrix](docs/permissions-matrix.md), [authorization policies](docs/authorization.md), [guide lifecycle](docs/guide-lifecycle.md), and [workflows](docs/workflows.md)
- [Admin instructor account API](docs/instructor-account-management.md)
- [Guide draft and learning requirement API](docs/guide-authoring.md) and [external resource API](docs/resource-management.md)
- [PDF uploads, file access, and cleanup](docs/file-storage.md)
- [Coverage mapping and matrix API](docs/coverage-mappings.md)
- [Manual gap summaries and ordered study steps](docs/study-plans.md)
- [Future acceptance criteria](docs/acceptance-criteria.md) and [illustrative Pointer Basics guide](docs/examples/pointers-bridge-guide.md)
- [Architecture](docs/architecture.md), [relational data model](docs/data-model-draft.md), and [API plan](docs/api-plan.md)
- [MySQL setup](database/README.md) and [database ERD](docs/database/erd.md)
- [Pilot plan](docs/pilot-plan.md) and [implementation roadmap](docs/implementation-roadmap.md)

- [Self-check authoring](docs/self-check-questions.md) and [owner preview and readiness](docs/guide-readiness.md)

- [Instructor submission, revision, and history](docs/guide-submission.md)

- [Admin review, publication, and moderation](docs/admin-review.md)

- [Public subject and lesson discovery and published-guide search](docs/public-discovery.md)

- [Public guide detail and resource access](docs/public-guide-detail.md)

- [Learner feedback and admin handling](docs/feedback.md)

- [Pilot event collection and admin reporting](docs/pilot-measurement.md)

Step 9 integrates the learner, instructor and admin frontend. See the [local frontend demo](docs/local-frontend-demo.md) to run and review it before deployment.
