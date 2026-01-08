import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService, UserPreference, NotificationChannel } from '@app/common';
import { CreatePreferenceDto, UpdatePreferenceDto } from './dtos';

export interface DefaultPreference {
    userId: string;
    enabledChannels: NotificationChannel[];
    quietHoursStart: null;
    quietHoursEnd: null;
    locale: string;
    timezone: string;
}

@Injectable()
export class PreferencesService {
    private readonly logger = new Logger(PreferencesService.name);

    constructor(private readonly prisma: PrismaService) { }

    /**
     * Get user preferences by userId
     */
    async getPreferences(userId: string): Promise<UserPreference | DefaultPreference> {
        const preference = await this.prisma.userPreference.findUnique({
            where: { userId },
        });

        if (!preference) {
            // Return default preferences if none exist
            return {
                userId,
                enabledChannels: [NotificationChannel.EMAIL],
                quietHoursStart: null,
                quietHoursEnd: null,
                locale: 'en',
                timezone: 'UTC',
            };
        }

        return preference;
    }

    /**
     * Create preferences for a user
     */
    async createPreferences(userId: string, dto: CreatePreferenceDto): Promise<UserPreference> {
        // Check if user exists
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
        });

        if (!user) {
            throw new NotFoundException(`User not found: ${userId}`);
        }

        // Check for existing preferences
        const existing = await this.prisma.userPreference.findUnique({
            where: { userId },
        });

        if (existing) {
            // Update existing preferences directly (avoid circular reference)
            return this.prisma.userPreference.update({
                where: { userId },
                data: {
                    enabledChannels: dto.enabledChannels ?? existing.enabledChannels,
                    quietHoursStart: dto.quietHoursStart ?? existing.quietHoursStart,
                    quietHoursEnd: dto.quietHoursEnd ?? existing.quietHoursEnd,
                    locale: dto.locale || existing.locale,
                    timezone: dto.timezone || existing.timezone,
                },
            });
        }

        return this.prisma.userPreference.create({
            data: {
                userId,
                enabledChannels: dto.enabledChannels ?? [NotificationChannel.EMAIL],
                quietHoursStart: dto.quietHoursStart,
                quietHoursEnd: dto.quietHoursEnd,
                locale: dto.locale || 'en',
                timezone: dto.timezone || 'UTC',
            },
        });
    }

    /**
     * Update user preferences
     */
    async updatePreferences(userId: string, dto: UpdatePreferenceDto): Promise<UserPreference> {
        const existing = await this.prisma.userPreference.findUnique({
            where: { userId },
        });

        if (!existing) {
            // Create new preferences directly (avoid circular reference)
            const user = await this.prisma.user.findUnique({
                where: { id: userId },
            });

            if (!user) {
                throw new NotFoundException(`User not found: ${userId}`);
            }

            return this.prisma.userPreference.create({
                data: {
                    userId,
                    enabledChannels: dto.enabledChannels ?? [NotificationChannel.EMAIL],
                    quietHoursStart: dto.quietHoursStart ?? null,
                    quietHoursEnd: dto.quietHoursEnd ?? null,
                    locale: dto.locale || 'en',
                    timezone: dto.timezone || 'UTC',
                },
            });
        }

        const updateData: Record<string, unknown> = {};

        if (dto.enabledChannels !== undefined) {
            updateData.enabledChannels = dto.enabledChannels;
        }
        if (dto.quietHoursStart !== undefined) {
            updateData.quietHoursStart = dto.quietHoursStart;
        }
        if (dto.quietHoursEnd !== undefined) {
            updateData.quietHoursEnd = dto.quietHoursEnd;
        }
        if (dto.locale !== undefined) {
            updateData.locale = dto.locale;
        }
        if (dto.timezone !== undefined) {
            updateData.timezone = dto.timezone;
        }

        return this.prisma.userPreference.update({
            where: { userId },
            data: updateData,
        });
    }

    /**
     * Delete user preferences
     */
    async deletePreferences(userId: string): Promise<{ message: string }> {
        const existing = await this.prisma.userPreference.findUnique({
            where: { userId },
        });

        if (!existing) {
            throw new NotFoundException(`Preferences not found for user: ${userId}`);
        }

        await this.prisma.userPreference.delete({
            where: { userId },
        });

        return { message: 'Preferences deleted successfully' };
    }

    /**
     * Check if a channel is enabled for a user
     */
    async isChannelEnabled(userId: string, channel: NotificationChannel): Promise<boolean> {
        const preferences = await this.getPreferences(userId);
        return preferences.enabledChannels.includes(channel);
    }

    /**
     * Check if current time is within quiet hours for a user
     */
    async isQuietHours(userId: string): Promise<boolean> {
        const preferences = await this.getPreferences(userId);

        if (preferences.quietHoursStart === null || preferences.quietHoursEnd === null) {
            return false;
        }

        // Get current hour in user's timezone
        const now = new Date();
        const userTime = new Date(now.toLocaleString('en-US', { timeZone: preferences.timezone }));
        const currentHour = userTime.getHours();

        const start = preferences.quietHoursStart;
        const end = preferences.quietHoursEnd;

        // Handle overnight quiet hours (e.g., 22:00 to 07:00)
        if (start > end) {
            return currentHour >= start || currentHour < end;
        }

        return currentHour >= start && currentHour < end;
    }

    /**
     * Get filtered channels for a user (respecting preferences and quiet hours)
     */
    async getFilteredChannels(
        userId: string,
        requestedChannels: NotificationChannel[],
        priority: 'HIGH' | 'NORMAL' | 'LOW',
    ): Promise<NotificationChannel[]> {
        const preferences = await this.getPreferences(userId);
        const isQuiet = await this.isQuietHours(userId);

        // High priority bypasses quiet hours
        if (isQuiet && priority !== 'HIGH') {
            this.logger.debug({
                message: 'Notification blocked due to quiet hours',
                userId,
                priority,
            });
            return [];
        }

        // Filter to only enabled channels
        return requestedChannels.filter((channel) =>
            preferences.enabledChannels.includes(channel),
        );
    }
}
