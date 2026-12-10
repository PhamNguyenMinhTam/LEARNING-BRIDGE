import { readGuideSnapshot } from './bridge-snapshot.js';
import { listRequirements } from './requirements.repository.js';
import { listMappings } from './coverage.repository.js';
import { listSteps } from './study-plans.repository.js';
import { listQuestions } from './self-check.repository.js';
import { publicMetadata } from '../resources/resources.service.js';

// Call with an already authorized guide ID and the caller's snapshot or transaction connection.
export async function loadGuideAggregate(db, guideId, { publishedOnly = false } = {}) {
  const [[row]] = await db.execute(
    `SELECT CAST(g.id AS CHAR) AS id, g.status, g.title, g.audience, g.prior_knowledge AS priorKnowledge,
            g.scope_note AS scopeNote, g.primary_title AS primaryTitle, g.primary_creator AS primaryCreator,
            g.primary_edition AS primaryEdition, g.primary_section AS primarySection, g.primary_url AS primaryUrl,
            g.created_at AS createdAt, g.updated_at AS updatedAt,
            CAST(s.id AS CHAR) AS subjectId, s.title AS subjectTitle,
            CAST(g.lesson_id AS CHAR) AS lessonId, l.title AS lessonTitle, u.display_name AS authorName
     FROM guides AS g JOIN users AS u ON u.id = g.owner_id
     LEFT JOIN lessons AS l ON l.id = g.lesson_id LEFT JOIN subjects AS s ON s.id = l.subject_id
     WHERE g.id = CAST(? AS UNSIGNED)${publishedOnly ? " AND g.status = 'published'" : ''}`, [guideId]
  );
  if (!row && publishedOnly) return null;
  const { subjectId, subjectTitle, lessonId, lessonTitle, authorName, primaryTitle,
    primaryCreator, primaryEdition, primarySection, primaryUrl, ...guide } = row;
  const subject = subjectId === null ? null : { id: subjectId, title: subjectTitle };
  const lesson = lessonId === null ? null : { id: lessonId, subjectId, title: lessonTitle };
  const primaryMaterial = { title: primaryTitle, creator: primaryCreator, edition: primaryEdition,
    section: primarySection, url: primaryUrl };
  const requirements = await listRequirements(db, guideId);
  const [resources] = await db.execute(
    `SELECT CAST(r.id AS CHAR) AS id, CAST(r.guide_id AS CHAR) AS guideId, r.title, r.description,
            r.external_url AS externalUrl, r.attribution, r.rights_declaration AS rightsDeclaration,
            r.resource_role AS resourceRole, r.resource_type AS resourceType, r.language_note AS languageNote,
            r.edition_note AS editionNote, r.storage_key AS storageKey, r.original_filename AS originalFilename,
            r.media_type AS mediaType, CAST(r.file_size_bytes AS CHAR) AS fileSizeBytes
     FROM resources AS r WHERE r.guide_id = CAST(? AS UNSIGNED) ORDER BY r.id`, [guideId]
  );
  const mappings = await listMappings(db, guideId);
  const steps = await listSteps(db, guideId);
  const questions = await listQuestions(db, guideId);
  return { guide, subject, lesson, primaryMaterial, author: { displayName: authorName },
    requirements, resources, mappings, steps, questions };
}

export function toGuidePreview({ resources, ...aggregate }) {
  return { ...aggregate, resources: resources.map(row => ({
    ...publicMetadata(row),
    fileUrl: row.resourceType === 'uploaded_pdf' && row.storageKey ? `/api/resources/${row.id}/file` : null
  })) };
}

export function createGuidePreviewRepository(pool) {
  return {
    read(actor, guideId) {
      return readGuideSnapshot(pool, actor, guideId, async db =>
        ({ data: await loadGuideAggregate(db, guideId) }));
    }
  };
}
