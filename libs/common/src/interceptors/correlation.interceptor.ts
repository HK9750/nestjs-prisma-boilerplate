import {
    Injectable,
    NestInterceptor,
    ExecutionContext,
    CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

export const CORRELATION_ID_HEADER = 'x-correlation-id';

/**
 * Interceptor that ensures every request has a correlation ID.
 * If none is provided, generates a new one.
 */
@Injectable()
export class CorrelationInterceptor implements NestInterceptor {
    intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
        const request = context.switchToHttp().getRequest();
        const response = context.switchToHttp().getResponse();

        // Get or generate correlation ID
        let correlationId = request.headers[CORRELATION_ID_HEADER];

        if (!correlationId) {
            correlationId = uuidv4();
            request.headers[CORRELATION_ID_HEADER] = correlationId;
        }

        // Add correlation ID to response headers
        response.setHeader(CORRELATION_ID_HEADER, correlationId);

        // Store in request for access by services
        request.correlationId = correlationId;

        return next.handle();
    }
}
