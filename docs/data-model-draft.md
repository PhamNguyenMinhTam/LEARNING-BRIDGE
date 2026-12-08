# Conceptual Data Model

| Entity | Relationships |
| --- | --- |
| Users | Instructor users author guides. Admin users review guides. |
| Subjects and lessons | A subject has many lessons. A lesson can have several guides. |
| Guides | A guide belongs to a lesson and author and records primary-material bibliography and publication status. |
| Learning requirements and resources | A guide has multiple requirements and alternative resources. A resource references an external link or a private file. |
| Coverage mappings and overall gap summaries | Each mapping links a requirement to one resource from the same guide and describes its coverage and reading location. The instructor writes an overall summary for each requirement across the recommended resources. |
| Study steps and self-check questions | Each ordered study step references a resource in the guide. Each multiple-choice question references one primary learning requirement and has a correct answer and explanation. |
| Reviews | A review connects a guide and reviewer to a publication decision. It records decision history without a snapshot of guide content. |
| Feedback and pilot observations | Feedback belongs to a guide that was published at submission, with an optional resource from that guide. Pilot observations support evaluation of guide use and preparation effort. |
