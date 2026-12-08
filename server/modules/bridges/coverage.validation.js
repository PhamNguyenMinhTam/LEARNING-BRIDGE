const levels = new Set(['covered', 'partial', 'not_covered']);
const fields = new Set(['coverageLevel', 'readingLocation', 'explanation']);

function plainText(value, limit) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed && [...trimmed].length <= limit ? trimmed : null;
}

export function readCoverageMapping(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some(key => !fields.has(key))) return null;
  const { coverageLevel, readingLocation: suppliedLocation = null } = body;
  if (!levels.has(coverageLevel)) return null;
  const explanation = plainText(body.explanation, 8000);
  if (!explanation) return null;
  const readingLocation = plainText(suppliedLocation, 400);
  if (!readingLocation && (coverageLevel !== 'not_covered' || suppliedLocation !== null)) return null;
  return { coverageLevel, readingLocation, explanation };
}
