import {
    Controller,
    Get,
    Post,
    Delete,
    Param,
    Query,
    Body,
} from '@nestjs/common';
import { DlqService } from './dlq.service';
import { Roles } from '@app/common';
import { UserRole } from '@app/common/prisma';

@Controller('dlq')
export class DlqController {
    constructor(private readonly dlqService: DlqService) { }

    /**
     * List all DLQ messages with optional filtering (Admin only)
     */
    @Get()
    @Roles(UserRole.ADMIN)
    async listDlqMessages(
        @Query('channel') channel?: string,
        @Query('limit') limit?: string,
        @Query('offset') offset?: string,
    ) {
        return this.dlqService.listDlqMessages({
            channel: channel as any,
            limit: limit ? parseInt(limit, 10) : undefined,
            offset: offset ? parseInt(offset, 10) : undefined,
        });
    }

    /**
     * Get DLQ depth per channel (Admin only)
     */
    @Get('stats/depth')
    @Roles(UserRole.ADMIN)
    async getDlqDepth() {
        return this.dlqService.getDlqDepth();
    }

    /**
     * Get a specific DLQ message by ID (Admin only)
     */
    @Get(':id')
    @Roles(UserRole.ADMIN)
    async getDlqMessage(@Param('id') id: string) {
        return this.dlqService.getDlqMessage(id);
    }

    /**
     * Replay a specific DLQ message (Admin only)
     */
    @Post(':id/replay')
    @Roles(UserRole.ADMIN)
    async replayMessage(@Param('id') id: string) {
        return this.dlqService.replayMessage(id);
    }

    /**
     * Replay multiple DLQ messages (Admin only)
     */
    @Post('replay/batch')
    @Roles(UserRole.ADMIN)
    async replayMultiple(@Body() body: { ids: string[] }) {
        return this.dlqService.replayMultiple(body.ids);
    }

    /**
     * Delete a DLQ message (Admin only)
     */
    @Delete(':id')
    @Roles(UserRole.ADMIN)
    async deleteMessage(@Param('id') id: string) {
        await this.dlqService.deleteMessage(id);
        return { message: 'DLQ message deleted successfully' };
    }
}
