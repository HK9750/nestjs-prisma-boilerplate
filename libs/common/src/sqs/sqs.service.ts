import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
    SQSClient,
    CreateQueueCommand,
    ReceiveMessageCommand,
    DeleteMessageCommand,
    ChangeMessageVisibilityCommand,
    GetQueueAttributesCommand,
    GetQueueUrlCommand,
    SetQueueAttributesCommand,
    Message,
} from '@aws-sdk/client-sqs';
import { AppConfigService } from '../config/app-config.service';

export interface QueueInfo {
    name: string;
    url: string;
    arn: string;
}

export interface ReceivedMessage {
    messageId: string;
    receiptHandle: string;
    body: string;
    attributes: Record<string, string>;
    messageAttributes: Record<string, { stringValue?: string; dataType?: string }>;
}

@Injectable()
export class SqsService implements OnModuleInit {
    private readonly logger = new Logger(SqsService.name);
    private readonly client: SQSClient;
    private readonly queueCache = new Map<string, QueueInfo>();

    // Queue names
    static readonly EMAIL_QUEUE = 'notification-email-queue';
    static readonly SMS_QUEUE = 'notification-sms-queue';
    static readonly PUSH_QUEUE = 'notification-push-queue';
    static readonly WEBHOOK_QUEUE = 'notification-webhook-queue';

    // Dead Letter Queue names
    static readonly EMAIL_DLQ = 'notification-email-dlq';
    static readonly SMS_DLQ = 'notification-sms-dlq';
    static readonly PUSH_DLQ = 'notification-push-dlq';
    static readonly WEBHOOK_DLQ = 'notification-webhook-dlq';

    constructor(private readonly appConfigService: AppConfigService) {
        this.client = new SQSClient({
            region: this.appConfigService.awsRegion,
            endpoint: this.appConfigService.awsEndpoint,
            credentials: {
                accessKeyId: this.appConfigService.awsAccessKeyId,
                secretAccessKey: this.appConfigService.awsSecretAccessKey,
            },
        });
    }

    async onModuleInit(): Promise<void> {
        this.logger.log('Initializing SQS queues...');
        await this.initializeQueues();
    }

    /**
     * Initialize required SQS queues on startup
     */
    private async initializeQueues(): Promise<void> {
        try {
            // Create DLQs first
            const dlqs = [
                SqsService.EMAIL_DLQ,
                SqsService.SMS_DLQ,
                SqsService.PUSH_DLQ,
                SqsService.WEBHOOK_DLQ,
            ];

            for (const dlqName of dlqs) {
                const dlqInfo = await this.createQueue(dlqName);
                this.logger.log(`DLQ initialized: ${dlqName} -> ${dlqInfo.url}`);
            }

            // Create main queues with DLQ policies
            const mainQueues = [
                { name: SqsService.EMAIL_QUEUE, dlq: SqsService.EMAIL_DLQ },
                { name: SqsService.SMS_QUEUE, dlq: SqsService.SMS_DLQ },
                { name: SqsService.PUSH_QUEUE, dlq: SqsService.PUSH_DLQ },
                { name: SqsService.WEBHOOK_QUEUE, dlq: SqsService.WEBHOOK_DLQ },
            ];

            for (const queue of mainQueues) {
                const dlqInfo = this.queueCache.get(queue.dlq);
                const queueInfo = await this.createQueue(queue.name, dlqInfo?.arn);
                this.logger.log(`Queue initialized: ${queue.name} -> ${queueInfo.url}`);
            }
        } catch (error) {
            this.logger.error('Failed to initialize SQS queues', error);
            throw error;
        }
    }

    /**
     * Create an SQS queue with optional DLQ configuration
     */
    async createQueue(queueName: string, dlqArn?: string): Promise<QueueInfo> {
        // Check cache first
        if (this.queueCache.has(queueName)) {
            return this.queueCache.get(queueName)!;
        }

        try {
            const attributes: Record<string, string> = {
                VisibilityTimeout: String(this.appConfigService.workerVisibilityTimeout),
                ReceiveMessageWaitTimeSeconds: '20', // Long polling
            };

            // Add DLQ redrive policy if provided
            if (dlqArn) {
                attributes.RedrivePolicy = JSON.stringify({
                    deadLetterTargetArn: dlqArn,
                    maxReceiveCount: this.appConfigService.workerMaxRetries,
                });
            }

            const createCommand = new CreateQueueCommand({
                QueueName: queueName,
                Attributes: attributes,
            });

            const createResponse = await this.client.send(createCommand);
            const queueUrl = createResponse.QueueUrl!;

            // Get queue ARN
            const attrCommand = new GetQueueAttributesCommand({
                QueueUrl: queueUrl,
                AttributeNames: ['QueueArn'],
            });

            const attrResponse = await this.client.send(attrCommand);
            const queueArn = attrResponse.Attributes?.QueueArn || '';

            const queueInfo: QueueInfo = {
                name: queueName,
                url: queueUrl,
                arn: queueArn,
            };

            this.queueCache.set(queueName, queueInfo);
            this.logger.debug(`Created/retrieved queue: ${queueName} -> ${queueUrl}`);

            return queueInfo;
        } catch (error) {
            this.logger.error(`Failed to create queue: ${queueName}`, error);
            throw error;
        }
    }

    /**
     * Receive messages from a queue (long polling)
     */
    async receiveMessages(
        queueUrl: string,
        maxMessages: number = 10,
        waitTimeSeconds: number = 20,
    ): Promise<ReceivedMessage[]> {
        try {
            const command = new ReceiveMessageCommand({
                QueueUrl: queueUrl,
                MaxNumberOfMessages: maxMessages,
                WaitTimeSeconds: waitTimeSeconds,
                AttributeNames: ['All'],
                MessageAttributeNames: ['All'],
            });

            const response = await this.client.send(command);

            return (response.Messages || []).map((msg: Message) => ({
                messageId: msg.MessageId || '',
                receiptHandle: msg.ReceiptHandle || '',
                body: msg.Body || '',
                attributes: msg.Attributes || {},
                messageAttributes: Object.fromEntries(
                    Object.entries(msg.MessageAttributes || {}).map(([key, value]) => [
                        key,
                        {
                            stringValue: value.StringValue,
                            dataType: value.DataType,
                        },
                    ]),
                ),
            }));
        } catch (error) {
            this.logger.error(`Failed to receive messages from ${queueUrl}`, error);
            throw error;
        }
    }

    /**
     * Delete a message from the queue (acknowledge processing)
     */
    async deleteMessage(queueUrl: string, receiptHandle: string): Promise<void> {
        try {
            const command = new DeleteMessageCommand({
                QueueUrl: queueUrl,
                ReceiptHandle: receiptHandle,
            });

            await this.client.send(command);
            this.logger.debug(`Deleted message from ${queueUrl}`);
        } catch (error) {
            this.logger.error(`Failed to delete message from ${queueUrl}`, error);
            throw error;
        }
    }

    /**
     * Change message visibility timeout for retry backoff
     */
    async changeVisibility(
        queueUrl: string,
        receiptHandle: string,
        visibilityTimeout: number,
    ): Promise<void> {
        try {
            const command = new ChangeMessageVisibilityCommand({
                QueueUrl: queueUrl,
                ReceiptHandle: receiptHandle,
                VisibilityTimeout: visibilityTimeout,
            });

            await this.client.send(command);
            this.logger.debug(
                `Changed visibility timeout to ${visibilityTimeout}s for message in ${queueUrl}`,
            );
        } catch (error) {
            this.logger.error(`Failed to change visibility for message in ${queueUrl}`, error);
            throw error;
        }
    }

    /**
     * Get queue info by name
     */
    async getQueueInfo(queueName: string): Promise<QueueInfo | undefined> {
        if (this.queueCache.has(queueName)) {
            return this.queueCache.get(queueName);
        }

        try {
            const urlCommand = new GetQueueUrlCommand({
                QueueName: queueName,
            });

            const urlResponse = await this.client.send(urlCommand);
            const queueUrl = urlResponse.QueueUrl!;

            const attrCommand = new GetQueueAttributesCommand({
                QueueUrl: queueUrl,
                AttributeNames: ['QueueArn'],
            });

            const attrResponse = await this.client.send(attrCommand);

            const queueInfo: QueueInfo = {
                name: queueName,
                url: queueUrl,
                arn: attrResponse.Attributes?.QueueArn || '',
            };

            this.queueCache.set(queueName, queueInfo);
            return queueInfo;
        } catch (error) {
            this.logger.warn(`Queue not found: ${queueName}`);
            return undefined;
        }
    }

    /**
     * Get queue URL for a named queue
     */
    async getQueueUrl(queueName: string): Promise<string | undefined> {
        const info = await this.getQueueInfo(queueName);
        return info?.url;
    }

    /**
     * Get queue ARN for a named queue
     */
    async getQueueArn(queueName: string): Promise<string | undefined> {
        const info = await this.getQueueInfo(queueName);
        return info?.arn;
    }

    /**
     * Set SNS subscription permission on queue
     */
    async allowSnsSubscription(queueUrl: string, queueArn: string, topicArn: string): Promise<void> {
        try {
            const policy = {
                Version: '2012-10-17',
                Statement: [
                    {
                        Sid: 'AllowSNSMessages',
                        Effect: 'Allow',
                        Principal: { Service: 'sns.amazonaws.com' },
                        Action: 'sqs:SendMessage',
                        Resource: queueArn,
                        Condition: {
                            ArnEquals: {
                                'aws:SourceArn': topicArn,
                            },
                        },
                    },
                ],
            };

            const command = new SetQueueAttributesCommand({
                QueueUrl: queueUrl,
                Attributes: {
                    Policy: JSON.stringify(policy),
                },
            });

            await this.client.send(command);
            this.logger.debug(`Set SNS subscription policy on ${queueUrl} for ${topicArn}`);
        } catch (error) {
            this.logger.error(`Failed to set SNS subscription policy on ${queueUrl}`, error);
            throw error;
        }
    }

    /**
     * Get all channel queue infos
     */
    getChannelQueues(): { email: QueueInfo; sms: QueueInfo; push: QueueInfo; webhook: QueueInfo } | undefined {
        const email = this.queueCache.get(SqsService.EMAIL_QUEUE);
        const sms = this.queueCache.get(SqsService.SMS_QUEUE);
        const push = this.queueCache.get(SqsService.PUSH_QUEUE);
        const webhook = this.queueCache.get(SqsService.WEBHOOK_QUEUE);

        if (!email || !sms || !push || !webhook) {
            return undefined;
        }

        return { email, sms, push, webhook };
    }
}
