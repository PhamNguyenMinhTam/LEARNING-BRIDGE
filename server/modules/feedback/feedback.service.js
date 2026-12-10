function serialize(row) {
  return {
    id: row.id, category: row.category, status: row.status, message: row.message,
    guide: { id: row.guideId, title: row.guideTitle, status: row.guideStatus },
    resource: row.resourceId === null ? null : { id: row.resourceId, title: row.resourceTitle },
    createdAt: row.createdAt, resolvedAt: row.resolvedAt,
    resolver: row.resolverName === null ? null : { displayName: row.resolverName }
  };
}

export function createFeedbackService(repository) {
  return {
    submit(guideId, input) { return repository.submit(guideId, input); },
    async list(input) {
      const { rows, total } = await repository.list(input);
      return { feedback: rows.map(serialize), pagination: {
        page: input.page, pageSize: input.pageSize, total, totalPages: Math.ceil(total / input.pageSize)
      } };
    },
    async detail(id) {
      const row = await repository.detail(id);
      return row ? { feedback: serialize(row) } : { denial: 404 };
    },
    async resolve(adminId, id) {
      const result = await repository.resolve(adminId, id);
      return result.denial ? result : { feedback: serialize(result.row) };
    }
  };
}
