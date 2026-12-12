# Authentication API

Local base URL is `http://localhost:3000/api/v1/auth`. Requests and responses use JSON. Success responses use `{ "success": true, "data": ..., "error": null }`. Errors set `data` to null and return a safe code and message. `X-Request-Id` correlates requests. Authentication responses use Cache-Control no-store.

| Method and path  | Body                                     | Successful response                                                                                  |
| ---------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| GET /csrf        | —                                        | 200 with `{ csrfToken }` and the browser nonce cookie if absent                                      |
| POST /register   | `{ displayName, email, password, role }` | 201 with `{ user }`                                                                                  |
| POST /login      | `{ email, password }`                    | 200 with `{ user }` and a new session cookie                                                         |
| GET /me          | —                                        | 200 with `{ user }`                                                                                  |
| POST /logout     | —                                        | 200 with `data: null` and a cleared session cookie                                                   |
| POST /logout-all | —                                        | 200 with `data: null` and cleared session cookie. Revokes all sessions for the authenticated account |

The user object contains `id` as a decimal string, `displayName`, `email`, `role`, and `status`. Registration accepts PARENT or SPECIALIST and sets ACTIVE. The server normalizes email and rejects unknown fields. Confirmation is a frontend field. Choose a synthetic 15–128 character password.

| Status | Code                    | Meaning                                                     |
| ------ | ----------------------- | ----------------------------------------------------------- |
| 400    | VALIDATION_ERROR        | Request does not match the supported fields or values       |
| 400    | INVALID_JSON            | Malformed JSON                                              |
| 401    | INVALID_CREDENTIALS     | Generic login failure                                       |
| 401    | AUTHENTICATION_REQUIRED | Session is missing, invalid, expired, revoked or ineligible |
| 403    | CSRF_VALIDATION_FAILED  | Missing or incorrect Origin, nonce or CSRF token on a write |
| 403    | ACCESS_DENIED           | Untrusted bootstrap origin or denied authorization          |
| 409    | EMAIL_UNAVAILABLE       | Email conflicts with an existing account                    |
| 429    | RATE_LIMIT_EXCEEDED     | Retry after the response's Retry-After interval             |
| 503    | DATABASE_UNAVAILABLE    | The database or authentication service is unavailable       |
| 500    | INTERNAL_ERROR          | Unexpected service failure                                  |

## Postman walkthrough

1. Select `localhost` consistently for the base address and enable the cookie jar. Set `Origin: http://localhost:5173` on writes and `Content-Type: application/json` for registration and login.
2. Before each POST, send `GET /csrf` and set the POST's `X-CSRF-Token` to `data.csrfToken`. Keep both requests in the same cookie jar. If using an environment variable, set it at runtime and avoid exporting it. A Postman test script can use `pm.environment.set("csrfToken", pm.response.json().data.csrfToken)`.
3. Send `POST /register` with `{"displayName":"Taylor Example","email":"taylor.step05@mindora.invalid","password":"{{demoPassword}}","role":"PARENT"}`. Supply the synthetic password in a local Postman value and choose a unique address if the example was previously registered. Expect 201 and a PARENT user.
4. Send `POST /login` with the same email and password. Expect 200 and a session cookie. Use `GET /me` to verify authenticated access.
5. Refresh CSRF, send `POST /logout`, then use `GET /me` to confirm 401. Refresh CSRF again and repeat logout to confirm a second 200.
6. After enabling demo authentication, log in as `demo.specialist.one@mindora.invalid` and verify `GET /me` returns SPECIALIST. Verify workspace separation in the browser by opening `/parent` while signed in as this specialist. Backend role checks are exercised by the isolated Supertest router.
7. For logout-all, sign into one account in two independent cookie jars, then call `POST /logout-all` from one. Both subsequent `GET /me` requests should return 401.
8. Verify 400 for ADMIN registration, 401 for incorrect credentials, 409 for the duplicate address, and 403 for a missing CSRF header or untrusted Origin.
