import { Injectable, Logger } from '@nestjs/common';
import { SqsService } from '@app/common';
import { PrismaService } from '@app/common';
import { AppConfigService } from '@app/common';
import { BaseWorkerService, NotificationPayload, ProcessedMessage } from './base-worker.service';
import { NotificationChannel } from '@app/common/prisma';

@Injectable()
export class EmailWorkerService extends BaseWorkerService {
    protected readonly logger = new Logger(EmailWorkerService.name);
    protected readonly channel = NotificationChannel.EMAIL;
    protected readonly queueName = SqsService.EMAIL_QUEUE;

    constructor(
        sqsService: SqsService,
        prisma: PrismaService,
        appConfigService: AppConfigService,
    ) {
        super(sqsService, prisma, appConfigService);
    }

    /**
     * Process email notification.
     * In production, this would integrate with an email provider like SendGrid, SES, etc.
     */
    protected async processNotification(payload: NotificationPayload): Promise<ProcessedMessage> {
        const { eventId, correlationId, eventType, payload: eventPayload } = payload;

        const recipientEmail = eventPayload.email as string | undefined;

        if (!recipientEmail) {
            return {
                success: false,
                eventId,
                correlationId,
                error: 'No recipient email provided in payload',
            };
        }

        try {
            // Get the active template for this event type
            const template = await this.prisma.notificationTemplate.findFirst({
                where: {
                    eventType: eventType as any,
                    channel: NotificationChannel.EMAIL,
                    isActive: true,
                },
                orderBy: { version: 'desc' },
            });

            // Render the template (or use default)
            const subject = template?.subject || this.getDefaultSubject(eventType);
            const body = template?.body
                ? this.renderTemplate(template.body, eventPayload)
                : this.getDefaultBody(eventType, eventPayload);

            // Mock email sending - in production, integrate with email provider
            this.logger.log({
                message: 'Sending email (mocked)',
                eventId,
                correlationId,
                to: recipientEmail,
                subject,
            });

            // Simulate network latency
            await this.sleep(100);

            // Simulate occasional failures for testing
            if (Math.random() < 0.05) {
                throw new Error('Simulated email provider failure');
            }

            this.logger.log({
                message: 'Email sent successfully (mocked)',
                eventId,
                correlationId,
                to: recipientEmail,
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
                error: error instanceof Error ? error.message : 'Email sending failed',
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

    private getDefaultSubject(eventType: string): string {
        const subjects: Record<string, string> = {
            UserRegistered: 'Welcome to our platform!',
            PasswordResetRequested: 'Password Reset Request',
            OrderPlaced: 'Order Confirmation',
            PaymentFailed: 'Payment Failed - Action Required',
            SystemAlert: 'System Alert',
        };
        return subjects[eventType] || 'Notification';
    }

    private getDefaultBody(eventType: string, data: Record<string, unknown>): string {
        const bodies: Record<string, string> = {
            UserRegistered: `Hello ${data.name || 'User'},\n\nWelcome to our platform! Your account has been created successfully.`,
            PasswordResetRequested: `Hello,\n\nWe received a request to reset your password. Click here to reset it.`,
            OrderPlaced: `Your order #${data.orderId || 'N/A'} has been placed successfully.`,
            PaymentFailed: `Your payment for order #${data.orderId || 'N/A'} has failed. Please update your payment method.`,
            SystemAlert: `System Alert: ${data.message || 'An important system event occurred.'}`,
        };
        return bodies[eventType] || 'You have a new notification.';
    }
}
