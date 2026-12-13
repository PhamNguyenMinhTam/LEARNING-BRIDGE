import { Router } from "express";
import { Ajv } from "ajv";
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import type { EducationalNote, NoteInput } from "@mindora/shared";
import { recordPatientEvent } from "../activities/activities.repository.js";
import {
  invalid,
  iso,
  missing,
  ok,
  recordId,
  rows,
  withPatient,
} from "../specialist-workspace/patient-access.js";

const schema = {
  type: "object",
  additionalProperties: false,
  minProperties: 1,
  properties: {
    body: { type: "string", pattern: "\\S", maxLength: 4000 },
    visibility: { enum: ["CARE_TEAM", "AUTHOR_ONLY"] },
  },
};
const ajv = new Ajv();
const validCreate = ajv.compile({
  ...schema,
  required: ["body", "visibility"],
});
const validEdit = ajv.compile(schema);

function validate(body: unknown, edit: boolean) {
  if (!(edit ? validEdit : validCreate)(body))
    throw invalid(
      "Enter a note up to 4,000 characters and choose its visibility.",
    );
  return body as Partial<NoteInput>;
}

const columns = "id, author_id, body, visibility, created_at, updated_at";
function note(row: RowDataPacket): EducationalNote {
  return {
    id: String(row.id),
    authorId: String(row.author_id),
    body: row.body,
    visibility: row.visibility,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}
async function ownNote(
  connection: PoolConnection,
  child: string,
  actor: string,
  id: string,
) {
  const [result] = await rows(
    connection,
    `SELECT ${columns} FROM notes WHERE child_id = ? AND author_id = ? AND id = ?`,
    [child, actor, id],
  );
  if (!result) throw missing();
  return note(result);
}

export function createNotesRouter(pool: Pool) {
  const router = Router({ mergeParams: true });
  const patient = withPatient(pool);
  router.get("/", async (req, res) => {
    ok(
      res,
      await patient(req, "readProfile", async (connection, child, actor) =>
        (
          await rows(
            connection,
            `SELECT ${columns} FROM notes WHERE child_id = ?
        AND (visibility = 'CARE_TEAM' OR author_id = ?) ORDER BY created_at DESC, id DESC`,
            [child, actor],
          )
        ).map(note),
      ),
    );
  });
  router.post("/", async (req, res) => {
    const input = validate(req.body, false);
    const data = await patient(
      req,
      "writeEducationalNote",
      async (connection, child, actor) => {
        await connection.execute(
          "INSERT INTO notes (child_id, author_id, body, visibility) VALUES (?, ?, ?, ?)",
          [child, actor, input.body!.trim(), input.visibility!],
        );
        const [generated] = await rows(
          connection,
          "SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id",
        );
        const id = String(generated!.id);
        await recordPatientEvent(
          connection,
          actor,
          child,
          "EDUCATIONAL_NOTE_CREATED",
          "NOTE",
          id,
        );
        return ownNote(connection, child, actor, id);
      },
    );
    ok(res, data, 201);
  });
  router.patch("/:noteId", async (req, res) => {
    const input = validate(req.body, true);
    ok(
      res,
      await patient(
        req,
        "writeEducationalNote",
        async (connection, child, actor) => {
          const id = recordId(req.params.noteId);
          const current = await ownNote(connection, child, actor, id);
          await connection.execute(
            "UPDATE notes SET body = ?, visibility = ? WHERE child_id = ? AND author_id = ? AND id = ?",
            [
              input.body?.trim() ?? current.body,
              input.visibility ?? current.visibility,
              child,
              actor,
              id,
            ],
          );
          return ownNote(connection, child, actor, id);
        },
      ),
    );
  });
  return router;
}
