import {
    IsArray,
    IsEnum,
    IsInt,
    IsOptional,
    IsString,
    Max,
    Min,
} from 'class-validator';
import { NotificationChannel } from '@app/common/prisma';

// Re-export from Prisma for convenience
export { NotificationChannel };

export class CreatePreferenceDto {
    @IsArray()
    @IsEnum(NotificationChannel, { each: true })
    @IsOptional()
    enabledChannels?: NotificationChannel[] = [NotificationChannel.EMAIL];

    @IsInt()
    @Min(0)
    @Max(23)
    @IsOptional()
    quietHoursStart?: number;

    @IsInt()
    @Min(0)
    @Max(23)
    @IsOptional()
    quietHoursEnd?: number;

    @IsString()
    @IsOptional()
    locale?: string = 'en';

    @IsString()
    @IsOptional()
    timezone?: string = 'UTC';
}

export class UpdatePreferenceDto {
    @IsArray()
    @IsEnum(NotificationChannel, { each: true })
    @IsOptional()
    enabledChannels?: NotificationChannel[];

    @IsInt()
    @Min(0)
    @Max(23)
    @IsOptional()
    quietHoursStart?: number | null;

    @IsInt()
    @Min(0)
    @Max(23)
    @IsOptional()
    quietHoursEnd?: number | null;

    @IsString()
    @IsOptional()
    locale?: string;

    @IsString()
    @IsOptional()
    timezone?: string;
}

export class PreferenceResponseDto {
    id: string;
    userId: string;
    enabledChannels: NotificationChannel[];
    quietHoursStart: number | null;
    quietHoursEnd: number | null;
    locale: string;
    timezone: string;
    createdAt: Date;
    updatedAt: Date;
}
