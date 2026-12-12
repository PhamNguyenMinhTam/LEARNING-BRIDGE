# API response contract

The shared package exports `ApiSuccess<T>`, `ApiError`, and the discriminated union `ApiResponse<T>`. Narrow on `success` to access either `data` or `error`. `HealthResponse` uses the same union.

`GET /api/v1/health` returns HTTP 200.

```json
{
  "success": true,
  "data": { "service": "MINDORA API", "status": "ok" },
  "error": null
}
```

An unknown endpoint returns HTTP 404.

```json
{
  "success": false,
  "data": null,
  "error": { "code": "NOT_FOUND", "message": "Endpoint not found." }
}
```

| HTTP status | Error code          |
| ----------- | ------------------- |
| 400         | `INVALID_JSON`      |
| 404         | `NOT_FOUND`         |
| 413         | `PAYLOAD_TOO_LARGE` |
| 415         | `UNSUPPORTED_BODY`  |
| 500         | `INTERNAL_ERROR`    |

Use stable codes for client decisions and messages for display. Each response carries an `X-Request-Id` for server log correlation.
