# Local Development

Use **Node.js 24 LTS, version 24.10.0 or later in the 24.x line**, with npm. Use MySQL **8.0.16 or later**. From the repository root, run `npm install` for initial setup or `npm ci` to reproduce the committed lockfile.

Create a local environment file if one does not already exist.

```powershell
if (!(Test-Path -LiteralPath .env)) { Copy-Item .env.example .env }
```

Fill in the values for a dedicated development MySQL account and an existing database. The example values do not provision credentials. Keep the local file private and out of Git. The start scripts load it using Node's built-in environment support; already-exported variables take precedence. [Node.js environment variables](https://nodejs.org/learn/command-line/how-to-read-environment-variables-from-nodejs)

| Variable | Default or requirement |
| --- | --- |
| `NODE_ENV` | `development`; also accepts `test` and `production`. |
| `HOST` | `127.0.0.1`; set explicitly to bind elsewhere. |
| `PORT` | `3000`; integer from 1 to 65535. |
| `DB_HOST` | Required; host of the MySQL server. |
| `DB_PORT` | `3306`; integer from 1 to 65535. |
| `DB_USER` | Required; an existing MySQL account with access to the database. |
| `DB_PASSWORD` | Must be present. An explicitly empty value is allowed in development and test only. |
| `DB_NAME` | Required; an existing database name. |
| `DB_CONNECTION_LIMIT` | `5`; integer from 1 to 1000. A saturated pool rejects new acquisitions immediately. |
| `SESSION_SECRET` | Required; at least 32 bytes. Generate a random value locally and keep it private. |
| `SESSION_MAX_AGE_MINUTES` | `30`; idle timeout, integer from 1 to 1440. |
| `AUTH_LOGIN_MAX_ATTEMPTS` | `10`; requests per source IP per window, integer from 1 to 100. |
| `AUTH_LOGIN_WINDOW_MINUTES` | `15`; integer from 1 to 60. |
| `TRUST_PROXY` | Empty by default. Accepts a single exact IP for a trusted direct reverse proxy. |
| `PDF_UPLOAD_MAX_MIB` | `10`; integer from 1 to 25. |

On PowerShell, generate a random session secret directly into your clipboard and paste it into the local `.env`.

```powershell
node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))" | Set-Clipboard
```

Load the [schema or session migration](../database/README.md) manually. Startup never creates, migrates, or seeds the database. It checks connectivity before it listens. The probe configures its SQL session to UTC and runs `SELECT 1`. Code that relies on session-local timestamps must initialize UTC on checked-out connections. The driver uses UTC for date conversions, initial admin provisioning uses `UTC_TIMESTAMP(6)`, and session expiration uses epoch seconds. MySQL connection attempts have a 2-second connect timeout and the complete probe has a 3-second deadline. The server gives in-flight requests up to 5 seconds to drain before closing remaining HTTP connections, stopping session cleanup, and closing the pool.

```sh
npm run dev
npm start
npm run check
npm test
```

Use `npm run dev` for Node's watch mode or `npm start` for a normal launch. Use `npm.cmd` in PowerShell if policy blocks the npm PowerShell wrapper. Tests use ephemeral local HTTP ports, injected repositories, and an isolated in-memory session store. A configured MySQL account is only needed to run the application or CLI for real.

| Local URL | Behavior |
| --- | --- |
| `http://127.0.0.1:3000/` | Serves the existing home placeholder from `public/`. |
| `http://127.0.0.1:3000/api/health` | Returns 200 when HTTP can respond, with no database query. |
| `http://127.0.0.1:3000/api/ready` | Returns 200 after a successful database connectivity probe or 503 if the probe fails. A 200 response establishes connectivity only. |

### Startup troubleshooting

- **Missing configuration or invalid value.** Check the first reported variable and ensure you run the script from the repository root.
- **Connection refused.** Start MySQL and verify `DB_HOST` and `DB_PORT`.
- **Access denied.** Check the account, password, allowed client host, and privileges on the chosen database. Avoid putting credentials in shell command lines or issue reports.
- **Unknown database.** Correct `DB_NAME` or create and initialize the intended development database manually.
- **Authentication returns 503 while readiness returns 200.** Confirm that the session-table migration has been applied and the runtime account can read and write `auth_sessions`.
- **HTTP address in use.** Pick an available `PORT` or stop the conflicting local process.

### Current limits

See [authentication](authentication.md) for sign-in and initial admin provisioning, the [instructor account API](instructor-account-management.md) for admin operations, and [guide authoring](guide-authoring.md) for drafts and learning requirements. See [PDF storage](file-storage.md) for the multipart limits and the maintenance lock. Subject and lesson administration and frontend sign-in are deferred. The instructor and admin HTML placeholders are public files; authorization for private data belongs in the backend. The API accepts uncompressed JSON bodies up to 32 KiB. Production authentication requires HTTPS. A deployment using remote MySQL must configure TLS with certificate verification before use.
