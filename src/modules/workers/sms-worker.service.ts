import { Injectable, Logger } from '@nestjs/common';
import { SqsService } from '@app/common';
import { PrismaService } from '@app/common';
import { AppConfigService } from '@app/common';
import { BaseWorkerService, NotificationPayload, ProcessedMessage } from './base-worker.service';
import { NotificationChannel } from '@app/common/prisma';

@Injectable()
export class SmsWorkerService extends BaseWorkerService {
    protected readonly logger = new Logger(SmsWorkerService.name);
    protected readonly channel = NotificationChannel.SMS;
    protected readonly queueName = SqsService.SMS_QUEUE;

    constructor(
        sqsService: SqsService,
        prisma: PrismaService,
        appConfigService: AppConfigService,
    ) {
        super(sqsService, prisma, appConfigService);
    }

    /**
     * Process SMS notification.
     * In production, this would integrate with an SMS provider like Twilio, SNS, etc.
     */
    protected async processNotification(payload: NotificationPayload): Promise<ProcessedMessage> {
        const { eventId, correlationId, eventType, payload: eventPayload } = payload;

        const recipientPhone = eventPayload.phone as string | undefined;

        if (!recipientPhone) {
            return {
                success: false,
                eventId,
                correlationId,
                error: 'No recipient phone number provided in payload',
            };
        }

        try {
            // Get the active template for this event type
            const template = await this.prisma.notificationTemplate.findFirst({
                where: {
                    eventType: eventType as any,
                    channel: NotificationChannel.SMS,
                    isActive: true,
                },
                orderBy: { version: 'desc' },
            });

            // Render the template (or use default)
            const message = template?.body
                ? this.renderTemplate(template.body, eventPayload)
                : this.getDefaultMessage(eventType, eventPayload);

            // Mock SMS sending - in production, integrate with SMS provider
            this.logger.log({
                message: 'Sending SMS (mocked)',
                eventId,
                correlationId,
                to: recipientPhone,
                body: message.substring(0, 50) + '...',
            });

            // Simulate network latency
            await this.sleep(150);

            // Simulate occasional failures for testing
            if (Math.random() < 0.05) {
                throw new Error('Simulated SMS provider failure');
            }

            this.logger.log({
                message: 'SMS sent successfully (mocked)',
                eventId,
                correlationId,
                to: recipientPhone,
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
                error: error instanceof Error ? error.message : 'SMS sending failed',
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

    private getDefaultMessage(eventType: string, data: Record<string, unknown>): string {
        const messages: Record<string, string> = {
            UserRegistered: `Welcome! Your account has been created.`,
            PasswordResetRequested: `Your password reset code is: ${data.code || '******'}`,
            OrderPlaced: `Order #${data.orderId || 'N/A'} confirmed!`,
            PaymentFailed: `Payment failed for order #${data.orderId || 'N/A'}. Please retry.`,
            SystemAlert: `Alert: ${data.message || 'Check your account.'}`,
        };
        return messages[eventType] || 'You have a new notification.';
    }
}
