import {
    WebSocketGateway,
    WebSocketServer,
    OnGatewayInit,
    OnGatewayConnection,
    OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Logger, UseFilters } from '@nestjs/common';
import { Server } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { WsExceptionFilter } from '@app/common';
import { AuthenticatedSocket } from './types';

@WebSocketGateway({
    namespace: '/ws',
})
@UseFilters(new WsExceptionFilter())
export class WebsocketGateway
    implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
    @WebSocketServer()
    server: Server;

    private readonly logger = new Logger(WebsocketGateway.name);
    private connectedClients: Map<string, AuthenticatedSocket> = new Map();

    constructor(private readonly jwtService: JwtService) { }

    afterInit(): void {
        this.logger.log('WebSocket Gateway initialized');
    }

    async handleConnection(client: AuthenticatedSocket): Promise<void> {
        try {
            const token = this.extractToken(client);

            if (token) {
                const payload = await this.jwtService.verifyAsync(token);
                client.data.user = payload;
                this.logger.log(`Client connected: ${client.id} (User: ${payload.email})`);
            } else {
                this.logger.log(`Client connected: ${client.id} (Anonymous)`);
            }

            this.connectedClients.set(client.id, client);

            client.emit('connected', {
                message: 'Successfully connected to WebSocket server',
                clientId: client.id,
                timestamp: new Date().toISOString(),
            });
        } catch (error) {
            this.logger.error(`Connection error: ${error}`);
            client.emit('error', { message: 'Authentication failed' });
            client.disconnect();
        }
    }

    handleDisconnect(client: AuthenticatedSocket): void {
        this.connectedClients.delete(client.id);
        this.logger.log(`Client disconnected: ${client.id}`);
    }

    getConnectedClientsCount(): number {
        return this.connectedClients.size;
    }

    private extractToken(client: AuthenticatedSocket): string | undefined {
        const authHeader =
            client.handshake?.auth?.token || client.handshake?.headers?.authorization;

        if (!authHeader) {
            return undefined;
        }

        if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
            return authHeader.slice(7);
        }

        return authHeader as string;
    }
}
