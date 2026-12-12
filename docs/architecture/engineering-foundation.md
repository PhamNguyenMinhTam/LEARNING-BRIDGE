# Engineering foundation

The root npm workspace links the frontend, backend, and shared packages. Root development, build, test, and type-check scripts compile the shared workspace first. Its package exports point to emitted ESM and declarations in `shared/dist`. Restart a running development command after editing shared code so it rebuilds the package. The existing top-level `shared/contracts`, `schemas`, and `types` skeleton directories are retained. Compiled sources live under `shared/src`, where the active contracts are organized in `src/contracts`.

Vite and Express run on separate local ports. The home page's development diagnostic calls the API through the centralized Axios client and checks the response at runtime. The request has a five-second timeout and is canceled when the component unmounts. The health endpoint reports process liveness.

Express is composed in `app.ts` and bound to localhost in `server.ts`. The application factory takes validated environment settings. Helmet sets response headers, CORS advertises the configured frontend origin, and the JSON parser limits payloads to 100 KiB. Request logs include a generated ID, HTTP method, status, and duration. Ajv validates the environment mode and is available for future JSON Schema validation.

The production frontend build requires an explicit API URL. Static hosting needs a history fallback to `index.html` for frontend routes. The production backend requires an explicit frontend origin when `NODE_ENV=production`. Deployment configuration is outside Step 02.

Database implementation starts after Step 03, Database Blueprint & ERD.
