import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { PinoLogger } from 'nestjs-pino';
import { RequestWithContext } from '../middleware/request-id.middleware';

interface ErrorBody {
  code?: string;
  message?: string | string[];
  errors?: unknown;
  [key: string]: unknown;
}

/**
 * Normalizes all HTTP and unhandled exceptions into a consistent JSON envelope
 * while preventing stack traces or internal DB/provider details from leaking.
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(
    private readonly logger: PinoLogger,
    private readonly configService: ConfigService,
  ) {
    this.logger.setContext(GlobalExceptionFilter.name);
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<RequestWithContext>();
    const res = ctx.getResponse<Response>();

    const requestId = req.requestId ?? null;
    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production';

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const rawResponse = exception.getResponse();
      const parsed = this.parseHttpExceptionBody(rawResponse, status);

      if (status >= 500) {
        this.logger.error(
          {
            requestId,
            path: req.url,
            method: req.method,
            status,
            err: exception,
          },
          'HTTP 5xx exception',
        );
      } else {
        this.logger.warn(
          {
            requestId,
            path: req.url,
            method: req.method,
            status,
            code: parsed.code,
          },
          'HTTP 4xx exception',
        );
      }

      res.status(status).json({
        success: false,
        error: {
          code: parsed.code,
          message:
            status >= 500 &&
            isProduction &&
            parsed.code !== 'VERIFICATION_EMAIL_FAILED'
              ? 'An unexpected internal error occurred.'
              : parsed.message,
          ...(parsed.details !== undefined ? { details: parsed.details } : {}),
          requestId,
          timestamp: new Date().toISOString(),
          path: req.url,
        },
      });
      return;
    }

    this.logger.error(
      {
        requestId,
        path: req.url,
        method: req.method,
        err: exception instanceof Error ? exception : String(exception),
      },
      'Unhandled exception',
    );

    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: isProduction
          ? 'An unexpected internal error occurred.'
          : exception instanceof Error
            ? exception.message
            : 'Internal server error',
        requestId,
        timestamp: new Date().toISOString(),
        path: req.url,
      },
    });
  }

  private parseHttpExceptionBody(
    raw: string | object,
    status: number,
  ): { code: string; message: string; details?: unknown } {
    if (typeof raw === 'string') {
      return {
        code: this.defaultCodeForStatus(status),
        message: raw,
      };
    }

    const body = raw as ErrorBody;
    const code =
      typeof body.code === 'string'
        ? body.code
        : this.defaultCodeForStatus(status);

    let message = 'Request failed.';
    let details: unknown = body.errors;

    if (typeof body.message === 'string') {
      message = body.message;
    } else if (Array.isArray(body.message)) {
      message = 'Validation failed.';
      details = details ?? body.message;
    }

    return { code, message, details };
  }

  private defaultCodeForStatus(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return 'BAD_REQUEST';
      case HttpStatus.UNAUTHORIZED:
        return 'UNAUTHORIZED';
      case HttpStatus.FORBIDDEN:
        return 'FORBIDDEN';
      case HttpStatus.NOT_FOUND:
        return 'NOT_FOUND';
      case HttpStatus.CONFLICT:
        return 'CONFLICT';
      case HttpStatus.TOO_MANY_REQUESTS:
        return 'RATE_LIMIT_EXCEEDED';
      default:
        return `HTTP_${status}`;
    }
  }
}
