import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { SqsService, ReceivedMessage } from '@app/common';
import { PrismaService } from '@app/common';
import { AppConfigService } from '@app/common';
import { NotificationChannel, NotificationStatus } from '@app/common/prisma';

export interface ProcessedMessage {
    success: boolean;
    eventId: string;
    correlationId: string;
    error?: string;
}

export interface NotificationPayload {
    eventId: string;
    eventType: string;
    sourceService: string;
    timestamp: string;
    payload: Record<string, unknown>;
    correlationId: string;
    priority: 'HIGH' | 'NORMAL' | 'LOW';
}

/**
 * Abstract base class for all notification workers.
 * Provides common functionality for polling, processing, and error handling.
 */
export abstract class BaseWorkerService implements OnModuleInit, OnModuleDestroy {
    protected abstract readonly logger: Logger;
    protected abstract readonly channel: NotificationChannel;
    protected abstract readonly queueName: string;

    private isRunning = false;
    private pollPromise: Promise<void> | null = null;

    constructor(
        protected readonly sqsService: SqsService,
        protected readonly prisma: PrismaService,
        protected readonly appConfigService: AppConfigService,
    ) { }

    async onModuleInit(): Promise<void> {
        this.logger.log(`Initializing ${this.channel} worker...`);
        this.startPolling();
    }

    async onModuleDestroy(): Promise<void> {
        this.logger.log(`Shutting down ${this.channel} worker...`);
        this.stopPolling();

        if (this.pollPromise) {
            await this.pollPromise;
        }
    }

    /**
     * Start the polling loop
     */
    protected startPolling(): void {
        if (this.isRunning) {
            return;
        }

        this.isRunning = true;
        this.pollPromise = this.pollLoop();
    }

    /**
     * Stop the polling loop
     */
    protected stopPolling(): void {
        this.isRunning = false;
    }

    /**
     * Main polling loop
     */
    private async pollLoop(): Promise<void> {
        while (this.isRunning) {
            try {
                await this.poll();
            } catch (error) {
                this.logger.error('Error in poll loop', error);
            }

            // Wait before next poll
            await this.sleep(this.appConfigService.workerPollIntervalMs);
        }
    }

    /**
     * Poll for messages and process them
     */
    private async poll(): Promise<void> {
        const queueUrl = await this.sqsService.getQueueUrl(this.queueName);

        if (!queueUrl) {
            this.logger.warn(`Queue not found: ${this.queueName}`);
            return;
        }

        const messages = await this.sqsService.receiveMessages(queueUrl, 10, 20);

        if (messages.length === 0) {
            return;
        }

        this.logger.debug(`Received ${messages.length} messages from ${this.queueName}`);

        for (const message of messages) {
            await this.processMessage(queueUrl, message);
        }
    }

    /**
     * Process a single message with idempotency and error handling
     */
    private async processMessage(queueUrl: string, message: ReceivedMessage): Promise<void> {
        let payload: NotificationPayload;

        try {
            payload = JSON.parse(message.body) as NotificationPayload;
        } catch (error) {
            this.logger.error('Failed to parse message body', { messageId: message.messageId });
            // Delete malformed messages
            await this.sqsService.deleteMessage(queueUrl, message.receiptHandle);
            return;
        }

        const { eventId, correlationId } = payload;

        this.logger.log({
            message: 'Processing notification',
            eventId,
            correlationId,
            channel: this.channel,
        });

        try {
            // Check for idempotency - has this already been processed?
            const existingLog = await this.prisma.notificationLog.findFirst({
                where: {
                    eventId,
                    channel: this.channel,
                    status: NotificationStatus.DELIVERED,
                },
            });

            if (existingLog) {
                this.logger.debug({
                    message: 'Message already processed (idempotency)',
                    eventId,
                    correlationId,
                    channel: this.channel,
                });
                await this.sqsService.deleteMessage(queueUrl, message.receiptHandle);
                return;
            }

            // Get or create processing log
            let log = await this.prisma.notificationLog.findFirst({
                where: {
                    eventId,
                    channel: this.channel,
                    status: NotificationStatus.PROCESSING,
                },
            });

            if (!log) {
                log = await this.prisma.notificationLog.create({
                    data: {
                        eventId,
                        channel: this.channel,
                        status: NotificationStatus.PROCESSING,
                        recipientId: payload.payload.userId as string | undefined,
                        recipientEmail: payload.payload.email as string | undefined,
                        recipientPhone: payload.payload.phone as string | undefined,
                    },
                });
            }

            // Process the notification (implemented by subclass)
            const result = await this.processNotification(payload);

            if (result.success) {
                // Update log to delivered
                await this.prisma.notificationLog.update({
                    where: { id: log.id },
                    data: {
                        status: NotificationStatus.DELIVERED,
                        processedAt: new Date(),
                    },
                });

                // Update event processedAt if not already set
                await this.prisma.notificationEvent.updateMany({
                    where: {
                        eventId,
                        processedAt: null,
                    },
                    data: {
                        processedAt: new Date(),
                    },
                });

                // Delete message from queue
                await this.sqsService.deleteMessage(queueUrl, message.receiptHandle);

                this.logger.log({
                    message: 'Notification delivered successfully',
                    eventId,
                    correlationId,
                    channel: this.channel,
                });
            } else {
                // Update log with failure
                await this.prisma.notificationLog.update({
                    where: { id: log.id },
                    data: {
                        status: NotificationStatus.FAILED,
                        attemptCount: { increment: 1 },
                        errorMessage: result.error,
                    },
                });

                // The message will be retried via visibility timeout
                // After max retries, SQS will move it to DLQ automatically
                this.logger.warn({
                    message: 'Notification delivery failed, will retry',
                    eventId,
                    correlationId,
                    channel: this.channel,
                    error: result.error,
                });

                // Implement exponential backoff
                const attemptCount = log.attemptCount;
                const backoffSeconds = Math.min(300, Math.pow(2, attemptCount) * 10);
                await this.sqsService.changeVisibility(queueUrl, message.receiptHandle, backoffSeconds);
            }
        } catch (error) {
            this.logger.error({
                message: 'Error processing notification',
                eventId,
                correlationId,
                channel: this.channel,
                error: error instanceof Error ? error.message : String(error),
            });

            // Log the failure
            await this.prisma.notificationLog.upsert({
                where: {
                    id: `${eventId}-${this.channel}`,
                },
                create: {
                    eventId,
                    channel: this.channel,
                    status: NotificationStatus.FAILED,
                    errorMessage: error instanceof Error ? error.message : String(error),
                },
                update: {
                    status: NotificationStatus.FAILED,
                    attemptCount: { increment: 1 },
                    errorMessage: error instanceof Error ? error.message : String(error),
                },
            }).catch(() => {
                // Ignore upsert errors, the message will be retried
            });
        }
    }

    /**
     * Abstract method to be implemented by specific workers.
     * Handles the actual notification delivery.
     */
    protected abstract processNotification(payload: NotificationPayload): Promise<ProcessedMessage>;

    /**
     * Helper to sleep for a given duration
     */
    protected sleep(ms: number): Promise<void> {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
}
