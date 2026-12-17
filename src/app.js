import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { errorHandler, routeNotFound } from './middleware/error-handler.js';
import { createApiRouter } from './routes/api.routes.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const openApiText = await readFile(path.resolve(currentDirectory, '../docs/openapi.yaml'), 'utf8');
const openApiDocument = YAML.parse(openApiText);

export function createApp(database = prisma) {
  const app = express();
  const allowedOrigins = env.CORS_ORIGIN === '*'
    ? '*'
    : env.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean);

  app.locals.openApiText = openApiText;
  app.use(helmet());
  app.use(cors({ origin: allowedOrigins }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument, {
    customSiteTitle: 'Smart Community API Documentation',
    swaggerOptions: {
      persistAuthorization: false,
      responseInterceptor: function (response) {
        const pathName = new URL(response.url, window.location.origin).pathname;
        const isAuthentication = /\/api\/v1\/auth\/(login|register)$/.test(pathName);
        const token = response.body?.data?.token;

        if (isAuthentication && response.status < 300 && token && window.ui) {
          window.ui.preauthorizeApiKey('BearerAuth', token);
        }

        return response;
      },
    },
  }));
  app.use('/api/v1', createApiRouter(database));
  app.use(routeNotFound);
  app.use(errorHandler);

  return app;
}

export const app = createApp();
export default app;
