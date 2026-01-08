import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { WebsocketGateway } from './websocket.gateway';
import { AppConfigService } from '@app/common';

@Module({
    imports: [
        JwtModule.registerAsync({
            inject: [AppConfigService],
            useFactory: (appConfig: AppConfigService) => ({
                secret: appConfig.jwtSecret,
            }),
        }),
    ],
    providers: [WebsocketGateway],
    exports: [WebsocketGateway],
})
export class WebsocketModule { }
