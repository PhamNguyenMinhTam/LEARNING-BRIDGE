# Pilot Plan

## Scope and evaluation

Prepare about 5–8 published guides in one subject at one organization. Give learners a lesson scenario where the primary material is unavailable. Ask each learner to choose a resource for a stated learning requirement, point to the exact study location, and explain one gap that remains. Ask what was confusing and whether the reading instructions were usable. Ask instructors to record time spent authoring a guide and maintaining its resources after review.

Report task completion and observed difficulties alongside instructor preparation and maintenance effort. Clicks can describe navigation and provide no measure of learning on their own.

## Planning assumptions to validate

| Item | Proposed starting point |
| --- | --- |
| Recruitment | 1–2 instructors and 10–20 learners, depending on availability. |
| Task success | At least 75% of learners who attempt the walkthrough correctly identify the resource, study location, and unresolved gap. Treat the result as a signal from a small sample. |
| Instructor effort | Measure authoring and maintenance separately. Use the first guides to establish a baseline before setting an effort threshold. |
| File limit | Configurable PDF maximum, proposed default of 10 MiB. Validate against actual pilot files. |
| Optional event collection | Consider `guide_view` and `resource_open` only if observation and feedback leave a specific question unanswered. |

Recruitment and thresholds are planning assumptions, not validated facts. Confirm the task and scoring rubric before recruitment.

## Data handling

The [pilot measurement API](pilot-measurement.md) is opt-in and has no frontend instrumentation. The operator must decide on retention and export handling before enabling it for a real pilot. Phase 1 uses no third-party analytics and collects no names, emails, IP addresses, or device fingerprints as product analytics. Hosting and server logs may independently contain IP addresses. If cross-session evaluation is needed, use voluntary participant codes. Keep learner feedback private to admins. See the [feedback and pilot rules](business-rules.md#feedback-and-pilot-data).
