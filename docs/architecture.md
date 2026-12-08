# Architecture

One Node.js application uses Express and ES modules. Express serves static files from `public/` and mounts the API under `/api`. A MySQL pool supports startup and readiness connectivity checks. Business persistence is planned for later steps.

Frontend pages and page scripts are organized into learner, instructor, admin, and sign-in areas. Shared assets belong in `public/assets/`. These folders describe intended audiences. The backend will enforce authentication, role permissions, ownership, and publication visibility.

Backend routes are organized by business domain. Bridges own learning requirements, coverage mappings, overall gap summaries, study steps, and self-check questions. Resources own metadata and file access. Reviews own decisions and publication transitions. Add supporting layers when domain logic requires them.

Future uploads belong in `storage/uploads/`, outside the static document root. Serving files through the backend allows access checks before any private or unpublished file is returned. The upload directory is ignored apart from its Git marker.
