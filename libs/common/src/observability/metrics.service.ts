import { Injectable } from '@nestjs/common';

export interface ChannelMetrics {
    processed: number;
    delivered: number;
    failed: number;
    retried: number;
}

export interface MetricsSummary {
    channels: Record<string, ChannelMetrics>;
    dlqDepth: Record<string, number>;
    totalProcessed: number;
    totalDelivered: number;
    totalFailed: number;
    uptime: number;
}

/**
 * In-memory metrics service for tracking notification processing statistics.
 * In production, this would integrate with Prometheus, Datadog, etc.
 */
@Injectable()
export class MetricsService {
    private readonly startTime = Date.now();

    private metrics: Record<string, ChannelMetrics> = {
        EMAIL: { processed: 0, delivered: 0, failed: 0, retried: 0 },
        SMS: { processed: 0, delivered: 0, failed: 0, retried: 0 },
        PUSH: { processed: 0, delivered: 0, failed: 0, retried: 0 },
        WEBHOOK: { processed: 0, delivered: 0, failed: 0, retried: 0 },
    };

    private dlqDepth: Record<string, number> = {
        EMAIL: 0,
        SMS: 0,
        PUSH: 0,
        WEBHOOK: 0,
    };

    /**
     * Record a message processed
     */
    recordProcessed(channel: string): void {
        if (this.metrics[channel]) {
            this.metrics[channel].processed++;
        }
    }

    /**
     * Record a message delivered successfully
     */
    recordDelivered(channel: string): void {
        if (this.metrics[channel]) {
            this.metrics[channel].delivered++;
        }
    }

    /**
     * Record a message failure
     */
    recordFailed(channel: string): void {
        if (this.metrics[channel]) {
            this.metrics[channel].failed++;
        }
    }

    /**
     * Record a message retry
     */
    recordRetry(channel: string): void {
        if (this.metrics[channel]) {
            this.metrics[channel].retried++;
        }
    }

    /**
     * Update DLQ depth for a channel
     */
    updateDlqDepth(channel: string, depth: number): void {
        if (this.dlqDepth[channel] !== undefined) {
            this.dlqDepth[channel] = depth;
        }
    }

    /**
     * Increment DLQ depth for a channel
     */
    incrementDlqDepth(channel: string): void {
        if (this.dlqDepth[channel] !== undefined) {
            this.dlqDepth[channel]++;
        }
    }

    /**
     * Decrement DLQ depth for a channel (when replayed)
     */
    decrementDlqDepth(channel: string): void {
        if (this.dlqDepth[channel] !== undefined && this.dlqDepth[channel] > 0) {
            this.dlqDepth[channel]--;
        }
    }

    /**
     * Get metrics for a specific channel
     */
    getChannelMetrics(channel: string): ChannelMetrics | undefined {
        return this.metrics[channel];
    }

    /**
     * Get all metrics
     */
    getAllMetrics(): MetricsSummary {
        const totalProcessed = Object.values(this.metrics).reduce(
            (sum, m) => sum + m.processed,
            0,
        );
        const totalDelivered = Object.values(this.metrics).reduce(
            (sum, m) => sum + m.delivered,
            0,
        );
        const totalFailed = Object.values(this.metrics).reduce(
            (sum, m) => sum + m.failed,
            0,
        );

        return {
            channels: { ...this.metrics },
            dlqDepth: { ...this.dlqDepth },
            totalProcessed,
            totalDelivered,
            totalFailed,
            uptime: Math.floor((Date.now() - this.startTime) / 1000),
        };
    }

    /**
     * Reset all metrics (useful for testing)
     */
    resetMetrics(): void {
        for (const channel of Object.keys(this.metrics)) {
            this.metrics[channel] = { processed: 0, delivered: 0, failed: 0, retried: 0 };
        }
        for (const channel of Object.keys(this.dlqDepth)) {
            this.dlqDepth[channel] = 0;
        }
    }

    /**
     * Get metrics in Prometheus format
     */
    getPrometheusMetrics(): string {
        const lines: string[] = [];

        lines.push('# HELP notifications_processed_total Total notifications processed');
        lines.push('# TYPE notifications_processed_total counter');
        for (const [channel, metrics] of Object.entries(this.metrics)) {
            lines.push(`notifications_processed_total{channel="${channel}"} ${metrics.processed}`);
        }

        lines.push('');
        lines.push('# HELP notifications_delivered_total Total notifications delivered');
        lines.push('# TYPE notifications_delivered_total counter');
        for (const [channel, metrics] of Object.entries(this.metrics)) {
            lines.push(`notifications_delivered_total{channel="${channel}"} ${metrics.delivered}`);
        }

        lines.push('');
        lines.push('# HELP notifications_failed_total Total notifications failed');
        lines.push('# TYPE notifications_failed_total counter');
        for (const [channel, metrics] of Object.entries(this.metrics)) {
            lines.push(`notifications_failed_total{channel="${channel}"} ${metrics.failed}`);
        }

        lines.push('');
        lines.push('# HELP notifications_retried_total Total notifications retried');
        lines.push('# TYPE notifications_retried_total counter');
        for (const [channel, metrics] of Object.entries(this.metrics)) {
            lines.push(`notifications_retried_total{channel="${channel}"} ${metrics.retried}`);
        }

        lines.push('');
        lines.push('# HELP dlq_depth Current DLQ depth');
        lines.push('# TYPE dlq_depth gauge');
        for (const [channel, depth] of Object.entries(this.dlqDepth)) {
            lines.push(`dlq_depth{channel="${channel}"} ${depth}`);
        }

        lines.push('');
        lines.push('# HELP uptime_seconds Application uptime in seconds');
        lines.push('# TYPE uptime_seconds gauge');
        lines.push(`uptime_seconds ${Math.floor((Date.now() - this.startTime) / 1000)}`);

        return lines.join('\n');
    }
}
