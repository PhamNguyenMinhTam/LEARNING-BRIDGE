import express from 'express';
import { fileURLToPath } from 'node:url';
import { createApiRouter } from './routes/index.js';
import { apiNotFound, pageNotFound } from './middleware/not-found.js';
import { errorHandler } from './middleware/error-handler.js';

const publicDirectory = fileURLToPath(new URL('../public/', import.meta.url));

export function createApp({ checkDatabase, auth, instructorsRepository, reviewsRepository, discoveryRepository,
  authoring, trustProxy = false }) {
  const app = express();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', trustProxy);
  app.use(['/api/auth', '/api/instructors', '/api/bridges', '/api/subjects', '/api/resources', '/api/reviews', '/api/public'], (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', express.json({ limit: '32kb', inflate: false }),
    createApiRouter({ checkDatabase, auth, instructorsRepository, reviewsRepository, discoveryRepository, authoring }), apiNotFound);
  app.use(express.static(publicDirectory, { dotfiles: 'ignore' }));
  app.use(pageNotFound);
  app.use(errorHandler);
  return app;
}
