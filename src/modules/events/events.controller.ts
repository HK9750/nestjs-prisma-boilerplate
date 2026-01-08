import {
    Controller,
    Post,
    Get,
    Body,
    Param,
    HttpCode,
    HttpStatus,
    NotFoundException,
} from '@nestjs/common';
import { EventsService } from './events.service';
import {
    CreateEventDto,
    CreateBatchEventsDto,
    EventResponseDto,
    BatchEventResponseDto,
} from './dtos';
import { Public } from '@app/common';

@Controller('events')
export class EventsController {
    constructor(private readonly eventsService: EventsService) { }

    /**
     * Ingest a single notification event
     */
    @Post()
    @Public() // Allow internal services to publish without auth
    @HttpCode(HttpStatus.ACCEPTED)
    async createEvent(@Body() dto: CreateEventDto): Promise<EventResponseDto> {
        return this.eventsService.createEvent(dto);
    }

    /**
     * Ingest multiple notification events in batch
     */
    @Post('batch')
    @Public()
    @HttpCode(HttpStatus.ACCEPTED)
    async createBatchEvents(@Body() dto: CreateBatchEventsDto): Promise<BatchEventResponseDto> {
        return this.eventsService.createBatchEvents(dto.events);
    }

    /**
     * Get event details by eventId
     */
    @Get(':eventId')
    async getEvent(@Param('eventId') eventId: string) {
        const event = await this.eventsService.getEvent(eventId);

        if (!event) {
            throw new NotFoundException(`Event not found: ${eventId}`);
        }

        return event;
    }

    /**
     * Get event status with delivery information
     */
    @Get(':eventId/status')
    async getEventStatus(@Param('eventId') eventId: string) {
        const status = await this.eventsService.getEventStatus(eventId);

        if (!status) {
            throw new NotFoundException(`Event not found: ${eventId}`);
        }

        return status;
    }
}
