import {
    Controller,
    Get,
    Post,
    Put,
    Delete,
    Body,
    Param,
    Query,
} from '@nestjs/common';
import { TemplatesService } from './templates.service';
import { CreateTemplateDto, UpdateTemplateDto, EventType, NotificationChannel } from './dtos';
import { Roles, Public } from '@app/common';
import { UserRole } from '@app/common/prisma';

@Controller('templates')
export class TemplatesController {
    constructor(private readonly templatesService: TemplatesService) { }

    /**
     * Create a new template (Admin only)
     */
    @Post()
    @Roles(UserRole.ADMIN)
    async createTemplate(@Body() dto: CreateTemplateDto) {
        return this.templatesService.createTemplate(dto);
    }

    /**
     * Get all templates with optional filtering (Public read access)
     */
    @Get()
    @Public()
    async getTemplates(
        @Query('eventType') eventType?: EventType,
        @Query('channel') channel?: NotificationChannel,
        @Query('isActive') isActive?: string,
    ) {
        return this.templatesService.getTemplates({
            eventType,
            channel,
            isActive: isActive ? isActive === 'true' : undefined,
        });
    }

    /**
     * Get a specific template by ID (Public read access)
     */
    @Get(':id')
    @Public()
    async getTemplate(@Param('id') id: string) {
        return this.templatesService.getTemplate(id);
    }

    /**
     * Get the active template for an event type and channel (Public read access)
     */
    @Get('active/:eventType/:channel')
    @Public()
    async getActiveTemplate(
        @Param('eventType') eventType: EventType,
        @Param('channel') channel: NotificationChannel,
    ) {
        return this.templatesService.getActiveTemplate(eventType, channel);
    }

    /**
     * Get all versions of a template for an event type and channel (Admin only)
     */
    @Get('versions/:eventType/:channel')
    @Roles(UserRole.ADMIN)
    async getTemplateVersions(
        @Param('eventType') eventType: EventType,
        @Param('channel') channel: NotificationChannel,
    ) {
        return this.templatesService.getTemplateVersions(eventType, channel);
    }

    /**
     * Update a template (creates a new version) (Admin only)
     */
    @Put(':id')
    @Roles(UserRole.ADMIN)
    async updateTemplate(@Param('id') id: string, @Body() dto: UpdateTemplateDto) {
        return this.templatesService.updateTemplate(id, dto);
    }

    /**
     * Activate a specific template version (Admin only)
     */
    @Post(':id/activate')
    @Roles(UserRole.ADMIN)
    async activateTemplate(@Param('id') id: string) {
        return this.templatesService.activateTemplate(id);
    }

    /**
     * Delete a template (Admin only)
     */
    @Delete(':id')
    @Roles(UserRole.ADMIN)
    async deleteTemplate(@Param('id') id: string) {
        return this.templatesService.deleteTemplate(id);
    }
}
