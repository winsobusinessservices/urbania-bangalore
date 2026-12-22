import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import { env } from './config/env.js';
import { uploadDir } from './middleware/upload.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { requireAdmin } from './middleware/auth.js';
import swaggerUi from 'swagger-ui-express';
import { openapi } from './docs/openapi.js';
import { notFound, errorHandler } from './middleware/error.js';
import publicRoutes from './modules/public.js';
import estimateRoutes from './modules/estimate.js';
import availability from './modules/availability.js';
import auth from './modules/auth.js';
import fleet from './modules/fleet.js';
import content from './modules/content.js';
import pricing from './modules/pricing.js';
import dashboard from './modules/dashboard.js';
import adminSite from './modules/adminSite.js';
import notifications from './modules/notifications.js';
import { publicRouter as bookingPublic, adminRouter as bookingAdmin } from './modules/bookings.js';

export const app = express();
app.set('trust proxy', 1);
// API docs: mounted before helmet (Swagger UI needs inline scripts). Off in production unless ENABLE_DOCS=true.
if (!env.isProd || process.env.ENABLE_DOCS === 'true') {
  app.get('/api/docs.json', (_q, res) => res.json(openapi));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: 'Urbania API Docs', swaggerOptions: { persistAuthorization: true } }));
}

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: env.corsOrigins }));
app.use(express.json({ limit: '100kb' }));
if (!env.isProd) app.use(morgan('dev'));
app.use('/uploads', express.static(uploadDir, { maxAge: '7d' }));
app.use('/api', apiLimiter);

app.get('/api/health', (_q, res) => res.json({ ok: true }));

// public
app.use('/api', publicRoutes);
app.use('/api', estimateRoutes);
app.use('/api/availability', availability);
app.use('/api/bookings', bookingPublic);

// admin (every route below requires a valid admin token; role checks are per-route)
app.use('/api/admin/auth', auth);
app.use('/api/admin/bookings', bookingAdmin);
app.use('/api/admin/dashboard', requireAdmin, dashboard);
app.use('/api/admin/notifications', requireAdmin, notifications);
app.use('/api/admin/site', requireAdmin, adminSite);
app.use('/api/admin/vehicles', requireAdmin, fleet);
app.use('/api/admin/pricing', requireAdmin, pricing);
app.use('/api/admin', requireAdmin, content);

app.use(notFound);
app.use(errorHandler);
