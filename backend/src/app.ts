import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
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
import { mailTrouble } from './integrations/email/mailer.js';
import { MEDIA_PATH, mediaFolder, usesDisk } from './integrations/images/images.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { billRoutes } from './modules/billing/bill.routes.js';
import { dayRoutes } from './modules/days/day.routes.js';
import { menuRoutes } from './modules/menu/menu.routes.js';
import { orderRoutes } from './modules/orders/order.routes.js';
import { outletRoutes } from './modules/outlets/outlet.routes.js';
import { publicRoutes } from './modules/public/public.routes.js';
import { menuPage } from './modules/public/share.js';
import { organizationReportRoutes, reportRoutes } from './modules/reports/report.routes.js';
import { sessionRoutes } from './modules/sessions/session.routes.js';
import { staffRoutes } from './modules/staff/staff.routes.js';
import { tableRoutes } from './modules/tables/table.routes.js';
import { takeawayRoutes } from './modules/takeaway/takeaway.routes.js';
import { openApi } from './openapi.js';

export function createApp(): Express {
  const app = express();

  // Frontend production build directory
  const frontendDist = resolve(dirname(fileURLToPath(import.meta.url)), '../../../frontend/dist');

  app.disable('x-powered-by');
  app.set('trust proxy', env().TRUST_PROXY);
  app.use(pinoHttp({ logger, genReqId: () => randomUUID(), autoLogging: env().NODE_ENV !== 'test' }));
  app.use((req, res, next) => {
    res.set('X-Request-Id', requestId(req));
    next();
  });

  // Dish photos and logos come from ImageKit, or straight from the website an admin linked to.
  app.use(
    helmet({ contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:', 'blob:', 'https:'] } } }),
  );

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
    // Broken email does not stop the restaurant, so it is reported here without calling the site unhealthy.
    res.status(ready ? 200 : 503).json({ ok: ready, email: mailTrouble() ? 'failing' : 'ok' });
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

  app.use('/api/v1/outlets/:outletId/menu/import', express.json({ limit: '4mb' }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/v1', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  // API routes
  // A full list of addresses helps a developer, and nobody on the live site.
  if (env().NODE_ENV !== 'production')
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
  app.use(`${outlet}/takeaway`, takeawayRoutes);
  app.use(`${outlet}/bills`, billRoutes);
  app.use(`${outlet}/reports`, reportRoutes);
  app.use(outlet, outletRoutes);

  // Serve React/Vite production frontend
  // Built files have their content in their name, so a browser may keep them. A missing one is a real 404:
  // answering with the home page would hide that a new version is live.
  app.use(
    '/assets',
    express.static(resolve(frontendDist, 'assets'), { immutable: true, maxAge: '365d', index: false }),
  );
  app.use(express.static(frontendDist, { index: false }));

  // React SPA fallback for frontend routes
  app.use((req, res, next) => {
    if (
      req.method !== 'GET' ||
      req.path.startsWith('/api/') ||
      req.path.startsWith('/assets/') ||
      extname(req.path) !== '' ||
      req.path === '/health' ||
      req.path === '/ready'
    ) {
      return next();
    }

    res.set('Cache-Control', 'no-cache');
    const slug = /^\/m\/([a-z0-9-]{1,60})\/?$/i.exec(req.path)?.[1]?.toLowerCase();
    if (slug) {
      readFile(resolve(frontendDist, 'index.html'), 'utf8')
        .then((html) => menuPage(html, slug, env().APP_ORIGIN[0]!))
        .then((html) => void res.type('html').send(html), next);
      return;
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
