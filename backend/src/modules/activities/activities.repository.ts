import type { PoolConnection } from "mysql2/promise";
import type { PatientActivity } from "@mindora/shared";
import { iso, rows } from "../specialist-workspace/patient-access.js";

export async function recordPatientEvent(
  connection: PoolConnection,
  actor: string,
  child: string,
  type: string,
  kind: string,
  target: string,
) {
  await connection.execute(
    "INSERT INTO activity_events (actor_id, child_id, channel, event_type, target_kind, target_id, metadata) VALUES (?, ?, 'INBOX', ?, ?, ?, JSON_OBJECT())",
    [actor, child, type, kind, target],
  );
}

// These event types are care-team projections. Private note targets still
// require authorship. SECURITY records and arbitrary inbox deliveries stay out.
export async function patientActivity(
  connection: PoolConnection,
  patientScope: string,
  parameters: string[],
  actor: string,
): Promise<PatientActivity[]> {
  const events = await rows(
    connection,
    `
    SELECT e.id, e.child_id, e.event_type, e.created_at
    FROM activity_events e
    WHERE e.channel = 'INBOX' AND (${patientScope})
      AND (
        (e.target_kind = 'CHILD_PROFILE' AND e.target_id = e.child_id
          AND e.event_type IN ('CHILD_PROFILE_CREATED', 'CHILD_PROFILE_UPDATED'))
        OR (e.target_kind = 'LEARNING_GOAL'
          AND e.event_type IN ('LEARNING_GOAL_CREATED', 'LEARNING_GOAL_UPDATED', 'LEARNING_GOAL_ARCHIVED')
          AND EXISTS (SELECT 1 FROM learning_goals g WHERE g.id = e.target_id AND g.child_id = e.child_id))
        OR (e.target_kind = 'LESSON_VERSION' AND e.event_type = 'VERSION_PUBLISHED'
          AND EXISTS (SELECT 1 FROM lesson_versions v WHERE v.id = e.target_id AND v.child_id = e.child_id))
        OR (e.target_kind = 'ASSIGNMENT' AND e.event_type = 'LESSON_ASSIGNED'
          AND EXISTS (SELECT 1 FROM assignments a WHERE a.id = e.target_id AND a.child_id = e.child_id))
        OR (e.target_kind = 'LEARNING_SESSION' AND e.event_type IN ('SESSION_STARTED', 'SESSION_COMPLETED')
          AND EXISTS (SELECT 1 FROM learning_sessions s WHERE s.id = e.target_id AND s.child_id = e.child_id))
        OR (e.target_kind = 'NOTE' AND (e.event_type = 'EDUCATIONAL_NOTE_CREATED'
            OR (e.event_type = 'NOTE_CREATED' AND EXISTS (
              SELECT 1 FROM activity_recipients ar WHERE ar.event_id = e.id AND ar.user_id = ?
            )))
          AND EXISTS (SELECT 1 FROM notes n WHERE n.id = e.target_id AND n.child_id = e.child_id
            AND (n.visibility = 'CARE_TEAM' OR n.author_id = ?)))
      )
    ORDER BY e.created_at DESC, e.id DESC LIMIT 30`,
    [...parameters, actor, actor],
  );
  return events.map((event) => ({
    id: String(event.id),
    childId: String(event.child_id),
    type: event.event_type,
    createdAt: iso(event.created_at),
  }));
}
