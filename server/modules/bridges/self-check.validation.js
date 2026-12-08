import { isDatabaseId } from '../../utils/identity.js';

export const maxQuestions = 50;
const maxOptions = 8;
const fields = new Set(['prompt', 'requirementId', 'explanation', 'options']);

function text(value, limit) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed && [...trimmed].length <= limit ? trimmed : null;
}

export function readQuestionBody(body, creating = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  if (!keys.length || keys.some(key => !fields.has(key))) return null;
  const input = {};
  if (Object.hasOwn(body, 'requirementId')) {
    if (!isDatabaseId(body.requirementId)) return null;
    input.requirementId = body.requirementId;
  }
  if (Object.hasOwn(body, 'prompt')) {
    input.prompt = text(body.prompt, 8000);
    if (!input.prompt) return null;
  }
  if (creating && (!input.requirementId || !input.prompt)) return null;

  if (Object.hasOwn(body, 'explanation')) {
    input.explanation = body.explanation === null ? null : text(body.explanation, 8000);
    if (body.explanation !== null && !input.explanation) return null;
  }
  if (Object.hasOwn(body, 'options')) {
    if (!Array.isArray(body.options) || body.options.length > maxOptions) return null;
    const ids = new Set();
    const texts = new Set();
    let correct = 0;
    const options = [];
    for (const option of body.options) {
      if (!option || typeof option !== 'object' || Array.isArray(option)
        || Object.keys(option).some(key => !['id', 'text', 'isCorrect'].includes(key))) return null;
      const optionText = text(option.text, 500);
      if (!optionText || texts.has(optionText) || typeof option.isCorrect !== 'boolean') return null;
      texts.add(optionText);
      if (option.isCorrect && ++correct > 1) return null;
      if (Object.hasOwn(option, 'id')) {
        if (creating || !isDatabaseId(option.id) || ids.has(option.id)) return null;
        ids.add(option.id);
      }
      options.push({ id: option.id, text: optionText, isCorrect: option.isCorrect });
    }
    input.options = options;
  }
  return input;
}

export function readQuestionOrder(body) {
  if (!body || Object.keys(body).length !== 1 || !Array.isArray(body.questionIds)) return null;
  const ids = body.questionIds;
  if (ids.length > maxQuestions || !ids.every(isDatabaseId) || new Set(ids).size !== ids.length) return null;
  return ids;
}
