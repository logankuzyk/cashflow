import { type ZodError } from 'zod';

type AppErrorCode =
  | 'ALREADY_EXISTS'
  | 'CONFLICT'
  | 'DRIVE_ERROR'
  | 'FORBIDDEN'
  | 'GEMINI_ERROR'
  | 'INTERNAL'
  | 'NOT_FOUND'
  | 'OAUTH_ERROR'
  | 'UNAUTHORIZED'
  | 'VALIDATION_ERROR';

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly details?: Record<string, unknown> | ZodError;
  readonly statusCode: number;

  constructor({
    code,
    details,
    message,
    statusCode,
  }: {
    code: AppErrorCode;
    details?: Record<string, unknown> | ZodError;
    message: string;
    statusCode: number;
  }) {
    super(message);
    this.code = code;
    this.details = details;
    this.name = 'AppError';
    this.statusCode = statusCode;
  }

  static badRequest(message: string, details?: Record<string, unknown> | ZodError): AppError {
    return new AppError({ code: 'VALIDATION_ERROR', details, message, statusCode: 400 });
  }

  static conflict(message: string, details?: Record<string, unknown>): AppError {
    return new AppError({ code: 'CONFLICT', details, message, statusCode: 409 });
  }

  static driveError(message: string, details?: Record<string, unknown>): AppError {
    return new AppError({ code: 'DRIVE_ERROR', details, message, statusCode: 502 });
  }

  static forbidden(message: string): AppError {
    return new AppError({ code: 'FORBIDDEN', message, statusCode: 403 });
  }

  static geminiError(message: string, details?: Record<string, unknown>): AppError {
    return new AppError({ code: 'GEMINI_ERROR', details, message, statusCode: 502 });
  }

  static internal(message: string): AppError {
    return new AppError({ code: 'INTERNAL', message, statusCode: 500 });
  }

  static notFound(message: string): AppError {
    return new AppError({ code: 'NOT_FOUND', message, statusCode: 404 });
  }

  static unauthorized(message: string): AppError {
    return new AppError({ code: 'UNAUTHORIZED', message, statusCode: 401 });
  }
}
