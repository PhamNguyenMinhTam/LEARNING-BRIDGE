# Step 4.1 Authentication

Express uses signed cookies containing an opaque session identifier. The MySQL `auth_sessions` table holds the session's user ID, CSRF token, and cookie metadata. It stores no passwords, hashes, roles, or user profiles. The store shares the existing MySQL pool, never creates tables, and refreshes expiration on activity. The server periodically removes expired rows and stops cleanup before closing the pool.

## Endpoints

All authentication responses use `Cache-Control: no-store`. Success uses `{ "success": true, "data": { ... } }` and errors use the project's `error.code` and `error.message` envelope.

| Request | Result |
| --- | --- |
| `GET /api/auth/csrf` | Returns `data.csrfToken`. Creates an anonymous session when needed. |
| `POST /api/auth/login` | Accepts `{"loginName":"<login name>","password":"<password>"}` and the `X-CSRF-Token` header. On success, regenerates the session and returns `data.user` and a new `data.csrfToken`. |
| `GET /api/auth/me` | Returns `data.user`, for example `{"id":"42","displayName":"Example instructor","role":"instructor"}`. Rechecks the account against MySQL on every call and returns 401 for missing, inactive or unsupported accounts. |
| `POST /api/auth/logout` | Requires `X-CSRF-Token`, deletes the session, and clears the cookie. Returns `{"success":true,"data":{"status":"signed_out"}}` after successful destruction. |

The schema uses `users.login_name`, so login uses `loginName` rather than email. Login and provisioning accept up to 120 input characters, trim surrounding whitespace, require an ASCII letter or digit first and only ASCII letters, digits, periods, underscores, or hyphens after it, and store or query the lowercase form. Passwords must be nonempty and at most 1,024 UTF-8 bytes. Verification preserves whitespace and Unicode as entered. The new-password policy applies only to provisioning.

Invalid input returns 400, invalid CSRF returns 403, and failed credential checks return the same 401 regardless of account existence, password match, account activity, role, or stored hash validity. Rate limiting returns 429. Database and session-store failures return 503 with a generic message. Infrastructure failures do not become false invalid-credential responses.

## Session and CSRF sequence

1. Fetch `/api/auth/csrf` using the same origin and retain its token in memory. Allow the browser to accept the HTTP-only cookie.
2. Send the token in `X-CSRF-Token` with the login POST. Accept the new cookie and replace the old token with the login response token.
3. Use `/api/auth/me` to restore user state. If the token is missing, obtain it again from `/api/auth/csrf` using the current session.
4. Send the current token in the logout POST and clear client sign-in state after success. Start a fresh CSRF session for a subsequent login.

CSRF tokens are bound to their session and compared in constant time. Keep tokens out of URLs, logs, and persistent client storage. The cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` in production, with a sliding idle lifetime matching the session store. Production authentication requires HTTPS. When TLS terminates at a proxy, configure `TRUST_PROXY` with the exact IP of the trusted direct proxy. Restrict direct access and configure the proxy to replace untrusted forwarding headers. Leave proxy trust unset otherwise. Keep dependency debug logging for sessions and the MySQL driver disabled in deployments.

## Abuse protection and password storage

Login defaults to 10 requests per source IP in 15 minutes. CSRF issuance is limited to 60 requests per IP in 15 minutes. The limiter holds only IP-derived keys and counters in memory. It resets on restart, does not coordinate across instances, and provides no permanent account lockout.

New hashes use asynchronous scrypt with a 16-byte random salt, 32-byte derived key, `N=32768`, `r=8`, `p=3`, and a 64 MiB per-call ceiling. The versioned format accepts only those known parameters and valid lengths. Missing or malformed hashes use bounded dummy verification. [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

## Setup and initial admin

1. Populate the session and MySQL variables in the local `.env` following [local development](local-development.md).
2. Use the current schema for a new database. For an existing Phase 1 database, [apply the session migration manually](../database/README.md#existing-phase-1-databases). The MySQL app account needs read/write access to `auth_sessions`.
3. From a trusted interactive terminal run `npm run admin:create`. Enter a login name, display name, and password, then confirm the password. Input does not echo. Use at least 15 characters and no more than 1,024 UTF-8 bytes.

Provisioning refuses an existing admin, including inactive admins, or a login name already held by another user. It never upgrades, reactivates, or overwrites an account. The development seed includes a disabled demonstration admin, so use a fresh, unseeded development database to provision an initial admin. Recovery for an existing admin is separate.

The subsequent [instructor account API](instructor-account-management.md) uses these same sessions and CSRF tokens. Guide authoring and frontend sign-in integration remain future work.
