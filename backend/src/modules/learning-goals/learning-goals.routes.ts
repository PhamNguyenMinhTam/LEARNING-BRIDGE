import { Router } from "express";
import { Ajv } from "ajv";
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import type { GoalInput, LearningGoal } from "@mindora/shared";
import { AuthError } from "../auth/auth-error.js";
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

const properties = {
  title: { type: "string", pattern: "\\S", maxLength: 160 },
  description: { type: ["string", "null"], maxLength: 2000 },
  category: { type: "string", pattern: "\\S", maxLength: 64 },
  reviewOn: {
    type: ["string", "null"],
    pattern: "^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$",
  },
};
const ajv = new Ajv({ allowUnionTypes: true });
const schema = { type: "object", additionalProperties: false, properties };
const validCreate = ajv.compile({ ...schema, required: ["title", "category"] });
const validEdit = ajv.compile({ ...schema, minProperties: 1 });

function validate(body: unknown, edit: boolean) {
  if (!(edit ? validEdit : validCreate)(body))
    throw invalid(
      "Enter a title and category within their limits, and use YYYY-MM-DD for a review date.",
    );
  const input = body as Partial<GoalInput>;
  if (input.reviewOn) {
    const date = new Date(input.reviewOn);
    if (
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== input.reviewOn
    )
      throw invalid("Enter a valid calendar date.");
  }
  return input;
}

const columns =
  "id, child_id, created_by, title, description, category, status, DATE_FORMAT(review_on, '%Y-%m-%d') AS review_on, created_at, updated_at";
function goal(row: RowDataPacket): LearningGoal {
  return {
    id: String(row.id),
    childId: String(row.child_id),
    createdBy: String(row.created_by),
    title: row.title,
    description: row.description,
    category: row.category,
    status: row.status,
    reviewOn: row.review_on,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}
async function getGoal(connection: PoolConnection, child: string, id: string) {
  const [result] = await rows(
    connection,
    `SELECT ${columns} FROM learning_goals WHERE child_id = ? AND id = ?`,
    [child, id],
  );
  if (!result) throw missing();
  return goal(result);
}

export function createLearningGoalsRouter(pool: Pool) {
  const router = Router({ mergeParams: true });
  const patient = withPatient(pool);
  router.get("/", async (req, res) => {
    const status = req.query.status;
    if (status !== undefined && status !== "ACTIVE" && status !== "ARCHIVED")
      throw invalid("Choose ACTIVE or ARCHIVED.");
    const data = await patient(req, "readProfile", async (connection, child) =>
      (
        await rows(
          connection,
          `SELECT ${columns} FROM learning_goals WHERE child_id = ?
        ${status ? "AND status = ?" : ""} ORDER BY updated_at DESC, id DESC`,
          status ? [child, status] : [child],
        )
      ).map(goal),
    );
    ok(res, data);
  });
  router.get("/:goalId", async (req, res) => {
    ok(
      res,
      await patient(req, "readProfile", (connection, child) =>
        getGoal(connection, child, recordId(req.params.goalId)),
      ),
    );
  });
  router.post("/", async (req, res) => {
    const input = validate(req.body, false);
    const data = await patient(
      req,
      "specialistAccess",
      async (connection, child, actor) => {
        await connection.execute(
          "INSERT INTO learning_goals (child_id, created_by, title, description, category, review_on) VALUES (?, ?, ?, ?, ?, ?)",
          [
            child,
            actor,
            input.title!.trim(),
            input.description?.trim() || null,
            input.category!.trim(),
            input.reviewOn ?? null,
          ],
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
          "LEARNING_GOAL_CREATED",
          "LEARNING_GOAL",
          id,
        );
        return getGoal(connection, child, id);
      },
    );
    ok(res, data, 201);
  });
  router.patch("/:goalId", async (req, res) => {
    const input = validate(req.body, true);
    const data = await patient(
      req,
      "specialistAccess",
      async (connection, child, actor) => {
        const id = recordId(req.params.goalId);
        const current = await getGoal(connection, child, id);
        if (current.status !== "ACTIVE")
          throw new AuthError(
            409,
            "INVALID_GOAL_STATE",
            "Archived goals cannot be edited.",
          );
        await connection.execute(
          "UPDATE learning_goals SET title = ?, description = ?, category = ?, review_on = ? WHERE child_id = ? AND id = ?",
          [
            input.title?.trim() ?? current.title,
            input.description === undefined
              ? current.description
              : input.description?.trim() || null,
            input.category?.trim() ?? current.category,
            input.reviewOn === undefined ? current.reviewOn : input.reviewOn,
            child,
            id,
          ],
        );
        await recordPatientEvent(
          connection,
          actor,
          child,
          "LEARNING_GOAL_UPDATED",
          "LEARNING_GOAL",
          id,
        );
        return getGoal(connection, child, id);
      },
    );
    ok(res, data);
  });
  router.post("/:goalId/archive", async (req, res) => {
    if (
      req.body !== undefined &&
      !ajv.validate({ type: "object", maxProperties: 0 }, req.body)
    )
      throw invalid("Archiving does not accept any fields.");
    const data = await patient(
      req,
      "specialistAccess",
      async (connection, child, actor) => {
        const id = recordId(req.params.goalId);
        const current = await getGoal(connection, child, id);
        if (current.status === "ARCHIVED") return current;
        await connection.execute(
          "UPDATE learning_goals SET status = 'ARCHIVED' WHERE child_id = ? AND id = ?",
          [child, id],
        );
        await recordPatientEvent(
          connection,
          actor,
          child,
          "LEARNING_GOAL_ARCHIVED",
          "LEARNING_GOAL",
          id,
        );
        return getGoal(connection, child, id);
      },
    );
    ok(res, data);
  });
  return router;
}
