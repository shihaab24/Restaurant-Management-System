
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger, requestId } from './common/logger.js';
import { MEDIA_PATH, mediaFolder, usesDisk } from './integrations/images/images.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { billRoutes } from './modules/billing/bill.routes.js';
import { dayRoutes } from './modules/days/day.routes.js';
import { menuRoutes } from './modules/menu/menu.routes.js';
import { orderRoutes } from './modules/orders/order.routes.js';
import { outletRoutes } from './modules/outlets/outlet.routes.js';
import { publicRoutes } from './modules/public/public.routes.js';
import { organizationReportRoutes, reportRoutes } from './modules/reports/report.routes.js';
import { sessionRoutes } from './modules/sessions/session.routes.js';
import { staffRoutes } from './modules/staff/staff.routes.js';
import { tableRoutes } from './modules/tables/table.routes.js';
import { openApi } from './openapi.js';

export function createApp(): Express {
  const app = express();

  // Frontend production build directory
  const frontendDist = resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../../../frontend/dist',
  );

  app.disable('x-powered-by');
  app.set('trust proxy', env().TRUST_PROXY);
  app.use(pinoHttp({ logger, genReqId: () => randomUUID(), autoLogging: env().NODE_ENV !== 'test' }));
  app.use((req, res, next) => {
    res.set('X-Request-Id', requestId(req));
    next();
  });

  app.use(helmet());

  app.use(
    cors({
      origin: env().APP_ORIGIN,
      credentials: true,
      exposedHeaders: ['X-Request-Id'],
      maxAge: 600,
    }),
  );

  app.get('/health', (_req, res) => void res.json({ ok: true }));

  app.get('/ready', (_req, res) => {
    const ready = mongoose.connection.readyState === mongoose.ConnectionStates.connected;
    res.status(ready ? 200 : 503).json({ ok: ready });
  });

  if (usesDisk()) {
    app.use(
      MEDIA_PATH,
      express.static(mediaFolder(), {
        immutable: true,
        maxAge: '365d',
        index: false,
      }),
    );
  }

  app.use(cookieParser());

  app.use('/api/v1/outlets/:outletId/menu/import', express.json({ limit: '1200kb' }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/v1', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  // API routes
  app.get('/api/v1/openapi.json', (_req, res) => void res.json(openApi()));
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/public/outlets', publicRoutes);
  app.use('/api/v1/organizations/:organizationId/reports', organizationReportRoutes);

  const outlet = '/api/v1/outlets/:outletId';

  app.use(`${outlet}/staff`, staffRoutes);
  app.use(`${outlet}/menu`, menuRoutes);
  app.use(`${outlet}/days`, dayRoutes);
  app.use(`${outlet}/tables/:tableId/tickets`, orderRoutes);
  app.use(`${outlet}/tables`, tableRoutes);
  app.use(`${outlet}/sessions`, sessionRoutes);
  app.use(`${outlet}/bills`, billRoutes);
  app.use(`${outlet}/reports`, reportRoutes);
  app.use(outlet, outletRoutes);

  // Serve React/Vite production frontend
  app.use(express.static(frontendDist));

  // React SPA fallback for frontend routes
  app.use((req, res, next) => {
    if (
      req.method !== 'GET' ||
      req.path.startsWith('/api/') ||
      req.path === '/health' ||
      req.path === '/ready'
    ) {
      return next();
    }

    res.sendFile(resolve(frontendDist, 'index.html'), (err) => {
      if (err) next(err);
    });
  });

  // Error handlers must remain last
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
