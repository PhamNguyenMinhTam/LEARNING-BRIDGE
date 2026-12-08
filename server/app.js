import express from 'express';
import { fileURLToPath } from 'node:url';
import api from './routes/index.js';
import { apiNotFound, pageNotFound } from './middleware/not-found.js';
import { errorHandler } from './middleware/error-handler.js';

const app = express();
app.disable('x-powered-by');
app.use('/api', api, apiNotFound);
app.use(express.static(fileURLToPath(new URL('../public/', import.meta.url))));
app.use(pageNotFound);
app.use(errorHandler);
export default app;
