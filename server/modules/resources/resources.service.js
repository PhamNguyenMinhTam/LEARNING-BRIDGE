function metadata(row) {
  const { id, guideId, title, description, attribution, rightsDeclaration, resourceRole,
    resourceType, languageNote, editionNote } = row;
  return {
    id, guideId, title, description, attribution, rightsDeclaration, resourceRole,
    resourceType, languageNote, editionNote,
    externalUrl: resourceType === 'external_url' ? row.externalUrl : null
  };
}

function formatWrite(result) {
  if (result.denial) return result;
  return { data: { resource: metadata(result.resource) } };
}

export function createResourcesService(repository) {
  return {
    async list(guideId) {
      return (await repository.list(guideId)).map(metadata);
    },
    async detail(guideId, id) {
      const row = await repository.detail(guideId, id);
      return row && metadata(row);
    },
    async create(actorId, guideId, input) {
      return formatWrite(await repository.create(actorId, guideId, input));
    },
    async update(actorId, guideId, id, input) {
      return formatWrite(await repository.update(actorId, guideId, id, input));
    },
    remove(actorId, guideId, id) {
      return repository.remove(actorId, guideId, id);
    }
  };
}
