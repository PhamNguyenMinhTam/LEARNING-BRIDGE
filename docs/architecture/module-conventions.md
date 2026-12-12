# Module conventions

The backend is a modular monolith. Mount each implemented domain router under `/api/v1`. A domain can introduce routes for HTTP endpoints, controllers for HTTP input and output, services for business rules, repositories for persistence, schemas for input validation, and types for internal contracts. Add these files as the corresponding behavior is implemented. Keep authorization enforcement in the backend. Frontend routing currently provides workspace placeholders.

Frontend pages compose feature modules within route layouts. Modules own domain-specific UI and interactions. Reusable UI stays domain-independent. Route API calls through the services layer and keep shared contracts independent of React. Game engines will take lesson content as input, with animation separate from the rules that determine correctness.

Child Learning Mode belongs to a dedicated child layout with its own navigation surface. Phase 1 account roles are Specialist, Parent, and System Administrator. Keep future sound, motion, and mascot preferences in the presentation layer so they can be controlled independently of lesson and game rules.
