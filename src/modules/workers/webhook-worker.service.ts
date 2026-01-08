import { Injectable, Logger } from '@nestjs/common';
import { SqsService, PrismaService, AppConfigService, NotificationChannel } from '@app/common';
import { BaseWorkerService, NotificationPayload, ProcessedMessage } from './base-worker.service';

@Injectable()
export class WebhookWorkerService extends BaseWorkerService {
    protected readonly logger = new Logger(WebhookWorkerService.name);
    protected readonly channel = NotificationChannel.WEBHOOK;
    protected readonly queueName = SqsService.WEBHOOK_QUEUE;

    constructor(
        sqsService: SqsService,
        prisma: PrismaService,
        appConfigService: AppConfigService,
    ) {
        super(sqsService, prisma, appConfigService);
    }

    /**
     * Process webhook notification.
     * In production, this would make HTTP POST requests to registered webhook URLs.
     */
    protected async processNotification(payload: NotificationPayload): Promise<ProcessedMessage> {
        const { eventId, correlationId, eventType, payload: eventPayload, timestamp } = payload;

        const webhookUrl = eventPayload.webhookUrl as string | undefined;

        if (!webhookUrl) {
            // For webhooks, we may want to look up registered endpoints
            this.logger.debug({
                message: 'No webhookUrl in payload, skipping webhook delivery',
                eventId,
                correlationId,
            });

            return {
                success: true, // Consider this a success since no webhook was intended
                eventId,
                correlationId,
            };
        }

        try {
            // Build webhook payload
            const webhookPayload = {
                eventId,
                eventType,
                timestamp,
                correlationId,
                data: eventPayload,
            };

            // Mock webhook sending - in production, make actual HTTP request
            this.logger.log({
                message: 'Sending webhook (mocked)',
                eventId,
                correlationId,
                url: webhookUrl,
            });

            // Simulate network latency
            await this.sleep(200);

            // Simulate occasional failures for testing (webhooks fail more often)
            if (Math.random() < 0.1) {
                throw new Error('Simulated webhook delivery failure (timeout or 5xx)');
            }

            this.logger.log({
                message: 'Webhook delivered successfully (mocked)',
                eventId,
                correlationId,
                url: webhookUrl,
                responseStatus: 200,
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
                error: error instanceof Error ? error.message : 'Webhook delivery failed',
            };
        }
    }
}
