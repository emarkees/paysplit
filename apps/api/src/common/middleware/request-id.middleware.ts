import { randomUUID } from 'node:crypto';
import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

const SAFE_REQUEST_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;
export const REQUEST_ID_HEADER = 'x-request-id';

export interface RequestWithContext extends Request {
  requestId?: string;
}

/**
 * Assigns a validated correlation ID to every incoming HTTP request and echoes
 * it on the response so logs, errors, and audit trails can be traced end to end.
 */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: RequestWithContext, res: Response, next: NextFunction): void {
    const incomingHeader = req.header(REQUEST_ID_HEADER);
    const requestId =
      incomingHeader && SAFE_REQUEST_ID_REGEX.test(incomingHeader)
        ? incomingHeader
        : randomUUID();

    req.requestId = requestId;
    res.setHeader(REQUEST_ID_HEADER, requestId);
    next();
  }
}
