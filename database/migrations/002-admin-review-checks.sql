-- Apply once to an existing Phase 1 database before deploying Step 7.2.
-- NULL preserves unknown confirmations on preexisting approval records.
ALTER TABLE guide_lifecycle_events ADD COLUMN admin_review_checks JSON NULL AFTER subject_reviewer;