import { Injectable, Logger } from '@nestjs/common';
import { SqsService } from '@app/common';
import { PrismaService } from '@app/common';
import { AppConfigService } from '@app/common';
import { BaseWorkerService, NotificationPayload, ProcessedMessage } from './base-worker.service';
import { NotificationChannel } from '@app/common/prisma';

@Injectable()
export class PushWorkerService extends BaseWorkerService {
    protected readonly logger = new Logger(PushWorkerService.name);
    protected readonly channel = NotificationChannel.PUSH;
    protected readonly queueName = SqsService.PUSH_QUEUE;

    constructor(
        sqsService: SqsService,
        prisma: PrismaService,
        appConfigService: AppConfigService,
    ) {
        super(sqsService, prisma, appConfigService);
    }

    /**
     * Process push notification.
     * In production, this would integrate with FCM, APNs, etc.
     */
    protected async processNotification(payload: NotificationPayload): Promise<ProcessedMessage> {
        const { eventId, correlationId, eventType, payload: eventPayload } = payload;

        const userId = eventPayload.userId as string | undefined;

        if (!userId) {
            return {
                success: false,
                eventId,
                correlationId,
                error: 'No userId provided in payload for push notification',
            };
        }

        try {
            // Get the active template for this event type
            const template = await this.prisma.notificationTemplate.findFirst({
                where: {
                    eventType: eventType as any,
                    channel: NotificationChannel.PUSH,
                    isActive: true,
                },
                orderBy: { version: 'desc' },
            });

            // Build push notification payload
            const title = template?.subject || this.getDefaultTitle(eventType);
            const body = template?.body
                ? this.renderTemplate(template.body, eventPayload)
                : this.getDefaultBody(eventType, eventPayload);

            // Mock push notification - in production, send to FCM/APNs
            this.logger.log({
                message: 'Sending push notification (mocked)',
                eventId,
                correlationId,
                userId,
                title,
            });

            // Simulate network latency
            await this.sleep(80);

            // Simulate occasional failures for testing
            if (Math.random() < 0.03) {
                throw new Error('Simulated push notification failure');
            }

            this.logger.log({
                message: 'Push notification sent successfully (mocked)',
                eventId,
                correlationId,
                userId,
            });

            return {
                success: true,
                eventId,
                correlationId,
            };
        } catch (error) {
            return {
                success: false,
                eventId,
                correlationId,
                error: error instanceof Error ? error.message : 'Push notification failed',
            };
        }
    }

    /**
     * Simple template rendering with {{variable}} syntax
     */
    private renderTemplate(template: string, data: Record<string, unknown>): string {
        return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
            return String(data[key] ?? '');
        });
    }

    private getDefaultTitle(eventType: string): string {
        const titles: Record<string, string> = {
            UserRegistered: 'Welcome!',
            PasswordResetRequested: 'Password Reset',
            OrderPlaced: 'Order Confirmed',
            PaymentFailed: 'Payment Issue',
            SystemAlert: 'System Alert',
        };
        return titles[eventType] || 'Notification';
    }

    private getDefaultBody(eventType: string, data: Record<string, unknown>): string {
        const bodies: Record<string, string> = {
            UserRegistered: 'Your account has been created successfully!',
            PasswordResetRequested: 'Tap to reset your password.',
            OrderPlaced: `Order #${data.orderId || 'N/A'} is confirmed.`,
            PaymentFailed: 'Please update your payment method.',
            SystemAlert: String(data.message || 'Please check your account.'),
        };
        return bodies[eventType] || 'You have a new notification.';
    }
}
