import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
    SNSClient,
    CreateTopicCommand,
    PublishCommand,
    SubscribeCommand,
    ListTopicsCommand,
} from '@aws-sdk/client-sns';
import { AppConfigService } from '../config/app-config.service';

export interface NotificationMessage {
    eventId: string;
    eventType: string;
    sourceService: string;
    timestamp: string;
    payload: Record<string, unknown>;
    correlationId: string;
    priority?: 'HIGH' | 'NORMAL' | 'LOW';
}

export interface TopicInfo {
    name: string;
    arn: string;
}

@Injectable()
export class SnsService implements OnModuleInit {
    private readonly logger = new Logger(SnsService.name);
    private readonly client: SNSClient;
    private readonly topicCache = new Map<string, string>();

    // Topic names
    static readonly NOTIFICATION_EVENTS_TOPIC = 'notification-events';

    constructor(private readonly appConfigService: AppConfigService) {
        this.client = new SNSClient({
            region: this.appConfigService.awsRegion,
            endpoint: this.appConfigService.awsEndpoint,
            credentials: {
                accessKeyId: this.appConfigService.awsAccessKeyId,
                secretAccessKey: this.appConfigService.awsSecretAccessKey,
            },
        });
    }

    async onModuleInit(): Promise<void> {
        this.logger.log('Initializing SNS topics...');
        await this.initializeTopics();
    }

    /**
     * Initialize required SNS topics on startup
     */
    private async initializeTopics(): Promise<void> {
        try {
            const topicArn = await this.createTopic(SnsService.NOTIFICATION_EVENTS_TOPIC);
            this.logger.log(`SNS topic initialized: ${SnsService.NOTIFICATION_EVENTS_TOPIC} -> ${topicArn}`);
        } catch (error) {
            this.logger.error('Failed to initialize SNS topics', error);
            throw error;
        }
    }

    /**
     * Create an SNS topic. If the topic already exists, returns its ARN.
     */
    async createTopic(topicName: string): Promise<string> {
        // Check cache first
        if (this.topicCache.has(topicName)) {
            return this.topicCache.get(topicName)!;
        }

        try {
            const command = new CreateTopicCommand({
                Name: topicName,
                Attributes: {
                    DisplayName: topicName,
                },
            });

            const response = await this.client.send(command);
            const topicArn = response.TopicArn!;

            this.topicCache.set(topicName, topicArn);
            this.logger.debug(`Created/retrieved topic: ${topicName} -> ${topicArn}`);

            return topicArn;
        } catch (error) {
            this.logger.error(`Failed to create topic: ${topicName}`, error);
            throw error;
        }
    }

    /**
     * Publish a notification message to the specified topic
     */
    async publish(
        topicArn: string,
        message: NotificationMessage,
    ): Promise<string> {
        try {
            const command = new PublishCommand({
                TopicArn: topicArn,
                Message: JSON.stringify(message),
                MessageAttributes: {
                    eventType: {
                        DataType: 'String',
                        StringValue: message.eventType,
                    },
                    priority: {
                        DataType: 'String',
                        StringValue: message.priority || 'NORMAL',
                    },
                    correlationId: {
                        DataType: 'String',
                        StringValue: message.correlationId,
                    },
                    sourceService: {
                        DataType: 'String',
                        StringValue: message.sourceService,
                    },
                },
            });

            const response = await this.client.send(command);

            this.logger.debug(
                `Published message to ${topicArn}: messageId=${response.MessageId}, eventId=${message.eventId}`,
            );

            return response.MessageId!;
        } catch (error) {
            this.logger.error(
                `Failed to publish message: eventId=${message.eventId}`,
                error,
            );
            throw error;
        }
    }

    /**
     * Subscribe an SQS queue to an SNS topic
     */
    async subscribeQueue(topicArn: string, queueArn: string): Promise<string> {
        try {
            const command = new SubscribeCommand({
                TopicArn: topicArn,
                Protocol: 'sqs',
                Endpoint: queueArn,
                Attributes: {
                    RawMessageDelivery: 'true',
                },
            });

            const response = await this.client.send(command);

            this.logger.log(
                `Subscribed queue ${queueArn} to topic ${topicArn}: subscriptionArn=${response.SubscriptionArn}`,
            );

            return response.SubscriptionArn!;
        } catch (error) {
            this.logger.error(
                `Failed to subscribe queue ${queueArn} to topic ${topicArn}`,
                error,
            );
            throw error;
        }
    }

    /**
     * List all topics
     */
    async listTopics(): Promise<TopicInfo[]> {
        try {
            const command = new ListTopicsCommand({});
            const response = await this.client.send(command);

            return (response.Topics || []).map((topic) => ({
                name: topic.TopicArn?.split(':').pop() || '',
                arn: topic.TopicArn || '',
            }));
        } catch (error) {
            this.logger.error('Failed to list topics', error);
            throw error;
        }
    }

    /**
     * Get the ARN for the main notification events topic
     */
    async getNotificationEventsTopicArn(): Promise<string> {
        return this.createTopic(SnsService.NOTIFICATION_EVENTS_TOPIC);
    }
}
