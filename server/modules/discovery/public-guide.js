import { isPdfStorageKey, safePdfName } from '../resources/pdf-storage.js';
import { readExternalResourceUrl } from '../resources/resources.validation.js';
import { parseHttpUrl } from '../../utils/http-url.js';
import { isDatabaseId } from '../../utils/identity.js';

export class PublicGuideIntegrityError extends Error {}

function publicResource(row) {
  const { id, title, description, attribution, rightsDeclaration, resourceRole, resourceType, languageNote, editionNote } = row;
  const metadata = { id, title, description, attribution, rightsDeclaration, resourceRole, resourceType, languageNote, editionNote };
  if (resourceType === 'external_url') {
    const externalUrl = readExternalResourceUrl(row.externalUrl);
    if (externalUrl) return { ...metadata, externalUrl };
  } else if (resourceType === 'uploaded_pdf' && isDatabaseId(id) &&
    isPdfStorageKey(row.storageKey?.toString('latin1')) &&
    row.mediaType === 'application/pdf' && isDatabaseId(row.fileSizeBytes)) {
    return { ...metadata, fileUrl: '/api/resources/' + id + '/file',
      filename: safePdfName(row.originalFilename), mediaType: row.mediaType, fileSizeBytes: row.fileSizeBytes };
  }
  throw new PublicGuideIntegrityError();
}

export function serializePublicGuide({ guide, subject, lesson, primaryMaterial, author, requirements, resources,
  mappings, steps, questions }) {
  const requirementIds = new Set(requirements.map(row => row.id));
  const resourceIds = new Set(resources.map(row => row.id));
  const { url } = primaryMaterial;
  if ((lesson && (!subject || lesson.subjectId !== subject.id)) ||
    (url != null && (typeof url !== 'string' || !parseHttpUrl(url))) ||
    requirements.some(row => row.supplementResourceId != null && !resourceIds.has(row.supplementResourceId)) ||
    mappings.some(row => !requirementIds.has(row.requirementId) || !resourceIds.has(row.resourceId)) ||
    steps.some(row => !resourceIds.has(row.resourceId)) ||
    questions.some(row => !requirementIds.has(row.requirementId))) throw new PublicGuideIntegrityError();

  return {
    guide: { id: guide.id, title: guide.title, audience: guide.audience, priorKnowledge: guide.priorKnowledge,
      scopeNote: guide.scopeNote, createdAt: guide.createdAt, updatedAt: guide.updatedAt },
    subject: subject && { id: subject.id, title: subject.title },
    lesson: lesson && { id: lesson.id, subjectId: lesson.subjectId, title: lesson.title },
    primaryMaterial: { title: primaryMaterial.title, creator: primaryMaterial.creator,
      edition: primaryMaterial.edition, section: primaryMaterial.section, url },
    author: { displayName: author.displayName },
    requirements: requirements.map(({ id, position, description, overallAssessment, gapStatus, unresolvedGap,
      supplementResourceId }) => ({ id, position, description, overallAssessment, gapStatus, unresolvedGap, supplementResourceId })),
    resources: resources.map(publicResource),
    mappings: mappings.map(({ requirementId, resourceId, coverageLevel, readingLocation, explanation }) =>
      ({ requirementId, resourceId, coverageLevel, readingLocation, explanation })),
    steps: steps.map(({ id, resourceId, position, purpose, readingInstruction, prerequisiteNote }) =>
      ({ id, resourceId, position, purpose, readingInstruction, prerequisiteNote })),
    questions: questions.map(({ id, requirementId, position, prompt, explanation, options }) =>
      ({ id, requirementId, position, prompt, explanation, options: options.map(({ id, position, text, isCorrect }) =>
        ({ id, position, text, isCorrect })) }))
  };
}
