# Learner feedback and admin handling

## Submit feedback

`POST /api/public/bridges/:guideId/feedback` accepts an `application/json` body of up to 16 KiB. It is available without a session or CSRF token. A signed-in caller uses the same anonymous submission path.

```json
{
  "category": "unclear_instruction",
  "resourceId": "12",
  "message": "The reading instruction does not identify the section."
}
```

Categories are `broken_link`, `unclear_instruction`, `missing_content`, and `other`. The message is plain text and must contain 1–1,000 Unicode code points after trimming. Omit `resourceId` or send null for guide-level feedback. A resource ID must belong to the guide. IDs are exact positive BIGINT strings. Unknown fields are rejected. A successful submission returns HTTP 201 with `{ "success": true, "data": { "accepted": true } }`.

The transaction locks the guide and checks its current publication state before inserting an open report. Missing and unpublished guides return the same 404, as do missing or mismatched resources. Reports remain available to admins after visibility changes. Feedback submission leaves academic content and lifecycle history untouched.

## Admin endpoints

| Route | Contract |
| --- | --- |
| GET `/api/feedback` | Defaults to `status=open`. Supports `status=open\|resolved`, `category`, `guideId`, `resourceId`, `page`, and `pageSize`. |
| GET `/api/feedback/:feedbackId` | Returns one report or 404. |
| PATCH `/api/feedback/:feedbackId/status` | Accepts only `{"status":"resolved"}`. Requires session CSRF. |

Only active admins can use these endpoints. List results sort by creation time and numeric ID, newest first. The default page size is 20, capped at 100, and the page number is bounded at 1,000,000. List totals and rows share a database snapshot. Each response uses `Cache-Control: no-store`.

Admin results include the report ID, category, message, status, creation and resolution times, the guide ID/title/current status, optional resource ID/title, and the resolver display name. Resolving an already resolved report returns success and preserves its first resolver and timestamp. Resolution records completion of admin handling. It does not change the guide or resource. Reopening and deletion are outside Step 8.3. Any resource referenced by feedback remains protected from deletion with `409 RESOURCE_IN_USE`, even after the feedback is resolved.

## Abuse controls and privacy

CORS remains disabled. The server rejects requests marked cross-site by `Sec-Fetch-Site`. When `Origin` is present, it must exactly match `FEEDBACK_APP_ORIGIN` (scheme, hostname, and optional nondefault port, without a trailing slash). Configure the actual public origin for browser submissions. When this setting is omitted, requests with an Origin are rejected. Requests without Origin are accepted unless explicitly marked cross-site. Origin checks do not prevent automated clients.

The default window is 60 seconds, with at most 5 requests per client network and 60 overall per process. Configure `FEEDBACK_WINDOW_SECONDS`, `FEEDBACK_CLIENT_LIMIT`, and `FEEDBACK_GLOBAL_LIMIT`. These limits include requests with invalid bodies that pass the origin check. Limited requests return 429.

The per-client key uses a process-secret HMAC of the request IP or IPv6 subnet after applying the existing trusted-proxy configuration. The key is transient in memory. Restarting resets limits and multiple instances have independent limits. The service does not store the IP, session identifier, user agent, or learner account association with feedback. This still involves transient IP processing and is not an absolute anonymity guarantee. Feedback messages are private to admins. Treat them as text when displayed and avoid entering personal information.
