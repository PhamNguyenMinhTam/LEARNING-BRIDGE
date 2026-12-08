export const maxChildPosition = 4_294_967_295;

export function matchesOrder(current, ids) {
  const existing = new Set(current.map(row => row.id));
  return ids.length === current.length && new Set(ids).size === ids.length && ids.every(id => existing.has(id));
}

export async function moveToTemporaryPositions(current, ids, finalCount, assign) {
  const occupied = new Set(current.map(row => row.position));
  // Use positions outside both the occupied slots and the final range.
  let temporary = finalCount + 1;
  for (const id of ids) {
    while (occupied.has(temporary)) temporary++;
    await assign(temporary++, id);
  }
}

export async function setPositions(current, ids, assign) {
  await moveToTemporaryPositions(current, ids, ids.length, assign);
  for (const [index, id] of ids.entries()) await assign(index + 1, id);
}
