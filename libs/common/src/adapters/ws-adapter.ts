import { IoAdapter } from '@nestjs/platform-socket.io';
import { INestApplicationContext, Logger } from '@nestjs/common';
import { ServerOptions } from 'socket.io';
import { AppConfigService } from '@app/common';

export class WsAdapter extends IoAdapter {
    private readonly logger = new Logger(WsAdapter.name);

    constructor(private app: INestApplicationContext) {
        super(app);
    }

    createIOServer(port: number, options?: ServerOptions): any {
        const corsOrigin = this.app.get(AppConfigService).corsOrigin;

        const serverOptions = {
            ...options,
            cors: {
                origin: corsOrigin,
                credentials: true,
            },
        };

        const server = super.createIOServer(port, serverOptions);
        this.logger.log(`WebSocket adapter initialized with origin: ${corsOrigin}`);
        return server;
    }
}
