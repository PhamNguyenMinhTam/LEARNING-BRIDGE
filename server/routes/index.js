import { Router } from 'express';
import { createHealthRouter } from './health.routes.js';
import { createAuthRouter } from '../modules/auth/auth.routes.js';
import { createSessionAccess } from '../config/session.js';
import { createInstructorsRouter } from '../modules/instructors/instructors.routes.js';
import { createBridgesRouter } from '../modules/bridges/bridges.routes.js';
import { createSubjectsRouter } from '../modules/subjects/subjects.routes.js';
import { createPdfFileRouter } from '../modules/resources/pdf-file.routes.js';
import { createReviewsRouter } from '../modules/reviews/reviews.routes.js';
import { createDiscoveryRouter } from '../modules/discovery/discovery.routes.js';
import { createAdminFeedbackRouter } from '../modules/feedback/feedback.routes.js';
import { createAdminPilotRouter } from '../modules/pilot/pilot.routes.js';

export function createApiRouter({ checkDatabase, auth, instructorsRepository, reviewsRepository, discoveryRepository,
  feedbackRepository, pilotRepository, authoring }) {
  const router = Router();
  router.use(createHealthRouter({ checkDatabase }));
  if (discoveryRepository) router.use('/public', createDiscoveryRouter(discoveryRepository));
  if (auth) {
    const session = createSessionAccess(auth.store, auth.config);
    router.use('/auth', createAuthRouter({ repository: auth.repository, config: auth.config, session }));
    if (pilotRepository) {
      router.use('/pilot', createAdminPilotRouter({ session, authRepository: auth.repository, repository: pilotRepository }));
    }
    if (feedbackRepository) {
      router.use('/feedback', createAdminFeedbackRouter({ session, authRepository: auth.repository, repository: feedbackRepository }));
    }
    if (reviewsRepository) {
      router.use('/reviews', createReviewsRouter({ session, authRepository: auth.repository, repository: reviewsRepository }));
    }
    if (instructorsRepository) {
      router.use('/instructors', createInstructorsRouter({
        session, authRepository: auth.repository, repository: instructorsRepository
      }));
    }
    if (authoring) {
      router.use('/bridges', createBridgesRouter({
        session, authRepository: auth.repository, repository: authoring.bridgesRepository,
        resourcesRepository: authoring.resourcesRepository, coverageRepository: authoring.coverageRepository,
        studyPlansRepository: authoring.studyPlansRepository,
        selfCheck: authoring.selfCheck,
        lifecycle: authoring.lifecycle,
        pdf: authoring.pdf
      }));
      router.use('/subjects', createSubjectsRouter({
        session, authRepository: auth.repository, ...authoring
      }));
      if (authoring.pdf) router.use('/resources', createPdfFileRouter({
        repository: authoring.resourcesRepository, storage: authoring.pdf.storage,
        session, authRepository: auth.repository, secure: auth.config.secure
      }));
    }
  }
  return router;
}
