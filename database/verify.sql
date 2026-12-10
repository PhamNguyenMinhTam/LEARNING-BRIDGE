-- Read-only database inspection. Session settings do not modify stored data.
SET time_zone = '+00:00';
SET @inspect_guide_id = 1;

-- Inventory, including drafts without a selected lesson.
SELECT s.title AS subject, l.title AS lesson, g.id AS guide_id, g.title, g.status, g.updated_at
FROM guides AS g
LEFT JOIN lessons AS l ON l.id = g.lesson_id
LEFT JOIN subjects AS s ON s.id = l.subject_id
ORDER BY s.title, l.title, g.id;

-- Public guide listing. Use the same state predicate for public content and files.
SELECT g.id, g.title, s.title AS subject, l.title AS lesson, u.display_name AS author, g.updated_at
FROM guides AS g
JOIN lessons AS l ON l.id = g.lesson_id
JOIN subjects AS s ON s.id = l.subject_id
JOIN users AS u ON u.id = g.owner_id
WHERE g.status = 'published'
ORDER BY g.id;

SELECT id AS requirement_id, position, description
FROM learning_requirements
WHERE guide_id = @inspect_guide_id
ORDER BY position;

SELECT id AS resource_id, title, resource_type, resource_role, attribution, rights_declaration
FROM resources
WHERE guide_id = @inspect_guide_id
ORDER BY id;

-- Null assessed_level means there is no mapping. 'unmapped' is a display label only.
SELECT lr.id AS requirement_id, r.id AS resource_id, r.title AS resource_title,
       m.coverage_level AS assessed_level, COALESCE(m.coverage_level, 'unmapped') AS display_level,
       m.reading_location, m.explanation
FROM learning_requirements AS lr
JOIN resources AS r ON r.guide_id = lr.guide_id
LEFT JOIN coverage_mappings AS m
    ON m.guide_id = lr.guide_id AND m.requirement_id = lr.id AND m.resource_id = r.id
WHERE lr.guide_id = @inspect_guide_id
ORDER BY lr.position, r.id;

SELECT lr.id AS requirement_id, lr.overall_assessment, lr.gap_status, lr.unresolved_gap,
       r.title AS supplement
FROM learning_requirements AS lr
LEFT JOIN resources AS r ON r.guide_id = lr.guide_id AND r.id = lr.supplement_resource_id
WHERE lr.guide_id = @inspect_guide_id
ORDER BY lr.position;

SELECT st.position, r.title AS resource, st.reading_instruction, st.purpose, st.prerequisite_note
FROM study_steps AS st
JOIN resources AS r ON r.guide_id = st.guide_id AND r.id = st.resource_id
WHERE st.guide_id = @inspect_guide_id
ORDER BY st.position;

SELECT q.id AS question_id, q.requirement_id, q.position AS question_order, q.prompt,
       o.position AS option_order, o.option_text, o.is_correct, q.explanation
FROM self_check_questions AS q
LEFT JOIN self_check_options AS o ON o.question_id = q.id
WHERE q.guide_id = @inspect_guide_id
ORDER BY q.position, o.position;

-- Incomplete question shapes are valid while drafting.
SELECT q.guide_id, q.id AS question_id, COUNT(o.id) AS option_count,
       COALESCE(SUM(o.is_correct), 0) AS correct_count,
       COUNT(DISTINCT CAST(TRIM(o.option_text) AS BINARY)) AS distinct_options
FROM self_check_questions AS q
LEFT JOIN self_check_options AS o ON o.question_id = q.id
GROUP BY q.guide_id, q.id
HAVING option_count < 2 OR correct_count <> 1 OR distinct_options <> option_count
ORDER BY q.guide_id, q.id;

-- Relational completeness only. Fixtures can pass these checks without being publishable.
-- Actual availability, correctness, rights and authorization require application/review checks.
WITH issues AS (
    SELECT g.id AS guide_id, 'missing guide basics or bibliography' AS issue
    FROM guides AS g
    WHERE g.lesson_id IS NULL OR NULLIF(TRIM(g.audience), '') IS NULL
       OR NULLIF(TRIM(g.prior_knowledge), '') IS NULL OR NULLIF(TRIM(g.scope_note), '') IS NULL
       OR NULLIF(TRIM(g.primary_title), '') IS NULL OR NULLIF(TRIM(g.primary_section), '') IS NULL
    UNION ALL
    SELECT g.id, 'no learning requirement' FROM guides AS g
    WHERE NOT EXISTS (SELECT 1 FROM learning_requirements AS lr WHERE lr.guide_id = g.id)
    UNION ALL
    SELECT lr.guide_id, 'missing or inconsistent overall gap summary'
    FROM learning_requirements AS lr
    WHERE NULLIF(TRIM(lr.overall_assessment), '') IS NULL OR lr.gap_status IS NULL
       OR (lr.gap_status = 'unresolved' AND NULLIF(TRIM(lr.unresolved_gap), '') IS NULL)
       OR (lr.gap_status = 'none' AND NULLIF(TRIM(lr.unresolved_gap), '') IS NOT NULL)
    UNION ALL
    SELECT g.id, 'no resource with locator and declared metadata' FROM guides AS g
    WHERE NOT EXISTS (
        SELECT 1 FROM resources AS r WHERE r.guide_id = g.id
          AND (r.external_url IS NOT NULL OR r.storage_key IS NOT NULL)
          AND NULLIF(TRIM(r.description), '') IS NOT NULL
          AND NULLIF(TRIM(r.attribution), '') IS NOT NULL
          AND NULLIF(TRIM(r.rights_declaration), '') IS NOT NULL
    )
    UNION ALL
    SELECT g.id, 'no positive coverage mapping' FROM guides AS g
    WHERE NOT EXISTS (
        SELECT 1 FROM coverage_mappings AS m
        WHERE m.guide_id = g.id AND m.coverage_level IN ('covered', 'partial')
    )
    UNION ALL
    SELECT g.id, 'no study step' FROM guides AS g
    WHERE NOT EXISTS (SELECT 1 FROM study_steps AS st WHERE st.guide_id = g.id)
    UNION ALL
    SELECT st.guide_id, 'study step resource lacks declared metadata, locator or positive mapping'
    FROM study_steps AS st
    JOIN resources AS r ON r.guide_id = st.guide_id AND r.id = st.resource_id
    WHERE (r.external_url IS NULL AND r.storage_key IS NULL)
       OR NULLIF(TRIM(r.description), '') IS NULL OR NULLIF(TRIM(r.attribution), '') IS NULL
       OR NULLIF(TRIM(r.rights_declaration), '') IS NULL OR NOT EXISTS (
           SELECT 1 FROM coverage_mappings AS m
           WHERE m.guide_id = st.guide_id AND m.resource_id = st.resource_id
             AND m.coverage_level IN ('covered', 'partial')
       )
    UNION ALL
    SELECT g.id, 'no self-check question' FROM guides AS g
    WHERE NOT EXISTS (SELECT 1 FROM self_check_questions AS q WHERE q.guide_id = g.id)
    UNION ALL
    SELECT q.guide_id, 'self-check missing explanation or valid options'
    FROM self_check_questions AS q
    LEFT JOIN self_check_options AS o ON o.question_id = q.id
    GROUP BY q.id, q.guide_id, q.explanation
    HAVING NULLIF(TRIM(q.explanation), '') IS NULL OR COUNT(o.id) < 2
        OR COALESCE(SUM(o.is_correct), 0) <> 1
        OR COUNT(DISTINCT CAST(TRIM(o.option_text) AS BINARY)) <> COUNT(o.id)
)
SELECT g.id AS guide_id, g.status, issues.issue, COUNT(*) AS occurrences
FROM issues JOIN guides AS g ON g.id = issues.guide_id
GROUP BY g.id, g.status, issues.issue
ORDER BY g.id, issues.issue;

SELECT e.guide_id, e.action, e.previous_status, e.next_status, u.display_name AS actor,
       e.reason, e.subject_review_performed, e.subject_reviewer, e.admin_review_checks, e.occurred_at
FROM guide_lifecycle_events AS e JOIN users AS u ON u.id = e.actor_id
ORDER BY e.guide_id, e.occurred_at, e.id;

SELECT id, guide_id, resource_id, category, message, created_at
FROM feedback
WHERE status = 'open'
ORDER BY created_at, id;

SELECT guide_id, event_type, COUNT(*) AS event_count
FROM pilot_events
GROUP BY guide_id, event_type
ORDER BY guide_id, event_type;
