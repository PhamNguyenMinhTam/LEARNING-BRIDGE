import { isDatabaseId } from '../../utils/identity.js';
import { parseHttpUrl } from '../../utils/http-url.js';
import { isPdfStorageKey } from '../resources/pdf-storage.js';
import { readExternalResourceUrl } from '../resources/resources.validation.js';
import { planIssues } from './study-plans.repository.js';

export class ReadinessStorageError extends Error {}

const text = value => typeof value === 'string' && Boolean(value.trim());
const issue = (code, message, context = {}) => ({ code, message, ...context });
const positive = mapping => ['covered', 'partial'].includes(mapping.coverageLevel);

function ordered(rows) {
  return rows.every((row, index) => Number.isInteger(row.position) && row.position > 0
    && (!index || row.position > rows[index - 1].position));
}

async function resourceIssues(row, checkPdf) {
  const errors = [];
  const context = { resourceId: row.id };
  for (const field of ['title', 'description', 'attribution', 'rightsDeclaration']) {
    if (!text(row[field])) errors.push(issue('RESOURCE_FIELD_REQUIRED', 'Complete the resource metadata.', { ...context, field }));
  }
  if (!['main_alternative', 'supplementary'].includes(row.resourceRole)) {
    errors.push(issue('INVALID_RESOURCE_ROLE', 'Select a valid resource role.', context));
  }
  if (row.resourceType === 'external_url') {
    if (!readExternalResourceUrl(row.externalUrl) || row.storageKey || row.originalFilename || row.mediaType || row.fileSizeBytes) {
      errors.push(issue('INVALID_EXTERNAL_URL', 'Provide a valid external URL without PDF metadata.', context));
    }
  } else if (row.resourceType === 'uploaded_pdf') {
    const key = row.storageKey?.toString('latin1');
    if (row.externalUrl || !isPdfStorageKey(key) || !text(row.originalFilename) || !/\.pdf$/i.test(row.originalFilename)
      || row.mediaType !== 'application/pdf' || !isDatabaseId(String(row.fileSizeBytes))) {
      errors.push(issue('PDF_METADATA_INVALID', 'Complete or correct the uploaded PDF metadata.', context));
    } else {
      let state;
      try {
        state = await checkPdf(key, row.fileSizeBytes);
      } catch {
        throw new ReadinessStorageError('PDF storage validation unavailable.');
      }
      if (state === 'missing') errors.push(issue('PDF_FILE_MISSING', 'The uploaded PDF is missing.', context));
      else if (state === 'invalid') errors.push(issue('PDF_FILE_INVALID', 'The uploaded PDF is not a matching regular file.', context));
      else if (state !== 'ok') throw new ReadinessStorageError('PDF storage validation unavailable.');
    }
  } else {
    errors.push(issue('INVALID_RESOURCE_TYPE', 'Select a supported resource type.', context));
  }
  return errors;
}

export async function validateGuideReadiness(aggregate, { checkPdf }) {
  const { guide, subject, lesson, primaryMaterial, requirements, resources, mappings, steps, questions } = aggregate;
  const errors = [];
  const warnings = [
    issue('ACADEMIC_CORRECTNESS_UNVERIFIED', 'Academic correctness is not automatically verified.')
  ];
  if (resources.some(row => row.resourceType === 'external_url')) {
    warnings.push(issue('EXTERNAL_ACCESS_UNVERIFIED', 'External accessibility and content were not checked.'));
  }
  for (const field of ['title', 'audience', 'priorKnowledge', 'scopeNote']) {
    if (!text(guide[field])) errors.push(issue('GUIDE_FIELD_REQUIRED', 'Complete the required guide field.', { field }));
  }
  if (!subject || !lesson || lesson.subjectId !== subject.id) {
    errors.push(issue('LESSON_REQUIRED', 'Select a valid lesson and subject.', { field: 'lesson' }));
  }
  for (const field of ['title', 'section']) {
    if (!text(primaryMaterial[field])) {
      errors.push(issue('PRIMARY_REFERENCE_REQUIRED', 'Complete the primary material reference.', { field: `primaryMaterial.${field}` }));
    }
  }
  if (primaryMaterial.url !== null && primaryMaterial.url !== undefined && !parseHttpUrl(primaryMaterial.url)) {
    errors.push(issue('INVALID_PRIMARY_URL', 'Provide a valid official reference URL or leave it unset.', { field: 'primaryMaterial.url' }));
  }

  const requirementIds = new Set(requirements.map(row => row.id));
  const resourceIds = new Set(resources.map(row => row.id));
  const usedResources = new Set(steps.map(row => row.resourceId));
  const assessedRequirements = new Set(questions.map(row => row.requirementId));
  if (!requirements.length) errors.push(issue('NO_REQUIREMENTS', 'Add at least one learning requirement.'));
  for (const row of requirements) {
    const context = { requirementId: row.id };
    if (!text(row.description)) errors.push(issue('REQUIREMENT_DESCRIPTION_REQUIRED', 'Describe the learning requirement.', context));
    if (row.supplementResourceId != null && !resourceIds.has(row.supplementResourceId)) {
      errors.push(issue('SUPPLEMENT_REFERENCE_INVALID', 'Select a supplement from this guide.', context));
    }
    if (row.gapStatus === 'unresolved' && text(row.unresolvedGap)) {
      warnings.push(issue('UNRESOLVED_GAP_DISCLOSED', 'The instructor disclosed a remaining gap.', context));
    }
    if (!assessedRequirements.has(row.id)) {
      warnings.push(issue('REQUIREMENT_WITHOUT_SELF_CHECK', 'This requirement has no direct self-check question.', context));
    }
  }
  let usable = 0;
  for (const row of resources) {
    const problems = await resourceIssues(row, checkPdf);
    errors.push(...problems);
    if (!problems.length) usable++;
    if (!usedResources.has(row.id)) {
      warnings.push(issue('RESOURCE_NOT_USED', 'This resource is outside the ordered study path.', { resourceId: row.id }));
    }
  }
  if (!usable) errors.push(issue('NO_USABLE_RESOURCES', 'Add at least one resource with usable metadata and a valid locator.'));

  const resourceCoverage = new Map(resources.map(row => [row.id, { id: row.id, mapped: false, eligible: false }]));
  let anyPositive = false;
  for (const row of mappings) {
    const context = { requirementId: row.requirementId, resourceId: row.resourceId };
    const resource = resourceCoverage.get(row.resourceId);
    if (!requirementIds.has(row.requirementId) || !resource) {
      errors.push(issue('MAPPING_REFERENCE_INVALID', 'Use a requirement and resource from this guide.', context));
      continue;
    }
    resource.mapped = true;
    if (!['covered', 'partial', 'not_covered'].includes(row.coverageLevel) || !text(row.explanation)
      || (positive(row) && !text(row.readingLocation))) {
      errors.push(issue('MAPPING_CONTENT_INVALID', 'Provide a valid assessment and the applicable reading location.', context));
    } else if (positive(row)) {
      resource.eligible = true;
      anyPositive = true;
    }
  }
  if (!anyPositive) errors.push(issue('NO_POSITIVE_MAPPING', 'Add a covered or partial mapping.'));
  errors.push(...planIssues(requirements, steps, [...resourceCoverage.values()]));

  for (const row of steps) {
    const context = { stepId: row.id, resourceId: row.resourceId };
    if (!resourceIds.has(row.resourceId)) errors.push(issue('STEP_REFERENCE_INVALID', 'Select a resource from this guide.', context));
    if (!text(row.purpose) || !text(row.readingInstruction)) {
      errors.push(issue('STEP_CONTENT_REQUIRED', 'Describe the purpose and reading instructions.', context));
    }
  }

  if (!questions.length) errors.push(issue('NO_SELF_CHECK_QUESTIONS', 'Add at least one self-check question.'));
  for (const row of questions) {
    const context = { questionId: row.id, requirementId: row.requirementId };
    if (!requirementIds.has(row.requirementId)) errors.push(issue('QUESTION_REFERENCE_INVALID', 'Select a requirement from this guide.', context));
    if (!text(row.prompt)) errors.push(issue('QUESTION_PROMPT_REQUIRED', 'Write a question prompt.', context));
    if (!text(row.explanation)) errors.push(issue('ANSWER_EXPLANATION_REQUIRED', 'Explain the correct answer.', context));
    const distinct = new Set(row.options.filter(option => text(option.text)).map(option => option.text.trim()));
    if (distinct.size < 2 || distinct.size !== row.options.length) {
      errors.push(issue('QUESTION_OPTIONS_INVALID', 'Provide at least two distinct nonblank options.', context));
    }
    if (row.options.filter(option => option.isCorrect === true).length !== 1) {
      errors.push(issue('QUESTION_CORRECT_OPTION_REQUIRED', 'Mark exactly one correct option.', context));
    }
    if (!ordered(row.options)) errors.push(issue('CONTENT_ORDER_INVALID', 'Correct the option order.', context));
  }
  for (const [field, rows] of Object.entries({ requirements, steps, questions })) {
    if (!ordered(rows)) errors.push(issue('CONTENT_ORDER_INVALID', 'Correct the content order.', { field }));
  }
  const statusEligible = ['draft', 'changes_requested'].includes(guide.status);
  const contentValid = errors.length === 0;
  return { status: guide.status, statusEligible, contentValid, canSubmit: statusEligible && contentValid, errors, warnings };
}
