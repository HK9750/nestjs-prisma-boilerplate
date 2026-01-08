import { Injectable } from '@nestjs/common';
import { AppConfigService } from './app-config.service';

export interface AwsConfig {
    region: string;
    endpoint: string;
    credentials: {
        accessKeyId: string;
        secretAccessKey: string;
    };
}

@Injectable()
export class AwsConfigProvider {
    constructor(private readonly appConfigService: AppConfigService) { }

    /**
     * Get the AWS configuration for SDK clients.
     * Configured to work with LocalStack in development.
     */
    getConfig(): AwsConfig {
        return {
            region: this.appConfigService.awsRegion,
            endpoint: this.appConfigService.awsEndpoint,
            credentials: {
                accessKeyId: this.appConfigService.awsAccessKeyId,
                secretAccessKey: this.appConfigService.awsSecretAccessKey,
            },
        };
    }

    /**
     * Check if we're using LocalStack (development mode)
     */
    isLocalStack(): boolean {
        return this.appConfigService.awsEndpoint.includes('localhost') ||
            this.appConfigService.awsEndpoint.includes('localstack');
    }
}
