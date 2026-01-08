import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '@app/common';
import { SnsService, NotificationMessage } from '@app/common';
import { SqsService } from '@app/common';
import {
    CreateEventDto,
    EventResponseDto,
    BatchEventResponseDto,
    EventType,
    NotificationPriority,
} from './dtos';
import { NotificationChannel } from '@app/common/prisma';

/**
 * Mapping of event types to their default notification channels
 */
const EVENT_CHANNEL_MAPPING: Record<EventType, NotificationChannel[]> = {
    [EventType.UserRegistered]: [NotificationChannel.EMAIL],
    [EventType.PasswordResetRequested]: [NotificationChannel.EMAIL, NotificationChannel.SMS],
    [EventType.OrderPlaced]: [NotificationChannel.EMAIL, NotificationChannel.PUSH],
    [EventType.PaymentFailed]: [NotificationChannel.EMAIL, NotificationChannel.SMS, NotificationChannel.PUSH],
    [EventType.SystemAlert]: [NotificationChannel.EMAIL, NotificationChannel.WEBHOOK],
};

@Injectable()
export class EventsService implements OnModuleInit {
    private readonly logger = new Logger(EventsService.name);
    private notificationTopicArn: string;
    private subscriptionsInitialized = false;

    constructor(
        private readonly prisma: PrismaService,
        private readonly snsService: SnsService,
        private readonly sqsService: SqsService,
    ) { }

    async onModuleInit(): Promise<void> {
        // Get the notification events topic ARN
        this.notificationTopicArn = await this.snsService.getNotificationEventsTopicArn();

        // Setup SNS to SQS subscriptions
        await this.setupSubscriptions();
    }

    /**
     * Setup SNS to SQS subscriptions for all channel queues
     */
    private async setupSubscriptions(): Promise<void> {
        if (this.subscriptionsInitialized) {
            return;
        }

        try {
            const queues = this.sqsService.getChannelQueues();
            if (!queues) {
                this.logger.warn('Channel queues not yet initialized, skipping subscription setup');
                return;
            }

            // Subscribe each queue to the notification topic
            for (const [channel, queueInfo] of Object.entries(queues)) {
                // Set queue policy to allow SNS
                await this.sqsService.allowSnsSubscription(
                    queueInfo.url,
                    queueInfo.arn,
                    this.notificationTopicArn,
                );

                // Subscribe queue to topic
                await this.snsService.subscribeQueue(this.notificationTopicArn, queueInfo.arn);
                this.logger.log(`Subscribed ${channel} queue to notification topic`);
            }

            this.subscriptionsInitialized = true;
            this.logger.log('SNS to SQS subscriptions initialized successfully');
        } catch (error) {
            this.logger.error('Failed to setup SNS to SQS subscriptions', error);
            throw error;
        }
    }

    /**
     * Process a single event
     */
    async createEvent(dto: CreateEventDto): Promise<EventResponseDto> {
        const { eventId, eventType, sourceService, timestamp, payload, correlationId, priority } = dto;

        this.logger.log({
            message: 'Processing event',
            eventId,
            eventType,
            correlationId,
            sourceService,
        });

        try {
            // Check for duplicate (idempotency)
            const existing = await this.prisma.notificationEvent.findUnique({
                where: { eventId },
            });

            if (existing) {
                this.logger.warn({
                    message: 'Duplicate event received',
                    eventId,
                    correlationId,
                });
                return {
                    eventId,
                    status: 'duplicate',
                };
            }

            // Store the event in the database
            await this.prisma.notificationEvent.create({
                data: {
                    eventId,
                    eventType: eventType as any, // Prisma enum mapping
                    sourceService,
                    timestamp: new Date(timestamp),
                    payload: payload as any,
                    correlationId,
                    priority: (priority || NotificationPriority.NORMAL) as any,
                },
            });

            // Prepare message for SNS
            const message: NotificationMessage = {
                eventId,
                eventType,
                sourceService,
                timestamp,
                payload,
                correlationId,
                priority: priority || NotificationPriority.NORMAL,
            };

            // Publish to SNS
            const messageId = await this.snsService.publish(this.notificationTopicArn, message);

            this.logger.log({
                message: 'Event published successfully',
                eventId,
                messageId,
                correlationId,
            });

            return {
                eventId,
                status: 'accepted',
                messageId,
            };
        } catch (error) {
            this.logger.error({
                message: 'Failed to process event',
                eventId,
                correlationId,
                error: error instanceof Error ? error.message : String(error),
            });

            return {
                eventId,
                status: 'failed',
                error: error instanceof Error ? error.message : 'Unknown error',
            };
        }
    }

    /**
     * Process multiple events in batch
     */
    async createBatchEvents(events: CreateEventDto[]): Promise<BatchEventResponseDto> {
        const results: EventResponseDto[] = [];

        for (const event of events) {
            const result = await this.createEvent(event);
            results.push(result);
        }

        return {
            total: events.length,
            accepted: results.filter((r) => r.status === 'accepted').length,
            duplicates: results.filter((r) => r.status === 'duplicate').length,
            failed: results.filter((r) => r.status === 'failed').length,
            results,
        };
    }

    /**
     * Get event by ID
     */
    async getEvent(eventId: string) {
        return this.prisma.notificationEvent.findUnique({
            where: { eventId },
            include: {
                logs: true,
            },
        });
    }

    /**
     * Get event status with delivery logs
     */
    async getEventStatus(eventId: string) {
        const event = await this.prisma.notificationEvent.findUnique({
            where: { eventId },
            include: {
                logs: {
                    orderBy: { processedAt: 'desc' },
                },
            },
        });

        if (!event) {
            return null;
        }

        const channelStatuses = event.logs.reduce(
            (acc, log) => {
                acc[log.channel] = {
                    status: log.status,
                    attemptCount: log.attemptCount,
                    lastAttempt: log.processedAt,
                    error: log.errorMessage,
                };
                return acc;
            },
            {} as Record<string, { status: string; attemptCount: number; lastAttempt: Date; error: string | null }>,
        );

        return {
            eventId: event.eventId,
            eventType: event.eventType,
            correlationId: event.correlationId,
            priority: event.priority,
            createdAt: event.createdAt,
            processedAt: event.processedAt,
            channels: channelStatuses,
        };
    }

    /**
     * Get default channels for an event type
     */
    getDefaultChannels(eventType: EventType): NotificationChannel[] {
        return EVENT_CHANNEL_MAPPING[eventType] || [NotificationChannel.EMAIL];
    }
}
