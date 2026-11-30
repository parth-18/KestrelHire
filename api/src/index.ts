import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './modules/auth/routes';
import jobsRoutes from './modules/jobs/routes';
import applicationsRoutes from './modules/applications/routes';
import dashboardRoutes from './modules/dashboard/routes';
import usersRoutes from './modules/users/routes';
import organisationRoutes from './modules/organisation/routes';
import webhooksRoutes from './modules/webhooks/routes';
import notificationsRoutes from './modules/notifications/routes';
import generalRoutes from './modules/general/routes';
import candidatesRoutes from './modules/candidates/routes';
import interviewsRoutes from './modules/interviews/routes';
import workflowRoutes from './modules/workflow/routes';
import resumesRoutes from './modules/resumes/routes';
import governmentIdRoutes from './modules/government-id/routes';
import auditRoutes from './modules/audit/routes';
import swaggerRoutes from './modules/general/swagger';
import { errorHandler } from './middleware/errorHandler';
import { logger } from './utils/logger';
import prisma from './database/prismaClient';

dotenv.config();
const app = express();

const PORT = process.env.API_URL?.replace('http://localhost:', '') || 8000;

// Middleware
app.use(cors({
  origin: process.env.APP_URL || 'http://localhost:3000',
  credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check endpoint (public)
app.use('/api/health', generalRoutes);

// Public API docs (Swagger/OpenAPI)
app.use('/api/v1', swaggerRoutes);

// API routes (all require auth except login/health/docs)
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/jobs', jobsRoutes);
app.use('/api/v1/applications', interviewsRoutes);
app.use('/api/v1/applications', workflowRoutes);
app.use('/api/v1/applications', resumesRoutes);
app.use('/api/v1/applications', governmentIdRoutes);
app.use('/api/v1/applications', applicationsRoutes);
app.use('/api/v1/candidates', candidatesRoutes);
app.use('/api/v1/dashboard', dashboardRoutes);
app.use('/api/v1/users', usersRoutes);
app.use('/api/v1/organisation', organisationRoutes);
app.use('/api/v1/webhooks', webhooksRoutes);
app.use('/api/v1/notifications', notificationsRoutes);
app.use('/api/v1', auditRoutes);

// Error handling
app.use(errorHandler);

export default app;

// Start server
import http from 'http';

const server = http.createServer(app);

server.listen(PORT, () => {
  logger.info(`🚀 Server running on port ${PORT}`);
  logger.info(`🌐 API: http://localhost:${PORT}`);

  prisma.$connect()
    .then(() => logger.info('✅ Database connected'))
    .catch((err) => {
      logger.error('❌ Database connection failed:', err);
    });
});

export { server };
