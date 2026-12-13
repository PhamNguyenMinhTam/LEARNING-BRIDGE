# MINDORA

**An Expert-Guided Personalized Multisensory Learning Platform for Autistic Children**

_Every mind, its own way to learn._

## Overview

MINDORA is an educational web platform designed to help specialists and parents shape learning experiences around each autistic child's goals, sensory preferences, and support needs. Its scope is education, accessibility, and human–computer interaction. Medical diagnosis and treatment are outside the project scope.

## Problem statement

A fixed lesson can limit participation when its content, sensory intensity, or level of prompting does not fit a learner's needs. Specialists and parents need a shared way to adapt those settings independently and use observations from learning sessions to guide future activities.

## Accounts and learning mode

| Account or mode      | Planned responsibilities                                                                              |
| -------------------- | ----------------------------------------------------------------------------------------------------- |
| Specialist           | Manage child learning profiles in the Patient Hub, set learning goals, and build and assign lessons.  |
| Parent               | Manage guardian consent, coordinate with specialists, support learning at home, and review progress.  |
| Child Learning Mode  | Participate in assigned lessons and games through controls and sensory settings adapted to the child. |
| System Administrator | Manage platform accounts and system settings under scoped permissions.                                |

## Business modules

| Module                        | Planned scope                                                                             |
| ----------------------------- | ----------------------------------------------------------------------------------------- |
| Identity & Patient Management | Accounts, child profiles, scoped access links, guardian consent, and learning goals.      |
| Personal Media Management     | Personal Media Studio for organizing and protecting child-specific learning media.        |
| Interactive Lesson Studio     | Authoring and assigning configurable activities, including interactive visual storybooks. |
| Learning Experience Engine    | Lesson playback, reusable game engines, Sensory Studio, Focus Mode, and MIMO.             |
| Learning Journey              | Session history and progress against learning goals.                                      |
| Collaboration & Activity      | Coordination between specialists and parents through an Activity Inbox.                   |

## Development status

Step 04 implements the Phase 1 Database Blueprint v1.0 on MySQL 8.4. Step 05 adds account authentication and record-level authorization. Step 06 adds child profiles, guardian-controlled specialist invitations and revocation, and an account-scoped child selector. Step 07 adds a specialist overview and Patient Hub for authorized profiles, learning goals, educational notes, and activity. See the [Patient Hub API](docs/api/child-profiles-api.md#specialist-workspace-and-patient-hub) and [test report](docs/testing/patient-hub-test-report.md).

Import the [child access and Patient Hub Postman collection](docs/api/postman/mindora-step06.postman_collection.json) and [local environment template](docs/api/postman/mindora-local.postman_environment.json) for API checks. Enter synthetic credentials locally; the files contain no credentials. A specialist's acceptance is followed by a guardian's final approval.

## Technical stack

- Frontend · React, TypeScript, Vite, React Router, Tailwind CSS 4, and Axios.
- Backend · Node.js, Express, TypeScript, mysql2, MySQL 8.4, dotenv, CORS, Helmet, and Ajv.
- Tooling · npm Workspaces, ESLint, Prettier, concurrently, Vitest, and Supertest.

## Repository structure

| Path                 | Purpose                                                                                  |
| -------------------- | ---------------------------------------------------------------------------------------- |
| `frontend/`          | Vite app, workspace routes, UI, feature boundaries, services, styles, and public assets. |
| `backend/`           | Express API, middleware, config, tests, and modular monolith boundaries.                 |
| `shared/`            | Shared package for API contracts and runtime utilities. Sources are under `shared/src`.  |
| `database/`          | Ordered MySQL migrations and private synthetic media fixtures.                           |
| `docs/`              | Architecture, API, design system, database, research, and testing notes.                 |
| `tests/`, `scripts/` | Space for future cross-workspace tests and repository tooling.                           |

## Local development

Use Node.js 22.12 or newer within Node 22, or Node.js 24, and npm 10 or newer. Run these commands from the repository root.

```sh
npm install
npm run dev
```

Development defaults start the frontend at http://localhost:5173 and the backend at http://localhost:3000. The development status component reports frontend availability, API liveness and database readiness. Set frontend values in `frontend/.env` using `frontend/.env.example` as a template.

### MySQL development

Run a local MySQL 8.4 LTS server on a loopback interface. Follow the [migration guide](docs/database/migration-guide.md) to create the isolated `mindora_dev` and `mindora_test` schemas and their dedicated runtime and migration accounts. On a fresh checkout, copy `backend/.env.example` to `backend/.env` and `backend/.env.test.example` to `backend/.env.test`. Set the host, port, database names, users, passwords and optional TLS or public key paths in those ignored files.

| Command                  | Purpose                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------- |
| `npm run db:status`      | Check migration history, checksums and pending migrations.                          |
| `npm run db:migrate`     | Apply the pending migrations.                                                       |
| `npm run db:seed:system` | Add missing engine registry records.                                                |
| `npm run db:seed:demo`   | Install the optional synthetic dataset and registry.                                |
| `npm run db:test`        | Verify the real MySQL schema and fixtures on the dedicated `mindora_test` database. |

`GET /api/v1/health` reports API process liveness. `GET /api/v1/ready` checks the configured MySQL connection with `SELECT 1` and returns 503 with `DATABASE_UNAVAILABLE` when connectivity is unavailable. The API can run without database configuration in local development. Run migrations and seeds explicitly.

| Command                | Purpose                                                 |
| ---------------------- | ------------------------------------------------------- |
| `npm run dev`          | Start both applications.                                |
| `npm run dev:frontend` | Start Vite independently.                               |
| `npm run dev:backend`  | Start Express independently.                            |
| `npm run typecheck`    | Check strict TypeScript in all workspaces.              |
| `npm run lint`         | Lint project sources.                                   |
| `npm run format`       | Format project files.                                   |
| `npm run format:check` | Verify formatting.                                      |
| `npm run test`         | Run Vitest routing smoke tests and Supertest API tests. |
| `npm run build`        | Build shared declarations and both applications.        |

For a build, set `VITE_API_BASE_URL` in the environment or copy `frontend/.env.example` to `frontend/.env` for a local build. A deployed build needs the API address of its target environment. Build output is written to each workspace's `dist` directory. Launch the compiled API locally with `npm run start -w @mindora/backend`. Production API startup with `NODE_ENV=production` requires `FRONTEND_URL`.

- [Engineering foundation](docs/architecture/engineering-foundation.md)
- [Module conventions](docs/architecture/module-conventions.md)
- [Phase 1 Database Blueprint v1.0](docs/database/database-blueprint-v1.md)
- [Physical database implementation](docs/database/database-implementation.md)
- [Synthetic seed guide](docs/database/seed-data-guide.md)
- [Database test report](docs/database/database-test-report.md)
- [API response contract](docs/api/response-contract.md)
- [Design tokens](docs/design-system/design-tokens.md)

## Authentication

Apply the schema with `npm run db:migrate`. For synthetic sign-ins, run `npm run db:seed:demo`, set a private 15–128 character `DEMO_AUTH_PASSWORD` in the ignored `backend/.env`, then run `npm run db:seed:demo-auth`. The initial demo accounts are `demo.parent.one@mindora.invalid`, `demo.specialist.one@mindora.invalid` and `demo.admin@mindora.invalid`. Re-running setup leaves existing verifiers and account states intact.

Start the application with `npm run dev`. The frontend uses `VITE_API_BASE_URL` and the API accepts the exact `FRONTEND_URL`. Set `AUTH_IDLE_SECONDS` and `AUTH_ABSOLUTE_SECONDS` to override the 1,800 and 43,200 second defaults. HTTPS production requires a shared random `AUTH_CSRF_SECRET` as 64 hexadecimal characters. Keep database credentials and authentication secrets in local or deployment secret configuration.

The API exposes `GET /csrf`, `POST /register`, `POST /login`, `GET /me`, `POST /logout`, and `POST /logout-all` under `/api/v1/auth`. Use the cookie jar and CSRF flow in the [authentication API guide](docs/api/authentication-api.md). Run `npm test` for API and frontend tests. To include real MySQL authentication tests, run `npm run db:test` to migrate and seed the dedicated schema, then set `RUN_AUTH_DB_TESTS=1` before `npm test`.

Specialist registration creates an application account without professional credential verification. Password recovery and email verification are deferred. Rate limits are process-local. See the [authentication architecture](docs/architecture/authentication-architecture.md), [authorization architecture](docs/architecture/authorization-architecture.md) and [test report](docs/testing/authentication-test-report.md).

## Phase 1 objectives

- Establish specialist and parent workspaces and a dedicated Child Learning Mode, with child-level record authorization, guardian consent, and protected media access.
- Let specialists create and assign personalized lessons using media, interactive storybooks, and the Matching, Sorting, and Listening game engines.
- Support independent learning, sensory, and support personalization. Design controls for reduced motion, sensory preferences, and alternative input methods, and provide a dedicated Focus Mode.
- Build the first MIMO companion around a finite state machine.
- Record sessions for the Learning Journey and surface relevant updates in the Activity Inbox. Use synthetic data for development and testing.

### Step 08 Match Studio

Step 08 adds a reusable Matching engine. A specialist can preview Animals, Shapes or Colors at http://localhost:5173/specialist/match-studio. Preview runs locally and creates no learning records.

For the assigned practice test, use the local development database and run these commands from the repository root. Configure the ignored backend environment from the MySQL setup above. Set a synthetic `DEMO_AUTH_PASSWORD` before initializing demo sign-ins.

```powershell
npm.cmd run db:migrate
npm.cmd run db:seed:demo
npm.cmd run db:seed:matching-demo
npm.cmd run db:seed:demo-auth
npm.cmd run dev
```

Sign in with `demo.specialist.one@mindora.invalid` for Preview. Pick a lesson, start, try an answer, replay the instruction, request a hint, pause and resume, then finish or restart.

Sign in with `demo.parent.one@mindora.invalid` for the recorded workflow. Open http://localhost:5173/parent/matching-practice, choose **Juniper Example**, select a lesson, then select **Start activity**. Work through the trials and select **Finish activity**, or select **End activity** to retain the results so far. The adult practice test screen is available in development and test. The seed also prepares the three [sensory demonstrations](docs/architecture/child-learning-experience.md#synthetic-demo-profiles).

[Architecture](docs/architecture/match-studio.md) · [API](docs/api/child-profiles-api.md#match-studio) · [Test report](docs/testing/match-studio-test-report.md)

### Step 09 Personal Media and Interactive Lesson Studio

From **Patient Hub**, open an active child's **Media Studio** to upload, preview, tag and archive personal image or PCM WAV assets. Open **Lesson Studio** to build a Matching activity using system or personal assets, preview it, save the draft, publish a version and assign it. Parents can manage media from the child profile and launch assigned versions in **Child Mode**.

### Sensory Studio and Child Learning Space

Apply pending migrations with `npm.cmd run db:migrate` on Windows. From **Patient Hub**, open an active child's **Sensory Studio**, try the settings in the live Matching preview, then select **Save settings**. A linked parent can also open **Sensory settings** on the child profile. Select **Launch Child Mode** on that profile to open assigned activities. Select **Parent sign-in** to exit and authenticate again.

The existing `npm.cmd run db:seed:matching-demo` command prepares three synthetic learning profiles on the local demo schema. See the [experience guide](docs/architecture/child-learning-experience.md) for themes, MIMO and demo profiles, the [API guide](docs/api/lesson-studio-api.md#sensory-profiles-and-child-mode) for authorization and contracts, and the [test report](docs/testing/child-learning-experience-test-report.md) for automated and manual verification.

Uploads use private backend storage configured through `MEDIA_STORAGE_DIR`, `MEDIA_IMAGE_MAX_BYTES` and `MEDIA_AUDIO_MAX_BYTES`. The database stores metadata and references, and assignments pin the version selected at creation. Use synthetic media in local development.

[Step 09 API](docs/api/lesson-studio-api.md) · [Manual verification and test report](docs/testing/lesson-studio-test-report.md)

### Step 11 Parent Workspace and Learning Journey

Open **Parent Overview** and select a child to see assignments, recent practice, educational activity and authorized specialists. **My Children** and **Specialist Access** use the existing guardian workflow. **Assigned Lessons** opens a published Matching version in restricted Child Mode. **Personal Media**, **Sensory Settings** and **Educational Notes** use the same protected child records as Patient Hub.

Parents and linked Specialists can review the same saved practice sessions in **Learning Journey**. Filter by learning goal, lesson or published version. The chart compares recent terminal sessions of one published version. After another browser records practice, use **Refresh results** or revisit the page.

[API and authorization](docs/api/lesson-studio-api.md#parent-workspace-and-learning-journey) · [Metric definitions](docs/database/learning-metrics.md) · [Demo steps and verification](docs/testing/learning-journey-test-report.md)
