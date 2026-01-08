import { Injectable, Logger, NotFoundException, ConflictException } from '@nestjs/common';
import {
    PrismaService,
    EventType as PrismaEventType,
    NotificationChannel as PrismaChannel,
} from '@app/common';
import {
    CreateTemplateDto,
    UpdateTemplateDto,
    EventType,
    NotificationChannel,
} from './dtos';

@Injectable()
export class TemplatesService {
    private readonly logger = new Logger(TemplatesService.name);

    constructor(private readonly prisma: PrismaService) { }

    /**
     * Create a new template (auto-versioning)
     */
    async createTemplate(dto: CreateTemplateDto) {
        // Get the highest version for this event type + channel
        const latestVersion = await this.prisma.notificationTemplate.findFirst({
            where: {
                eventType: dto.eventType as PrismaEventType,
                channel: dto.channel as PrismaChannel,
            },
            orderBy: { version: 'desc' },
        });

        const newVersion = (latestVersion?.version || 0) + 1;

        // Deactivate previous versions
        if (latestVersion) {
            await this.prisma.notificationTemplate.updateMany({
                where: {
                    eventType: dto.eventType as PrismaEventType,
                    channel: dto.channel as PrismaChannel,
                },
                data: { isActive: false },
            });
        }

        return this.prisma.notificationTemplate.create({
            data: {
                eventType: dto.eventType as PrismaEventType,
                channel: dto.channel as PrismaChannel,
                name: dto.name,
                subject: dto.subject,
                body: dto.body,
                version: newVersion,
                isActive: true,
            },
        });
    }

    /**
     * Get all templates with optional filtering
     */
    async getTemplates(filters?: {
        eventType?: EventType;
        channel?: NotificationChannel;
        isActive?: boolean;
    }) {
        const where: Record<string, unknown> = {};

        if (filters?.eventType) {
            where.eventType = filters.eventType as PrismaEventType;
        }
        if (filters?.channel) {
            where.channel = filters.channel as PrismaChannel;
        }
        if (filters?.isActive !== undefined) {
            where.isActive = filters.isActive;
        }

        return this.prisma.notificationTemplate.findMany({
            where,
            orderBy: [
                { eventType: 'asc' },
                { channel: 'asc' },
                { version: 'desc' },
            ],
        });
    }

    /**
     * Get a specific template by ID
     */
    async getTemplate(id: string) {
        const template = await this.prisma.notificationTemplate.findUnique({
            where: { id },
        });

        if (!template) {
            throw new NotFoundException(`Template not found: ${id}`);
        }

        return template;
    }

    /**
     * Get the active template for an event type and channel
     */
    async getActiveTemplate(eventType: EventType, channel: NotificationChannel) {
        return this.prisma.notificationTemplate.findFirst({
            where: {
                eventType: eventType as PrismaEventType,
                channel: channel as PrismaChannel,
                isActive: true,
            },
        });
    }

    /**
     * Update a template (creates a new version)
     */
    async updateTemplate(id: string, dto: UpdateTemplateDto) {
        const existing = await this.prisma.notificationTemplate.findUnique({
            where: { id },
        });

        if (!existing) {
            throw new NotFoundException(`Template not found: ${id}`);
        }

        // If only updating isActive, update in place
        if (dto.isActive !== undefined && !dto.name && !dto.subject && !dto.body) {
            return this.prisma.notificationTemplate.update({
                where: { id },
                data: { isActive: dto.isActive },
            });
        }

        // Create a new version with the updates
        return this.createTemplate({
            eventType: existing.eventType as EventType,
            channel: existing.channel as NotificationChannel,
            name: dto.name || existing.name,
            subject: dto.subject !== undefined ? dto.subject : existing.subject || undefined,
            body: dto.body || existing.body,
        });
    }

    /**
     * Activate a specific template version (deactivates others)
     */
    async activateTemplate(id: string) {
        const template = await this.prisma.notificationTemplate.findUnique({
            where: { id },
        });

        if (!template) {
            throw new NotFoundException(`Template not found: ${id}`);
        }

        // Deactivate all templates for this event type + channel
        await this.prisma.notificationTemplate.updateMany({
            where: {
                eventType: template.eventType,
                channel: template.channel,
            },
            data: { isActive: false },
        });

        // Activate the specified template
        return this.prisma.notificationTemplate.update({
            where: { id },
            data: { isActive: true },
        });
    }

    /**
     * Delete a template
     */
    async deleteTemplate(id: string) {
        const template = await this.prisma.notificationTemplate.findUnique({
            where: { id },
        });

        if (!template) {
            throw new NotFoundException(`Template not found: ${id}`);
        }

        await this.prisma.notificationTemplate.delete({
            where: { id },
        });

        return { message: 'Template deleted successfully' };
    }

    /**
     * Get template versions for an event type and channel
     */
    async getTemplateVersions(eventType: EventType, channel: NotificationChannel) {
        return this.prisma.notificationTemplate.findMany({
            where: {
                eventType: eventType as PrismaEventType,
                channel: channel as PrismaChannel,
            },
            orderBy: { version: 'desc' },
        });
    }

    /**
     * Render a template with the given data
     */
    renderTemplate(template: string, data: Record<string, unknown>): string {
        return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
            const value = data[key];
            return value !== undefined ? String(value) : '';
        });
    }
}
