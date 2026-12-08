# Planned API Namespaces

| Namespace | Responsibility |
| --- | --- |
| `/api/auth` | Instructor and admin sign-in and sessions |
| `/api/instructors` | Instructor account administration |
| `/api/subjects` | Pilot subject information and admin organization |
| `/api/lessons` | Lessons within a subject and admin organization |
| `/api/bridges` | Guides, learning requirements, coverage mappings, overall gap summaries, study steps, and self-check questions |
| `/api/resources` | Resource metadata and access-controlled file delivery |
| `/api/reviews` | Review decisions and publication transitions |
| `/api/feedback` | Learner feedback and administrative follow-up |
| `/api/pilot` | Pilot evaluation information |

Backend checks will restrict management operations to the relevant roles, ownership, and guide states. Public guide and file access requires publication. See the [permissions matrix](permissions-matrix.md) and [guide lifecycle](guide-lifecycle.md). These namespaces are plans only.
