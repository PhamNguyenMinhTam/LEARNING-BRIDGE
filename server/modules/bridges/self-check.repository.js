import { writeGuideChild } from './bridges.repository.js';
import { readOwnedGuideSnapshot } from './bridge-snapshot.js';
import { matchesOrder, maxChildPosition, moveToTemporaryPositions, setPositions } from './guide-order.js';
import { maxQuestions } from './self-check.validation.js';

const inGuide = 'guide_id = CAST(? AS UNSIGNED)';
const byId = `${inGuide} AND id = CAST(? AS UNSIGNED)`;
const forQuestion = 'question_id = CAST(? AS UNSIGNED)';
const projection = `CAST(id AS CHAR) AS id, CAST(requirement_id AS CHAR) AS requirementId, position, prompt, explanation`;

async function questionRows(db, guideId) {
  const [rows] = await db.execute(
    `SELECT ${projection} FROM self_check_questions WHERE ${inGuide} ORDER BY position`, [guideId]
  );
  return rows;
}

async function optionRows(db, questionId) {
  const [rows] = await db.execute(
    `SELECT CAST(id AS CHAR) AS id, position, option_text AS text, is_correct AS isCorrect
     FROM self_check_options WHERE ${forQuestion} ORDER BY position`, [questionId]
  );
  return rows;
}

function toOptions(rows) {
  return rows.map(({ id, position, text, isCorrect }) => ({ id, position, text, isCorrect: isCorrect === 1 }));
}

export async function listQuestions(db, guideId) {
  const questions = await questionRows(db, guideId);
  const [rows] = await db.execute(
    `SELECT CAST(o.id AS CHAR) AS id, CAST(o.question_id AS CHAR) AS questionId,
            o.position, o.option_text AS text, o.is_correct AS isCorrect
     FROM self_check_options AS o JOIN self_check_questions AS q ON q.id = o.question_id
     WHERE q.guide_id = CAST(? AS UNSIGNED) ORDER BY q.position, o.position`, [guideId]
  );
  const byQuestion = new Map(questions.map(question => [question.id, []]));
  for (const option of rows) byQuestion.get(option.questionId).push(option);
  return questions.map(question => ({ ...question, options: toOptions(byQuestion.get(question.id)) }));
}

async function inRequirement(db, guideId, id) {
  const [rows] = await db.execute(
    'SELECT id FROM learning_requirements WHERE guide_id = CAST(? AS UNSIGNED) AND id = CAST(? AS UNSIGNED) FOR SHARE',
    [guideId, id]
  );
  return rows.length !== 0;
}

async function replaceOptions(db, id, options) {
  const current = await optionRows(db, id);
  const knownIds = new Set(current.map(option => option.id));
  const retained = new Set(options.map(option => option.id).filter(Boolean));
  if ([...retained].some(optionId => !knownIds.has(optionId))) return false;

  await db.execute(`UPDATE self_check_options SET is_correct = 0 WHERE ${forQuestion}`, [id]);
  for (const row of current) {
    if (!retained.has(row.id)) {
      await db.execute(`DELETE FROM self_check_options WHERE ${forQuestion} AND id = CAST(? AS UNSIGNED)`, [id, row.id]);
    }
  }
  await moveToTemporaryPositions(current, [...retained], options.length, (position, optionId) =>
    db.execute(`UPDATE self_check_options SET position = ? WHERE ${forQuestion} AND id = CAST(? AS UNSIGNED)`,
      [position, id, optionId]));
  for (const [index, option] of options.entries()) {
    const values = [index + 1, option.text, Number(option.isCorrect)];
    if (option.id) {
      await db.execute(
        `UPDATE self_check_options SET position = ?, option_text = ?, is_correct = ?
         WHERE ${forQuestion} AND id = CAST(? AS UNSIGNED)`, [...values, id, option.id]
      );
    } else {
      await db.execute(
        `INSERT INTO self_check_options(question_id, position, option_text, is_correct)
         VALUES (CAST(? AS UNSIGNED), ?, ?, ?)`, [id, ...values]
      );
    }
  }
  return true;
}

function moveQuestions(db, guideId, current, ids) {
  return setPositions(current, ids, (position, id) =>
    db.execute(`UPDATE self_check_questions SET position = ? WHERE ${byId}`, [position, guideId, id]));
}

export function createSelfCheckRepository(pool) {
  return {
    read(actor, guideId) {
      return readOwnedGuideSnapshot(pool, actor, guideId, async db =>
        ({ data: { questions: await listQuestions(db, guideId) } }));
    },
    create(actorId, guideId, input) {
      return writeGuideChild(pool, actorId, guideId, async db => {
        if (!await inRequirement(db, guideId, input.requirementId)) return { denial: 404 };
        const current = await questionRows(db, guideId);
        if (current.length >= maxQuestions) return { denial: 409, reason: 'limit' };
        let position = (current.at(-1)?.position ?? 0) + 1;
        if (position > maxChildPosition) {
          await moveQuestions(db, guideId, current, current.map(row => row.id));
          position = current.length + 1;
        }
        await db.execute(
          `INSERT INTO self_check_questions(guide_id, requirement_id, position, prompt, explanation)
           VALUES (CAST(? AS UNSIGNED), CAST(? AS UNSIGNED), ?, ?, ?)`,
          [guideId, input.requirementId, position, input.prompt, input.explanation ?? null]
        );
        const [[question]] = await db.execute(
          `SELECT ${projection} FROM self_check_questions WHERE ${inGuide} AND id = LAST_INSERT_ID()`, [guideId]
        );
        if (input.options?.length) await replaceOptions(db, question.id, input.options);
        return { data: { question: { ...question, options: toOptions(await optionRows(db, question.id)) } } };
      });
    },
    update(actorId, guideId, id, input) {
      return writeGuideChild(pool, actorId, guideId, async db => {
        const [[current]] = await db.execute(
          `SELECT ${projection} FROM self_check_questions WHERE ${byId}`, [guideId, id]
        );
        if (!current) return { denial: 404 };
        if (input.requirementId !== undefined && !await inRequirement(db, guideId, input.requirementId)) {
          return { denial: 404 };
        }
        if (input.options !== undefined && !await replaceOptions(db, id, input.options)) {
          return { denial: 404, reason: 'option' };
        }
        const { options, ...patch } = input;
        const next = { ...current, ...patch };
        if (Object.keys(patch).length) {
          await db.execute(
            `UPDATE self_check_questions SET requirement_id = CAST(? AS UNSIGNED), prompt = ?, explanation = ?
             WHERE ${byId}`, [next.requirementId, next.prompt, next.explanation, guideId, id]
          );
        }
        return { data: { question: { ...next, options: toOptions(await optionRows(db, id)) } } };
      });
    },
    remove(actorId, guideId, id) {
      return writeGuideChild(pool, actorId, guideId, async db => {
        const [[question]] = await db.execute(
          `SELECT id FROM self_check_questions WHERE ${byId} FOR UPDATE`, [guideId, id]
        );
        if (!question) return { denial: 404 };
        await db.execute(`DELETE FROM self_check_options WHERE ${forQuestion}`, [id]);
        await db.execute(`DELETE FROM self_check_questions WHERE ${byId}`, [guideId, id]);
        return {};
      });
    },
    reorder(actorId, guideId, ids) {
      return writeGuideChild(pool, actorId, guideId, async db => {
        const current = await questionRows(db, guideId);
        if (!matchesOrder(current, ids)) return { denial: 400, reason: 'order' };
        await moveQuestions(db, guideId, current, ids);
        return { data: { questions: await listQuestions(db, guideId) } };
      });
    }
  };
}
