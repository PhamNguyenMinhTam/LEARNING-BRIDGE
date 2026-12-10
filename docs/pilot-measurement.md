# Pilot measurement API

Collection is disabled by default. Set `PILOT_EVENTS_ENABLED=true` to enable it. The only accepted flag values are `true` and `false`. Disabled submissions return HTTP 503 with `PILOT_COLLECTION_DISABLED`. Admin reports can still read existing aggregates.

## Explicit event submission

`POST /api/public/pilot-events` accepts JSON up to 2 KiB. It has no login, session, or CSRF requirement. An example request is `{"eventType":"guide_view","guideId":"12","resourceId":null}`.

| Event type | Meaning | Resource |
| --- | --- | --- |
| `guide_view` | A client reports it displayed a published guide's detail. | Omit `resourceId` or send null. |
| `resource_open` | A client reports an intention to open a resource. | Required and must belong to the published guide. |

IDs are positive BIGINT strings. Unknown fields, including identity fields and client timestamps, are rejected. Missing or nonpublic guides and mismatched resources return 404. The transaction checks current publication, inserts with a server UTC timestamp and returns HTTP 201 with `{"success":true,"data":{"accepted":true}}`. Reports already recorded survive hiding or revision. A resource referenced by a reported open remains protected from deletion with `409 RESOURCE_IN_USE`.

These counts measure client reports. Repeated activity, retries and scripts can increase the totals. The counts do not establish human activity, unique learners, successful downloads, external page loads, completion, or learning effectiveness. No existing GET or PDF route records events. Frontend integration is deferred.

## Admin reports

`GET /api/pilot/summary` and `GET /api/pilot/export.csv` require an active admin session and use `Cache-Control: no-store`.

Both accept `from` and `to` in UTC `YYYY-MM-DD`, plus optional `guideId` and `eventType`. The SQL interval starts at midnight on `from` and ends just before midnight on the day after `to`. The maximum range is 90 days inclusive. By default, `to` is today in UTC and `from` is 29 days before `to`. Invalid dates, inverted ranges, and unknown filters return 400.

The summary reports applied filters, UTC timezone, `unit: "reported_events"`, totals and daily counts for each event type, including zero-count days. Per-guide and per-resource breakdowns each include rows and pagination metadata. The same `page` and `pageSize` apply to both breakdowns. Defaults are page 1 and 20 rows, with a maximum page size of 100 and page number of 1,000,000. Guides sort by numeric guide ID and resources by numeric guide then resource ID. The snapshot totals cover all matching events, including events on guides that are now private.

The UTF-8 CSV groups by UTC date, event type, guide and optional resource. It includes current guide and resource titles and event counts. The export uses a fixed attachment filename and protects titles that could be interpreted as spreadsheet formulas. It returns HTTP 422 with `PILOT_EXPORT_TOO_LARGE` if the result exceeds 2,000 aggregate rows or 2 MiB. Narrow the filters to export that data.

## Abuse controls, privacy, and retention

The route rejects cross-site browser submissions. An Origin header must exactly match `PILOT_APP_ORIGIN`, which defaults to the configured `FEEDBACK_APP_ORIGIN` when omitted. With neither origin configured, only requests without an Origin header and without a cross-site marker are accepted. CORS remains disabled.

The defaults are 30 submissions per client network and 300 overall per process in a 60-second window. Configure `PILOT_WINDOW_SECONDS`, `PILOT_CLIENT_LIMIT`, and `PILOT_GLOBAL_LIMIT`. The server uses a process-secret HMAC of the request IP or IPv6 subnet in memory, applying the existing trusted-proxy settings. This transient processing does not identify learners in stored events. The API creates no tracking cookie or learner identifier. Origin checks and rate limits reduce abuse without validating human activity. Limits reset on process restart, and multi-instance deployments need shared limit enforcement.

Before enabling a real pilot, the operator must decide the retention period, export handling and deletion process. This step adds no automated retention or cleanup.
