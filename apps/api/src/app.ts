import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFoundHandler.js';
import { attendanceRouter } from './modules/attendance/attendance.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { branchesRouter } from './modules/branches/branches.routes.js';
import { companiesRouter } from './modules/companies/companies.routes.js';
import { employeesRouter } from './modules/employees/employees.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { internsRouter } from './modules/interns/interns.routes.js';
import { membershipsRouter } from './modules/memberships/memberships.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { platformAdminRouter } from './modules/platform-admin/platform-admin.routes.js';
import { reportsRouter } from './modules/reports/reports.routes.js';
import { membershipsRbacRouter, rolesRouter } from './modules/roles-permissions/roles.routes.js';
import { publicPlansRouter } from './modules/subscriptions/public-plans.routes.js';
import { subscriptionsRouter } from './modules/subscriptions/subscriptions.routes.js';

export function createApp(): express.Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.corsAllowedOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  app.use(`${env.API_PREFIX}/health`, healthRouter);
  app.use(`${env.API_PREFIX}/public`, publicPlansRouter);
  app.use(`${env.API_PREFIX}/auth`, authRouter);
  app.use(`${env.API_PREFIX}/companies`, companiesRouter);
  app.use(`${env.API_PREFIX}/branches`, branchesRouter);
  app.use(`${env.API_PREFIX}/interns`, internsRouter);
  app.use(`${env.API_PREFIX}/employees`, employeesRouter);
  app.use(`${env.API_PREFIX}/attendance`, attendanceRouter);
  app.use(`${env.API_PREFIX}/roles`, rolesRouter);
  app.use(`${env.API_PREFIX}/memberships`, membershipsRouter);
  app.use(`${env.API_PREFIX}/memberships`, membershipsRbacRouter);
  app.use(`${env.API_PREFIX}/subscriptions`, subscriptionsRouter);
  app.use(`${env.API_PREFIX}/reports`, reportsRouter);
  app.use(`${env.API_PREFIX}/notifications`, notificationsRouter);
  app.use(`${env.API_PREFIX}/platform`, platformAdminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
