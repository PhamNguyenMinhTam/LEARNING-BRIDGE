import { isGuideState } from '../bridges/bridge-policy.js';
import { text } from '../bridges/bridge-validation.js';
import { isDatabaseId } from '../../utils/identity.js';
import { readPagination } from '../../utils/pagination.js';

const checkNames = ['contentReviewed', 'sourceAccessReviewed', 'rightsInformationReviewed', 'limitationsReviewed'];
const reasonText = text(4000, true);
const reviewerText = text(240, true);

function hasOnly(value, keys) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every(key => keys.includes(key));
}

export function readReviewList(query) {
  const { status = 'pending_review', subjectId, lessonId } = query;
  const clean = hasOnly(query, ['status', 'subjectId', 'lessonId', 'page', 'pageSize']);
  const pagination = readPagination(query);
  if (!clean || !pagination || !isGuideState(status)
    || (subjectId !== undefined && !isDatabaseId(subjectId))
    || (lessonId !== undefined && !isDatabaseId(lessonId))) return null;
  return { ...pagination, status, subjectId, lessonId };
}

export function readReviewHistory(query) {
  return hasOnly(query, ['page', 'pageSize']) ? readPagination(query) : null;
}

export function readReviewReason(body) {
  const reason = hasOnly(body, ['reason']) && reasonText(body.reason);
  return reason ? { reason } : null;
}

export function readApproval(body) {
  if (!hasOnly(body, ['checks', 'subjectMatterReview', 'note'])) return null;
  const { checks, subjectMatterReview, note } = body;
  if (!hasOnly(checks, checkNames) || !checkNames.every(name => checks[name] === true)
    || !hasOnly(subjectMatterReview, ['performed', 'reviewer'])) return null;
  const reason = note === undefined ? null : reasonText(note);
  if (note !== undefined && !reason) return null;
  const { performed, reviewer } = subjectMatterReview;
  if (performed === false && reviewer === undefined) {
    return { reason, checks, subjectMatterReview: { performed } };
  }
  const attribution = reviewerText(reviewer);
  if (performed !== true || !attribution || !reason) return null;
  return { reason, checks, subjectMatterReview: { performed, reviewer: attribution } };
}
