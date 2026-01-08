import {
    IsString,
    IsEnum,
    IsOptional,
    IsBoolean,
} from 'class-validator';

export enum EventType {
    UserRegistered = 'UserRegistered',
    PasswordResetRequested = 'PasswordResetRequested',
    OrderPlaced = 'OrderPlaced',
    PaymentFailed = 'PaymentFailed',
    SystemAlert = 'SystemAlert',
}

export enum NotificationChannel {
    EMAIL = 'EMAIL',
    SMS = 'SMS',
    PUSH = 'PUSH',
    WEBHOOK = 'WEBHOOK',
}

export class CreateTemplateDto {
    @IsEnum(EventType)
    eventType: EventType;

    @IsEnum(NotificationChannel)
    channel: NotificationChannel;

    @IsString()
    name: string;

    @IsString()
    @IsOptional()
    subject?: string; // For email templates

    @IsString()
    body: string;
}

export class UpdateTemplateDto {
    @IsString()
    @IsOptional()
    name?: string;

    @IsString()
    @IsOptional()
    subject?: string;

    @IsString()
    @IsOptional()
    body?: string;

    @IsBoolean()
    @IsOptional()
    isActive?: boolean;
}

export class TemplateResponseDto {
    id: string;
    eventType: EventType;
    channel: NotificationChannel;
    name: string;
    subject: string | null;
    body: string;
    version: number;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
}
