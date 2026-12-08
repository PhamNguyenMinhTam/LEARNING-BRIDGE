-- DEVELOPMENT ONLY. Apply once to a fresh Phase 1 schema.
-- All identities, URLs and file metadata are fixtures. Neither PDF exists.
-- Both users are disabled; lifecycle rows simulate actions, including approval,
-- and intentionally bypass future account, readiness and file checks.
-- The published row is solely for querying public visibility. It is not pilot content.
SET time_zone = '+00:00';
START TRANSACTION;

INSERT INTO users
    (id, login_name, display_name, password_hash, role, is_active, created_at)
VALUES
    (1, 'fixture-instructor', 'Demo instructor', 'DEMO-NOT-A-HASH', 'instructor', 0, '2026-12-08 00:00:00'),
    (2, 'fixture-admin', 'Demo admin', 'DEMO-NOT-A-HASH', 'admin', 0, '2026-12-08 00:00:00');

INSERT INTO subjects
    (id, title)
VALUES
    (1, 'Introduction to C++ Programming');

INSERT INTO lessons
    (id, subject_id, title)
VALUES
    (1, 1, 'Pointer Basics'),
    (2, 1, 'Functions and Parameters'),
    (3, 1, 'Variables and Assignment');

INSERT INTO guides
    (id, owner_id, lesson_id, title, audience, prior_knowledge, scope_note, primary_title, primary_creator, primary_edition, primary_section, status, created_at, updated_at)
VALUES
    (1, 1, 1, 'Read and change values through C++ pointers', 'First-year beginners', 'Declare and initialize an int; recognize the end of a local block.', 'Live local int objects, simple dereferencing, and null recognition in C++11 or later.', 'Unassigned primary course material (unverified fixture)', 'Unknown', 'Unknown', 'Pointer basics (planned topic)', 'draft', '2026-12-08 00:00:00', '2026-12-08 00:00:00'),
    (2, 1, NULL, 'Untitled lesson working draft', NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'draft', '2026-12-08 00:00:00', '2026-12-08 00:00:00'),
    (3, 1, 2, 'Trace a parameter passed by value (review fixture)', 'First-year beginners', 'Initialize an int and read a function call.', 'Passing an int by value only.', 'Unassigned primary course material (fixture)', 'Unknown', 'Unknown', 'Functions and value parameters (fixture section)', 'pending_review', '2026-12-08 00:00:00', '2026-12-08 01:00:00'),
    (4, 1, 3, 'Trace integer assignments (public query fixture)', 'First-year beginners', 'No prior knowledge required.', 'Simple int assignment; synthetic public-query data only.', 'Unassigned primary course material (fixture)', 'Unknown', 'Unknown', 'Integer assignment (fixture section)', 'published', '2026-12-08 00:00:00', '2026-12-08 02:00:00');

INSERT INTO resources
    (id, guide_id, title, description, attribution, rights_declaration, language_note, resource_role, resource_type, external_url, storage_key, original_filename, media_type, file_size_bytes)
VALUES
    (1, 1, 'Pointer concepts handout', 'Planned concept handout on addresses and dereferencing.', 'Demo instructor; planned original work.', 'Fixture declaration only. Confirm rights before any real upload.', 'English', 'main_alternative', 'uploaded_pdf', NULL, 'fixtures/pointer-concepts.pdf', 'pointer-concepts.pdf', 'application/pdf', 1024),
    (2, 1, 'Pointer introductory reading', 'Target reading on initialization and dereferencing.', 'Actual external creator unknown.', 'Fixture URL and declaration only. Verify actual attribution and rights.', 'English', 'main_alternative', 'external_url', 'https://example.org/fixtures/pointers', NULL, NULL, NULL, NULL),
    (3, 1, 'Pointer tracing exercise', 'Planned tracing of writes and null checks.', 'Demo instructor; planned original work.', 'Fixture declaration only. Confirm rights before any real upload.', 'English', 'supplementary', 'uploaded_pdf', NULL, 'fixtures/pointer-tracing-exercise.pdf', 'pointer-tracing-exercise.pdf', 'application/pdf', 2048),
    (4, 3, 'Pass-by-value reading fixture', 'Synthetic section on assigning to a copied parameter.', 'Demo instructor; synthetic source for relational tests.', 'Synthetic fixture declaration, no live use.', 'English', 'main_alternative', 'external_url', 'https://example.org/fixtures/pass-by-value', NULL, NULL, NULL, NULL),
    (5, 4, 'Assignment reading fixture', 'Synthetic reading on copying an integer and reassigning it.', 'Demo instructor; synthetic source for public-query tests.', 'Synthetic fixture declaration, no live use.', 'English', 'main_alternative', 'external_url', 'https://example.org/fixtures/assignment', NULL, NULL, NULL, NULL);

INSERT INTO learning_requirements
    (id, guide_id, position, description, overall_assessment, gap_status, unresolved_gap, supplement_resource_id)
VALUES
    (1, 1, 1, 'Declare an int* initialized with the address of a live int.', 'The concepts handout introduces initialization and the external reading reinforces it.', 'none', NULL, NULL),
    (2, 1, 2, 'Trace a read and a write through *p and give the final value of the original int.', 'The main alternatives explain reads. The tracing exercise supplies the missing write.', 'none', NULL, 3),
    (3, 1, 3, 'Recognize invalid dereferences of null and pointers to objects whose lifetimes have ended.', 'The tracing exercise explains null; no recommended resource teaches object-lifetime tracing.', 'unresolved', 'Needs a separate walkthrough of the lifetime of a local object after its block exits.', 3),
    (4, 3, 1, 'Explain why assigning to a copied parameter leaves the caller variable unchanged.', 'The fixture traces caller and parameter before and after the assignment.', 'none', NULL, NULL),
    (5, 4, 1, 'State an integer variable value after an assignment from another initialized int.', 'The fixture illustrates assigning the current value from another variable.', 'none', NULL, NULL);

INSERT INTO coverage_mappings
    (guide_id, requirement_id, resource_id, coverage_level, reading_location, explanation)
VALUES
    (1, 1, 1, 'covered', 'Planned p. 1, Declare and initialize', 'Introduces int* p = &value.'),
    (1, 2, 1, 'partial', 'Planned p. 2, Reading through a pointer', 'Reads through *p but omits writes.'),
    (1, 3, 1, 'not_covered', NULL, 'Neither null nor object lifetime is discussed.'),
    (1, 1, 2, 'covered', 'Target section on address-of and pointer initialization', 'Planned extract illustrates initialization with &.'),
    (1, 2, 2, 'partial', 'Target section on dereferencing for a read', 'Reinforces a read but omits writes.'),
    (1, 2, 3, 'covered', 'Planned pp. 1-2, exercise 1', 'Traces before = *p and *p = 7.'),
    (1, 3, 3, 'partial', 'Planned p. 2, exercise 2', 'Checks nullptr but does not cover lifetime.'),
    (3, 4, 4, 'covered', 'Fixture section 1, Trace a copied parameter', 'Contrasts reassignment of the parameter with the unchanged caller variable.'),
    (4, 5, 5, 'covered', 'Fixture section 1, Assign from a variable', 'Shows a copy of the current value.');

INSERT INTO study_steps
    (id, guide_id, resource_id, position, reading_instruction, purpose, prerequisite_note)
VALUES
    (1, 1, 1, 1, 'Planned p. 1 and the first example on p. 2.', 'Distinguish address, pointer, and value.', NULL),
    (2, 1, 2, 2, 'Target sections on initialization and dereferencing for a read.', 'Reinforce how & and * relate for a live int.', NULL),
    (3, 1, 3, 3, 'Planned pp. 1-2, exercise 1, followed by p. 2, exercise 2.', 'Practice writes and recognize the null case.', 'Read the first two study steps.'),
    (4, 3, 4, 1, 'Read fixture section 1 and trace caller and parameter.', 'Distinguish a parameter copy from the source variable.', NULL),
    (5, 4, 5, 1, 'Read fixture section 1 and trace the assignment.', 'Identify which current value was copied.', NULL);

INSERT INTO self_check_questions
    (id, guide_id, requirement_id, position, prompt, explanation)
VALUES
    (1, 1, 1, 1, 'Given int value = 5;, which declaration gives p its address?', '&value has type int* and points to the live int.'),
    (2, 1, 2, 2, 'After int value = 5; int* p = &value; int before = *p; *p = 7;, what are before and value?', 'before is a copy. The write through *p changes value.'),
    (3, 1, 3, 3, 'Which pointer is safe to dereference in its stated situation?', 'The pointer to the initialized live int designates an object. Null and an expired local do not designate an accessible live object.'),
    (4, 3, 4, 1, 'After int n = 5; reset(n); where reset(int x) sets x = 0, what is n?', 'x holds a copy, so n retains 5.'),
    (5, 4, 5, 1, 'After int a = 5; int b = a; a = 7;, what is b?', 'b was initialized with the value 5, and changing a does not change b.');

INSERT INTO self_check_options
    (question_id, position, option_text, is_correct)
VALUES
    (1, 1, 'int* p = value;', 0),
    (1, 2, 'int* p = &value;', 1),
    (1, 3, 'int p = &value;', 0),
    (2, 1, 'before == 7, value == 7', 0),
    (2, 2, 'before == 5, value == 5', 0),
    (2, 3, 'before == 5, value == 7', 1),
    (3, 1, 'A null pointer.', 0),
    (3, 2, 'A pointer to a local int after its block ends.', 0),
    (3, 3, 'An int* to the initialized int value while value is alive.', 1),
    (4, 1, '0', 0),
    (4, 2, '5', 1),
    (5, 1, '7', 0),
    (5, 2, '5', 1);

INSERT INTO guide_lifecycle_events
    (id, guide_id, actor_id, action, previous_status, next_status, subject_review_performed, occurred_at)
VALUES
    (1, 3, 1, 'submit', 'draft', 'pending_review', NULL, '2026-12-08 01:00:00'),
    (2, 4, 1, 'submit', 'draft', 'pending_review', NULL, '2026-12-08 01:00:00'),
    (3, 4, 2, 'approve', 'pending_review', 'published', 0, '2026-12-08 02:00:00');

INSERT INTO feedback
    (id, guide_id, resource_id, category, message, created_at)
VALUES
    (1, 4, 5, 'broken_link', 'Synthetic report for the fixture link.', '2026-12-08 03:00:00'),
    (2, 4, NULL, 'unclear_instruction', 'Synthetic request for a smaller assignment example.', '2026-12-08 03:00:00');

INSERT INTO pilot_events
    (id, guide_id, resource_id, event_type, occurred_at)
VALUES
    (1, 4, NULL, 'guide_view', '2026-12-08 03:00:00'),
    (2, 4, 5, 'resource_open', '2026-12-08 03:00:00'),
    (3, 4, NULL, 'guide_view', '2026-12-08 03:00:00');

COMMIT;
