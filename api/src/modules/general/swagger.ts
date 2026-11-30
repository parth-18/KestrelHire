import { Router, Request, Response } from 'express';

const router = Router();

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Kestrel Hire API',
    version: '1.0.0',
    description: 'Multi-tenant B2B Recruitment & Candidate Management Platform API',
  },
  servers: [{ url: '/api/v1', description: 'API v1' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/auth/login': { post: { summary: 'Login with email and password', security: [], tags: ['Auth'] } },
    '/auth/logout': { post: { summary: 'Logout current user', tags: ['Auth'] } },
    '/auth/me': { get: { summary: 'Get authenticated user profile', tags: ['Auth'] } },
    '/jobs': { get: { summary: 'List organisation jobs', tags: ['Jobs'] } },
    '/jobs/{jobId}': { get: { summary: 'Get job details', tags: ['Jobs'] } },
    '/applications': {
      get: { summary: 'List applications with filters, sorting, pagination', tags: ['Applications'] },
      post: { summary: 'Create application', tags: ['Applications'] },
    },
    '/applications/{applicationId}': {
      get: { summary: 'Get application detail', tags: ['Applications'] },
      patch: { summary: 'Update application/candidate details', tags: ['Applications'] },
    },
    '/applications/{applicationId}/stage': { patch: { summary: 'Change application stage', tags: ['Workflow'] } },
    '/applications/{applicationId}/rejection': { patch: { summary: 'Reject application with reason', tags: ['Workflow'] } },
    '/applications/{applicationId}/withdraw': { patch: { summary: 'Withdraw application', tags: ['Workflow'] } },
    '/applications/{applicationId}/hire': { patch: { summary: 'Hire application', tags: ['Workflow'] } },
    '/applications/{applicationId}/assign': {
      post: { summary: 'Assign interviewer', tags: ['Interviews'] },
      patch: { summary: 'Reassign interviewer', tags: ['Interviews'] },
    },
    '/applications/{applicationId}/feedback': {
      post: { summary: 'Submit interview feedback (score 1-5, notes)', tags: ['Interviews'] },
      get: { summary: 'Get interview feedback', tags: ['Interviews'] },
    },
    '/applications/{applicationId}/government-id': {
      post: { summary: 'Record government ID at Offer stage', tags: ['Government ID'] },
      get: { summary: 'View government ID (Admin / owning Recruiter only)', tags: ['Government ID'] },
      patch: { summary: 'Update government ID', tags: ['Government ID'] },
    },
    '/applications/{applicationId}/resume': {
      post: { summary: 'Upload PDF résumé (max 10 MB)', tags: ['Résumé'] },
      get: { summary: 'Download/view PDF résumé', tags: ['Résumé'] },
    },
    '/applications/{applicationId}/resume/status': { get: { summary: 'Get résumé processing status', tags: ['Résumé'] } },
    '/applications/{applicationId}/resume/reprocess': { post: { summary: 'Reprocess résumé extraction', tags: ['Résumé'] } },
    '/applications/{applicationId}/audit': { get: { summary: 'Get application audit logs', tags: ['Audit'] } },
    '/audit': { get: { summary: 'Get organisation audit logs (Admin only)', tags: ['Audit'] } },
    '/dashboard/summary': { get: { summary: 'Get dashboard summary metrics', tags: ['Dashboard'] } },
    '/dashboard/stages': { get: { summary: 'Get stage counts per job', tags: ['Dashboard'] } },
    '/dashboard/stage-duration': { get: { summary: 'Get average stage duration', tags: ['Dashboard'] } },
    '/dashboard/stale': { get: { summary: 'Get stale application count', tags: ['Dashboard'] } },
    '/dashboard/feedback': { get: { summary: 'Get pending feedback per interviewer', tags: ['Dashboard'] } },
    '/users': {
      get: { summary: 'List organisation users', tags: ['Users'] },
      post: { summary: 'Create user (Admin only)', tags: ['Users'] },
    },
    '/users/{userId}/status': { patch: { summary: 'Enable/disable user (Admin only)', tags: ['Users'] } },
    '/users/import': { post: { summary: 'Bulk import users via CSV (Admin only)', tags: ['Users'] } },
    '/organisation/settings': {
      get: { summary: 'Get organisation settings', tags: ['Organisation'] },
      patch: { summary: 'Update timezone and stale threshold (Admin only)', tags: ['Organisation'] },
    },
    '/webhooks': {
      get: { summary: 'List registered webhooks (Admin only)', tags: ['Webhooks'] },
      post: { summary: 'Register webhook (Admin only)', tags: ['Webhooks'] },
    },
    '/webhooks/{webhookId}': {
      patch: { summary: 'Update webhook (Admin only)', tags: ['Webhooks'] },
      delete: { summary: 'Delete webhook (Admin only)', tags: ['Webhooks'] },
    },
    '/webhooks/{webhookId}/deliveries': { get: { summary: 'List webhook deliveries (Admin only)', tags: ['Webhooks'] } },
    '/webhooks/deliveries/retry': { post: { summary: 'Retry failed webhook deliveries (Admin only)', tags: ['Webhooks'] } },
    '/notifications': { get: { summary: 'Get user notifications', tags: ['Notifications'] } },
    '/notifications/trigger-summary': { post: { summary: 'Manually trigger summary emails (Admin only)', tags: ['Notifications'] } },
  },
};

router.get('/docs.json', (_req: Request, res: Response) => {
  res.json(openApiSpec);
});

router.get('/docs', (_req: Request, res: Response) => {
  res.type('html').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Kestrel Hire API Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.ui = SwaggerUIBundle({
      url: '/api/v1/docs.json',
      dom_id: '#swagger-ui',
    });
  </script>
</body>
</html>`);
});

export default router;
