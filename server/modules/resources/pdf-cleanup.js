export const cleanupGraceMs = 24 * 60 * 60 * 1000;

export async function cleanupPdfStorage({ storage, repository, apply = false, now = Date.now() }) {
  const cutoff = now - cleanupGraceMs;
  const staged = await storage.candidates('staged', cutoff);
  const final = [];
  for (const key of await storage.candidates('final', cutoff)) {
    if (!await repository.referencesStorageKey(key)) final.push(key);
  }

  let removed = 0;
  if (apply) {
    for (const key of staged) {
      await storage.remove('staged', key);
      removed++;
    }
    for (const key of final) {
      if (await repository.referencesStorageKey(key)) continue;
      await storage.remove('final', key);
      removed++;
    }
  }
  return { staged, final, removed };
}
