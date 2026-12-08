# Phase 1 Data Model

The Step 2 relational design supersedes the conceptual draft. A subject contains lessons; a guide belongs to an instructor and has one lesson once submitted. Guides own learning requirements and resources, which are linked by coverage mappings. Study steps and self-checks refer to children of the same guide. Lifecycle events record decisions and transitions, while feedback and minimal pilot events refer to the guide and an optional same-guide resource where appropriate.

- [ERD and relationships](database/erd.md)
- [Complete data dictionary](database/data-dictionary.md)
- [Constraints and validation responsibilities](database/constraints-and-validation.md)
- [Design decisions](database/design-decisions.md)
- [MySQL setup and SQL scripts](../database/README.md)
