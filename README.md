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

Step 04 implements the Phase 1 Database Blueprint v1.0 on MySQL 8.4 with explicit migrations, synthetic seeds, and a database readiness endpoint. Step 05 adds real account registration, login, persistent cookie sessions, role-protected workspaces and child-access policy checks. Child Learning Mode launches and child profile management are deferred.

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
