# Planned API Namespaces

| Namespace | Responsibility |
| --- | --- |
| `/api/auth` | Instructor and admin sign-in and sessions |
| `/api/instructors` | Instructor account administration |
| `/api/subjects` | Pilot subject information |
| `/api/lessons` | Lessons within a subject |
| `/api/bridges` | Guides, requirements, mappings, study steps, and self-check questions |
| `/api/resources` | Resource metadata and access-controlled file delivery |
| `/api/reviews` | Review decisions and publication transitions |
| `/api/feedback` | Learner feedback and administrative follow-up |
| `/api/pilot` | Pilot evaluation information |

Backend checks will restrict management operations to the relevant roles and public access to published content. These namespaces are plans only.
