import 'express';

declare global {
  namespace Express {
    interface UserPayload {
      id: string;
      userId?: string;
      email: string;
      role: string;
      organisationId: string;
      name?: string;
    }

    interface Request {
      user?: UserPayload;
      organisationId?: string;
    }
  }
}
