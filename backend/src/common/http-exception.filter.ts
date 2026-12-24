import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';

@Catch()
export class V1HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { url?: string }>();

    if (!req.url?.startsWith('/api/v1')) {
      if (exception instanceof HttpException) {
        const status = exception.getStatus();
        const body = exception.getResponse();
        return res.status(status).json(body);
      }
      console.error(exception);
      return res.status(500).json({ statusCode: 500, message: 'Internal server error' });
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const raw = exception.getResponse();
      let message = exception.message;
      let details: unknown = undefined;
      let code = `HTTP_${status}`;

      if (typeof raw === 'object' && raw !== null) {
        const o = raw as Record<string, unknown>;
        if (o.message) {
          message = Array.isArray(o.message) ? o.message.join(', ') : String(o.message);
        }
        if (o.code && typeof o.code === 'string') code = o.code;
        if ('details' in o) details = o.details;
      }

      if (status === 409) code = code === `HTTP_${status}` ? 'CONFLICT' : code;
      if (status === 403) code = code === `HTTP_${status}` ? 'FORBIDDEN' : code;
      if (status === 401) code = 'UNAUTHORIZED';

      return res.status(status).json({
        data: null,
        meta: {},
        error: { code, message, details },
      });
    }

    console.error(exception);
    return res.status(500).json({
      data: null,
      meta: {},
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Erreur serveur',
        details: undefined,
      },
    });
  }
}