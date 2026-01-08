import { ArgumentsHost, Catch, Logger } from '@nestjs/common';
import { BaseWsExceptionFilter, WsException } from '@nestjs/websockets';
import { Socket } from 'socket.io';

@Catch(WsException)
export class WsExceptionFilter extends BaseWsExceptionFilter {
    private readonly logger = new Logger(WsExceptionFilter.name);

    catch(exception: WsException, host: ArgumentsHost): void {
        const client: Socket = host.switchToWs().getClient();
        const error = exception.getError();

        const errorResponse = {
            event: 'error',
            data: {
                message: typeof error === 'string' ? error : (error as Record<string, unknown>).message,
                timestamp: new Date().toISOString(),
            },
        };

        this.logger.error(`WebSocket Error: ${JSON.stringify(errorResponse)}`);
        client.emit('error', errorResponse);
    }
}
