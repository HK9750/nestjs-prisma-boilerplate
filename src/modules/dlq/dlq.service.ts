import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@app/common';
import { SqsService, SnsService } from '@app/common';
import { NotificationChannel as PrismaChannel } from '@app/common/prisma';

export interface DlqMessage {
    id: string;
    originalEventId: string;
    channel: string;
    messageBody: unknown;
    errorReason: string;
    retryCount: number;
    queuedAt: Date;
    replayedAt: Date | null;
}

@Injectable()
export class DlqService {
    private readonly logger = new Logger(DlqService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly sqsService: SqsService,
        private readonly snsService: SnsService,
    ) { }

    /**
     * List all DLQ messages with optional filtering
     */
    async listDlqMessages(filters?: {
        channel?: PrismaChannel;
        limit?: number;
        offset?: number;
    }): Promise<{ messages: DlqMessage[]; total: number }> {
        const where: Record<string, unknown> = {};

        if (filters?.channel) {
            where.channel = filters.channel;
        }

        const [messages, total] = await Promise.all([
            this.prisma.deadLetterMessage.findMany({
                where,
                orderBy: { queuedAt: 'desc' },
                take: filters?.limit || 50,
                skip: filters?.offset || 0,
            }),
            this.prisma.deadLetterMessage.count({ where }),
        ]);

        return {
            messages: messages.map((m) => ({
                id: m.id,
                originalEventId: m.originalEventId,
                channel: m.channel,
                messageBody: m.messageBody,
                errorReason: m.errorReason,
                retryCount: m.retryCount,
                queuedAt: m.queuedAt,
                replayedAt: m.replayedAt,
            })),
            total,
        };
    }

    /**
     * Get a specific DLQ message by ID
     */
    async getDlqMessage(id: string): Promise<DlqMessage> {
        const message = await this.prisma.deadLetterMessage.findUnique({
            where: { id },
        });

        if (!message) {
            throw new NotFoundException(`DLQ message not found: ${id}`);
        }

        return {
            id: message.id,
            originalEventId: message.originalEventId,
            channel: message.channel,
            messageBody: message.messageBody,
            errorReason: message.errorReason,
            retryCount: message.retryCount,
            queuedAt: message.queuedAt,
            replayedAt: message.replayedAt,
        };
    }

    /**
     * Replay a DLQ message by re-publishing it to SNS
     */
    async replayMessage(id: string): Promise<{ success: boolean; messageId?: string; error?: string }> {
        const message = await this.prisma.deadLetterMessage.findUnique({
            where: { id },
        });

        if (!message) {
            throw new NotFoundException(`DLQ message not found: ${id}`);
        }

        try {
            // Get the notification topic
            const topicArn = await this.snsService.getNotificationEventsTopicArn();

            // Re-publish the message
            const messageId = await this.snsService.publish(topicArn, message.messageBody as any);

            // Mark as replayed
            await this.prisma.deadLetterMessage.update({
                where: { id },
                data: { replayedAt: new Date() },
            });

            this.logger.log({
                message: 'DLQ message replayed successfully',
                dlqId: id,
                originalEventId: message.originalEventId,
                messageId,
            });

            return { success: true, messageId };
        } catch (error) {
            this.logger.error({
                message: 'Failed to replay DLQ message',
                dlqId: id,
                originalEventId: message.originalEventId,
                error: error instanceof Error ? error.message : String(error),
            });

            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to replay message',
            };
        }
    }

    /**
     * Replay multiple DLQ messages
     */
    async replayMultiple(ids: string[]): Promise<{
        total: number;
        replayed: number;
        failed: number;
        results: Array<{ id: string; success: boolean; error?: string }>;
    }> {
        const results: Array<{ id: string; success: boolean; error?: string }> = [];

        for (const id of ids) {
            try {
                const result = await this.replayMessage(id);
                results.push({ id, success: result.success, error: result.error });
            } catch (error) {
                results.push({
                    id,
                    success: false,
                    error: error instanceof Error ? error.message : 'Unknown error',
                });
            }
        }

        return {
            total: ids.length,
            replayed: results.filter((r) => r.success).length,
            failed: results.filter((r) => !r.success).length,
            results,
        };
    }

    /**
     * Delete a DLQ message
     */
    async deleteMessage(id: string): Promise<void> {
        const message = await this.prisma.deadLetterMessage.findUnique({
            where: { id },
        });

        if (!message) {
            throw new NotFoundException(`DLQ message not found: ${id}`);
        }

        await this.prisma.deadLetterMessage.delete({
            where: { id },
        });

        this.logger.log({
            message: 'DLQ message deleted',
            dlqId: id,
            originalEventId: message.originalEventId,
        });
    }

    /**
     * Record a message in the DLQ database
     */
    async recordDlqMessage(
        originalEventId: string,
        channel: PrismaChannel,
        messageBody: unknown,
        errorReason: string,
        retryCount: number,
    ): Promise<void> {
        await this.prisma.deadLetterMessage.create({
            data: {
                originalEventId,
                channel,
                messageBody: messageBody as any,
                errorReason,
                retryCount,
            },
        });

        this.logger.warn({
            message: 'Message recorded in DLQ',
            originalEventId,
            channel,
            errorReason,
            retryCount,
        });
    }

    /**
     * Get DLQ depth (count) per channel
     */
    async getDlqDepth(): Promise<Record<string, number>> {
        const counts = await this.prisma.deadLetterMessage.groupBy({
            by: ['channel'],
            _count: { id: true },
        });

        const result: Record<string, number> = {
            EMAIL: 0,
            SMS: 0,
            PUSH: 0,
            WEBHOOK: 0,
        };

        for (const count of counts) {
            result[count.channel] = count._count.id;
        }

        return result;
    }
}
