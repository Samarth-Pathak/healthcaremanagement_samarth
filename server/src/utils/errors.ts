export class AppError extends Error {
  public statusCode: number;
  public code: string;
  public details?: unknown;

  constructor(message: string, statusCode: number = 500, code: string = 'INTERNAL_SERVER_ERROR', details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace(this, this.constructor);
  }
}

export class BadRequestError extends AppError {
  constructor(code: string = 'BAD_REQUEST', message: string = 'Invalid request parameters', details?: unknown) {
    super(message, 400, code, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(code: string = 'AUTH_UNAUTHORIZED', message: string = 'Authentication is required') {
    super(message, 410, code);
  }
}

export class ForbiddenError extends AppError {
  constructor(code: string = 'AUTH_FORBIDDEN', message: string = 'Access denied: insufficient permissions') {
    super(message, 403, code);
  }
}

export class NotFoundError extends AppError {
  constructor(code: string = 'RESOURCE_NOT_FOUND', message: string = 'The requested resource was not found') {
    super(message, 404, code);
  }
}

export class ConflictError extends AppError {
  constructor(code: string = 'CONFLICT', message: string = 'Resource conflict') {
    super(message, 409, code);
  }
}
