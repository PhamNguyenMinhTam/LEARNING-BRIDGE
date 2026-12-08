# Instructor self-check questions

All paths below are under `/api/bridges/:guideId/self-check-questions`. Reads require the active instructor owner and work in all guide states. Writes require session CSRF and a guide in `draft` or `changes_requested`.

| Method and suffix | Behavior |
| --- | --- |
| GET | List questions and options in their stored order. |
| POST | Append a question. Returns 201. |
| PATCH `/:questionId` | Update supplied fields. Returns the updated question. |
| DELETE `/:questionId` | Delete the question and its options. Returns 204. |
| PUT `/order` | Apply `{ "ids": ["3", "2"] }` with every current question ID exactly once. |

A new question requires a nonblank `prompt` and a `requirementId` from the same guide. The optional `explanation` can be null. A draft can have fewer than two options, no correct option, or no explanation. There are limits of 50 questions per guide, eight options per question, 8,000 characters per prompt or explanation, and 500 per option.

Each option requires nonblank `text` and a boolean `isCorrect`. Trimmed texts must be distinct and at most one option can be correct. On PATCH, omitting `options` preserves the list. Supplying it replaces the entire list in array order. To retain an existing option, send its `id` along with its text and correctness. Omitted IDs identify new options, and existing IDs absent from the array are deleted. IDs outside the question are rejected. Writes and the parent content timestamp update run in one transaction.

[Guide readiness](guide-readiness.md) requires at least two distinct options, exactly one correct option, and an explanation for every question. The owner API returns the answer keys. No learner grades are stored.
