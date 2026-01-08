import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { WebsocketModule } from './modules/websocket/websocket.module';
import { EventsModule } from './modules/events/events.module';
import { WorkersModule } from './modules/workers/workers.module';
import { PreferencesModule } from './modules/preferences/preferences.module';
import { TemplatesModule } from './modules/templates/templates.module';
import { DlqModule } from './modules/dlq/dlq.module';
import {
    JwtAuthGuard,
    RolesGuard,
    AppConfigModule,
    PrismaModule,
    SnsModule,
    SqsModule,
    ObservabilityModule,
    CorrelationInterceptor,
} from '@app/common';
import { AppController } from './app.controller';

@Module({
    imports: [
        // Core Configuration
        AppConfigModule.forRoot(),
        PrismaModule,

        // AWS Services
        SnsModule,
        SqsModule,

        // Observability
        ObservabilityModule,

        // Auth & Users
        AuthModule,
        UsersModule,
        WebsocketModule,

        // Notification Engine
        EventsModule,
        WorkersModule,
        PreferencesModule,
        TemplatesModule,
        DlqModule,
    ],
    controllers: [AppController],
    providers: [
        // Global JWT Authentication Guard
        {
            provide: APP_GUARD,
            useClass: JwtAuthGuard,
        },
        // Global Roles Authorization Guard
        {
            provide: APP_GUARD,
            useClass: RolesGuard,
        },
        // Correlation ID Interceptor for distributed tracing
        {
            provide: APP_INTERCEPTOR,
            useClass: CorrelationInterceptor,
        },
    ],
})
export class AppModule { }
