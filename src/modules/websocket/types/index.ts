import { Socket } from 'socket.io';

export interface AuthenticatedSocket extends Socket {
    data: {
        user?: {
            sub: string;
            email: string;
            role: string;
        };
    };
}

export interface ConnectionResponse {
    message: string;
    clientId: string;
    timestamp: string;
}
