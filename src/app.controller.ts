import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import { AppConfigService, Public, ApiResponse, ApiResponseUtil, MetricsService } from '@app/common';

export interface HealthCheckData {
    status: string;
    timestamp: string;
    uptime: number;
    environment: string;
    version: string;
}

export interface MetricsData {
    channels: Record<string, { processed: number; delivered: number; failed: number; retried: number }>;
    dlqDepth: Record<string, number>;
    totalProcessed: number;
    totalDelivered: number;
    totalFailed: number;
    uptime: number;
}

export enum HealthStatus {
    OK = 'ok',
    DEGRADED = 'degraded',
    ERROR = 'error',
}

@Controller()
export class AppController {
    constructor(
        private readonly appConfig: AppConfigService,
        private readonly metricsService: MetricsService,
    ) { }

    /**
     * Health check endpoint - Public
     */
    @Get()
    @Public()
    @HttpCode(HttpStatus.OK)
    check(): ApiResponse<HealthCheckData> {
        const data: HealthCheckData = {
            status: HealthStatus.OK,
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
            environment: this.appConfig.nodeEnv,
            version: '1.0.0',
        };
        return ApiResponseUtil.success(data, 'API is healthy', HttpStatus.OK);
    }

    /**
     * Health check endpoint alias - Public
     */
    @Get('health')
    @Public()
    @HttpCode(HttpStatus.OK)
    healthCheck(): ApiResponse<HealthCheckData> {
        return this.check();
    }

    /**
     * Metrics endpoint - Public (for monitoring systems)
     */
    @Get('metrics')
    @Public()
    @HttpCode(HttpStatus.OK)
    getMetrics(): ApiResponse<MetricsData> {
        const metrics = this.metricsService.getAllMetrics();
        return ApiResponseUtil.success(metrics, 'Metrics retrieved successfully', HttpStatus.OK);
    }

    /**
     * Prometheus-format metrics endpoint - Public
     */
    @Get('metrics/prometheus')
    @Public()
    @HttpCode(HttpStatus.OK)
    getPrometheusMetrics(): string {
        return this.metricsService.getPrometheusMetrics();
    }
}
