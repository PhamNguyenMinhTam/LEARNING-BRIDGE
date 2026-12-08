# Phase 1 ERD

In these diagrams, `||` means exactly one, `o|` means zero or one, and `o{` means zero or more. PK identifies a row. FK references another table. A relationship can be optional in a draft even when submission requires it.

## Ownership and guide content

```mermaid
erDiagram
    USERS ||--o{ GUIDES : owns
    SUBJECTS ||--o{ LESSONS : contains
    LESSONS o|--o{ GUIDES : anchors
    GUIDES ||--o{ LEARNING_REQUIREMENTS : defines
    GUIDES ||--o{ RESOURCES : owns
    LEARNING_REQUIREMENTS ||--o{ COVERAGE_MAPPINGS : receives
    RESOURCES ||--o{ COVERAGE_MAPPINGS : supplies
    RESOURCES o|--o{ LEARNING_REQUIREMENTS : supplements
    RESOURCES ||--o{ STUDY_STEPS : read_in
    LEARNING_REQUIREMENTS ||--o{ SELF_CHECK_QUESTIONS : assessed_by
    SELF_CHECK_QUESTIONS ||--o{ SELF_CHECK_OPTIONS : offers
```

Most PKs are unsigned bigint IDs. The coverage mapping PK is `(guide_id, requirement_id, resource_id)`. It resolves the many-to-many relationship between resources and requirements and allows only one assessment per pair. A missing row has no assessment.

The study step's guide comes from its referenced resource. The question's guide comes from its referenced learning requirement. In both cases, the child stores `guide_id` and references the pair `(guide_id, id)`, giving an enforceable scope and a guide-local order key. A minimal draft can omit its lesson. A submitted guide must have one and derives the subject through it.

## Lifecycle and pilot

```mermaid
erDiagram
    GUIDES ||--o{ GUIDE_LIFECYCLE_EVENTS : changes
    USERS ||--o{ GUIDE_LIFECYCLE_EVENTS : acts
    GUIDES ||--o{ FEEDBACK : receives
    RESOURCES o|--o{ FEEDBACK : concerns
    USERS o|--o{ FEEDBACK : resolves
    GUIDES ||--o{ PILOT_EVENTS : concerns
    RESOURCES o|--o{ PILOT_EVENTS : opens
```

Every event or report has a guide FK. Feedback may reference a resource, a resource-open event must reference one, and a guide-view event has none. Optional resource FKs always use the same guide ID. The optional feedback resolver is populated on resolution and cleared on reopening. Roles and transition eligibility are checked in the future application.

See the [data dictionary](data-dictionary.md) for the columns and named constraints.
