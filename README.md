# MINDORA

**An Expert-Guided Personalized Multisensory Learning Platform for Autistic Children**

_Every mind, its own way to learn._

## Overview

MINDORA is an educational web platform designed to help specialists and parents shape learning experiences around each autistic child's goals, sensory preferences, and support needs. Its scope is education, accessibility, and human–computer interaction. Medical diagnosis and treatment are outside the project scope.

## Problem statement

A fixed lesson can limit participation when its content, sensory intensity, or level of prompting does not fit a learner's needs. Specialists and parents need a shared way to adapt those settings independently and use observations from learning sessions to guide future activities.

## User roles

| Role                 | Planned responsibilities                                                                              |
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

Step 02 provides the runnable engineering foundation, workspace placeholders, and a process health check. Step 03 documents the Phase 1 Database Blueprint v1.0 for implementation in Step 04.

## Technical stack

- Frontend · React, TypeScript, Vite, React Router, Tailwind CSS 4, and Axios.
- Backend · Node.js, Express, TypeScript, dotenv, CORS, Helmet, and Ajv.
- Tooling · npm Workspaces, ESLint, Prettier, concurrently, Vitest, and Supertest.

## Repository structure

| Path                 | Purpose                                                                                  |
| -------------------- | ---------------------------------------------------------------------------------------- |
| `frontend/`          | Vite app, workspace routes, UI, feature boundaries, services, styles, and public assets. |
| `backend/`           | Express API, middleware, config, tests, and modular monolith boundaries.                 |
| `shared/`            | Shared package for API contracts and runtime utilities. Sources are under `shared/src`.  |
| `database/`          | Reserved for Step 04 migrations and seed fixtures.                                       |
| `docs/`              | Architecture, API, design system, database, research, and testing notes.                 |
| `tests/`, `scripts/` | Space for future cross-workspace tests and repository tooling.                           |

## Local development

Use Node.js 22.12 or newer within Node 22, or Node.js 24, and npm 10 or newer. Run these commands from the repository root.

```sh
npm install
npm run dev
```

Development defaults start the frontend at http://localhost:5173 and the backend at http://localhost:3000. The landing page shows the actual result of its request to `GET http://localhost:3000/api/v1/health`. The example files in each workspace document supported environment variables. Copy each example to `.env` in its workspace to customize the settings. In PowerShell, use `Copy-Item frontend/.env.example frontend/.env` and `Copy-Item backend/.env.example backend/.env`.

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
- [API response contract](docs/api/response-contract.md)
- [Design tokens](docs/design-system/design-tokens.md)

## Phase 1 objectives

- Establish specialist and parent workspaces and a dedicated Child Learning Mode, with child-level record authorization, guardian consent, and protected media access.
- Let specialists create and assign personalized lessons using media, interactive storybooks, and the Matching, Sorting, and Listening game engines.
- Support independent learning, sensory, and support personalization. Design controls for reduced motion, sensory preferences, and alternative input methods, and provide a dedicated Focus Mode.
- Build the first MIMO companion around a finite state machine.
- Record sessions for the Learning Journey and surface relevant updates in the Activity Inbox. Use synthetic data for development and testing.
