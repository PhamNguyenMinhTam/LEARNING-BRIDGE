import { serializePublicGuide } from './public-guide.js';

function pagination(input, total) {
  return { page: input.page, pageSize: input.pageSize, total, totalPages: Math.ceil(total / input.pageSize) };
}

function catalogItem({ id, title, publishedGuideCount }) {
  return { id, title, publishedGuideCount };
}

function guideSummary(row) {
  return {
    id: row.id,
    title: row.title,
    subject: row.subjectId === null ? null : { id: row.subjectId, title: row.subjectTitle },
    lesson: row.lessonId === null ? null : { id: row.lessonId, title: row.lessonTitle },
    audience: row.audience,
    scope: row.scope,
    primaryMaterial: { title: row.primaryTitle, edition: row.primaryEdition },
    instructor: { displayName: row.instructorName },
    updatedAt: row.updatedAt
  };
}

export function createDiscoveryService(repository) {
  return {
    async detail(guideId) {
      const aggregate = await repository.detail(guideId);
      return aggregate ? serializePublicGuide(aggregate) : null;
    },

    async subjects(input) {
      const { rows, total } = await repository.subjects(input);
      return { subjects: rows.map(catalogItem), pagination: pagination(input, total) };
    },

    async lessons(subjectId, input) {
      const { rows, total } = await repository.lessons(subjectId, input);
      if (total === 0) return null;
      return { lessons: rows.map(catalogItem), pagination: pagination(input, total) };
    },

    async guides(input) {
      const { rows, total } = await repository.guides(input);
      return { guides: rows.map(guideSummary), pagination: pagination(input, total) };
    }
  };
}
