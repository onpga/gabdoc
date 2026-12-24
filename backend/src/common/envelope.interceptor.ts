import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';

@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{ url?: string }>();
    if (!req.url?.startsWith('/api/v1')) {
      return next.handle();
    }
    return next.handle().pipe(
      map((data) => ({
        data,
        meta: {},
        error: null,
      })),
    );
  }
}