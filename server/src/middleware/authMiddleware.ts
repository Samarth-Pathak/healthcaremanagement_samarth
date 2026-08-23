import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Role } from '@prisma/client';
import { UnauthorizedError, ForbiddenError } from '../utils/errors.js';
import { TokenPayload } from '../services/auth/authService.js';

export interface AuthRequest extends Request {
  user?: TokenPayload;
}

/**
 * Middleware to verify JWT from HTTP-Only cookie or Authorization header
 */
export function authenticate(req: AuthRequest, _res: Response, next: NextFunction): void {
  let token = req.cookies?.jwt;

  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    throw new UnauthorizedError('AUTH_UNAUTHORIZED', 'Authentication token is required.');
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
    req.user = decoded;
    next();
  } catch (err) {
    throw new UnauthorizedError('AUTH_INVALID_TOKEN', 'Session has expired or is invalid.');
  }
}

/**
 * Middleware to enforce role-based access control
 */
export function requireRole(...allowedRoles: Role[]) {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new UnauthorizedError('AUTH_UNAUTHORIZED', 'Authentication is required.');
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new ForbiddenError(
        'AUTH_FORBIDDEN',
        `Forbidden: Role ${req.user.role} does not have permission to access this resource.`
      );
    }

    next();
  };
}

/**
 * authorize(roles) — array-style alias for requireRole; supports authorize([Role.DOCTOR]) syntax
 */
export function authorize(allowedRoles: Role[]) {
  return requireRole(...allowedRoles);
}
