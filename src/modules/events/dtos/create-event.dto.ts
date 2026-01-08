import {
    IsString,
    IsUUID,
    IsDateString,
    IsObject,
    IsEnum,
    IsOptional,
    ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

/**
 * Supported event types in the notification engine
 */
export enum EventType {
    UserRegistered = 'UserRegistered',
    PasswordResetRequested = 'PasswordResetRequested',
    OrderPlaced = 'OrderPlaced',
    PaymentFailed = 'PaymentFailed',
    SystemAlert = 'SystemAlert',
}

/**
 * Notification priority levels
 */
export enum NotificationPriority {
    HIGH = 'HIGH',
    NORMAL = 'NORMAL',
    LOW = 'LOW',
}

/**
 * Base event payload interface
 */
export interface EventPayload {
    userId?: string;
    email?: string;
    phone?: string;
    [key: string]: unknown;
}

/**
 * DTO for creating a new notification event
 */
export class CreateEventDto {
    @IsUUID()
    eventId: string;

    @IsEnum(EventType)
    eventType: EventType;

    @IsString()
    sourceService: string;

    @IsDateString()
    timestamp: string;

    @IsObject()
    payload: EventPayload;

    @IsUUID()
    correlationId: string;

    @IsEnum(NotificationPriority)
    @IsOptional()
    priority?: NotificationPriority = NotificationPriority.NORMAL;
}

/**
 * DTO for batch event creation
 */
export class CreateBatchEventsDto {
    @ValidateNested({ each: true })
    @Type(() => CreateEventDto)
    events: CreateEventDto[];
}

/**
 * Response DTO for event creation
 */
export class EventResponseDto {
    eventId: string;
    status: 'accepted' | 'duplicate' | 'failed';
    messageId?: string;
    error?: string;
}

/**
 * Response DTO for batch event creation
 */
export class BatchEventResponseDto {
    total: number;
    accepted: number;
    duplicates: number;
    failed: number;
    results: EventResponseDto[];
}
