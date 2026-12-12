# Authentication architecture

MINDORA uses opaque server-side sessions. Each login generates 32 random bytes and sends the base64url credential only in an HttpOnly cookie. MySQL stores the SHA-256 digest in the existing `auth_sessions` table. Every authenticated request checks the current account, revocation, and both expiration limits. The API returns a small user projection with decimal string IDs.

## Account and password lifecycle

Public registration creates ACTIVE Parent and Specialist accounts. The Specialist role is an application account type. Professional credential verification is outside this release. ADMIN provisioning is operational. The schema supports ACTIVE, DISABLED, and ERASED. Only ACTIVE accounts can sign in or use sessions. Future account disable and erasure commands must lock the account, change status, and call `revokeUserSessions` within the same transaction. Re-enabling an account must preserve prior revocations.

Passwords accept 15–128 Unicode characters on registration without trimming or composition rules. The Node Argon2 library uses Argon2id v19 with a fresh 16-byte salt, 19 MiB memory, two passes, one lane and a 32-byte result. Login runs Argon2 for unknown accounts with a dummy verifier. Generic credential failures cover missing, disabled, and mismatched accounts. Registration reports an email conflict and therefore reveals availability of the submitted address.

## Session lifecycle and cleanup

Session activity is stored in `last_active_at` from migration 010. Defaults are 1,800 seconds idle and 43,200 seconds absolute from login. Valid authentication advances last activity without changing the absolute deadline or cookie expiry. A new login rotates the current browser credential. Other browser sessions continue until individually revoked, expired, or invalidated by logout-all. Successful registration, login and revocation write redacted SECURITY events to `activity_events` in the same transaction. These events have no inbox recipients. Failed credentials receive generic responses and count toward abuse limits. Persistent failed-attempt aggregation and privileged audit views are deferred.

Schedule bounded cleanup through a database maintenance account. Use the deployed idle interval in seconds and repeat the batch until fewer than 1,000 rows are affected. Run during routine maintenance and monitor the backlog. The example uses the default idle interval and retains revoked rows until their absolute expires_at deadline. Expiration is enforced on requests independently of cleanup. Revoke existing sessions before increasing the idle interval if previously timed-out rows may still exist. Apply timeout settings consistently across instances.

```sql
DELETE FROM auth_sessions
WHERE expires_at <= CURRENT_TIMESTAMP(6)
   OR last_active_at <= TIMESTAMPADD(SECOND, -1800, CURRENT_TIMESTAMP(6))
ORDER BY id
LIMIT 1000;
```

## Cookies, origins and abuse controls

Both session and CSRF nonce cookies are host-only, HttpOnly, SameSite=Strict and Path=/. The HTTP localhost defaults omit Secure. An HTTPS frontend origin enables Secure cookies. Production requires an HTTPS frontend origin, Secure `__Host-` cookies and an explicitly configured 32-byte random `AUTH_CSRF_SECRET` encoded as 64 hex characters. Generate it with Node using `node -p "require('node:crypto').randomBytes(32).toString('hex')"` and store it in deployment secret configuration. Instances serving the same deployment must share the key. A random per-process key is used only in local development and tests when no key is configured. Terminate HTTPS in front of the backend and keep frontend and API same-site. Local development uses `http://localhost:5173` and `http://localhost:3000/api/v1`.

`GET /auth/csrf` issues or reads a browser nonce and returns an HMAC bound to that nonce and the current session cookie, if present. The client sends it in `X-CSRF-Token` for writes. Unsafe methods under `/api/v1` must have both the exact trusted Origin and the matching token. Bootstrap allows same-origin GETs with an omitted Origin and rejects a supplied untrusted Origin. The bootstrap token has no authentication authority. Rotation and logout change its session binding. Axios refreshes it before unsafe requests, uses credentials and keeps tokens out of browser storage. CORS emits permission headers only for the configured origin.

Limits per fixed 60-second window are 60 CSRF requests per client IP, 30 login requests per IP, 20 login requests per normalized account address and 10 registration requests per IP. Limits return 429 and Retry-After. Counters are bounded and process-local. Multi-instance deployments need shared or gateway enforcement. Express forwarding-header trust remains off. Behind a reverse proxy, per-IP limits may group requests by the proxy address until a reviewed proxy configuration is added.

Password recovery, email ownership checks, multi-factor authentication, and external providers are deferred.
