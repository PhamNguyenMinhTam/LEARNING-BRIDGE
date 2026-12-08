# Conceptual Data Model

| Entity | Relationships |
| --- | --- |
| Users | Instructor users author guides. Admin users review guides. |
| Subjects and lessons | A subject has many lessons. A lesson can have several guides. |
| Guides | A guide belongs to a lesson and author and records primary-material bibliography and publication status. |
| Learning requirements and resources | A guide has multiple requirements and alternative resources. A resource references an external link or a private file. |
| Coverage mappings | Each mapping links one requirement to one resource from the same guide and describes coverage, reading instructions, and remaining gaps. |
| Study steps and self-check questions | A guide contains ordered steps and questions with answers and explanations. |
| Reviews | A review connects a guide and reviewer to a publication decision. |
| Feedback and pilot observations | Feedback can reference a guide. Pilot observations support evaluation of guide use and preparation effort. |
