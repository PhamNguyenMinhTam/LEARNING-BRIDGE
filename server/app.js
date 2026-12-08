import express from 'express';
import { fileURLToPath } from 'node:url';
import { createApiRouter } from './routes/index.js';
import { apiNotFound, pageNotFound } from './middleware/not-found.js';
import { errorHandler } from './middleware/error-handler.js';

const publicDirectory = fileURLToPath(new URL('../public/', import.meta.url));

export function createApp({ checkDatabase }) {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', express.json({ limit: '32kb', inflate: false }),
    createApiRouter({ checkDatabase }), apiNotFound);
  app.use(express.static(publicDirectory, { dotfiles: 'ignore' }));
  app.use(pageNotFound);
  app.use(errorHandler);
  return app;
}
