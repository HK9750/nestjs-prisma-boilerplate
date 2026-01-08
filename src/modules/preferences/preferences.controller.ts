import {
    Controller,
    Get,
    Post,
    Put,
    Delete,
    Body,
    Param,
} from '@nestjs/common';
import { UserPreference } from '@app/common';
import { PreferencesService, DefaultPreference } from './preferences.service';
import { CreatePreferenceDto, UpdatePreferenceDto } from './dtos';

@Controller('preferences')
export class PreferencesController {
    constructor(private readonly preferencesService: PreferencesService) { }

    /**
     * Get user notification preferences
     */
    @Get(':userId')
    async getPreferences(@Param('userId') userId: string): Promise<UserPreference | DefaultPreference> {
        return this.preferencesService.getPreferences(userId);
    }

    /**
     * Create user notification preferences
     */
    @Post(':userId')
    async createPreferences(
        @Param('userId') userId: string,
        @Body() dto: CreatePreferenceDto,
    ): Promise<UserPreference> {
        return this.preferencesService.createPreferences(userId, dto);
    }

    /**
     * Update user notification preferences
     */
    @Put(':userId')
    async updatePreferences(
        @Param('userId') userId: string,
        @Body() dto: UpdatePreferenceDto,
    ): Promise<UserPreference> {
        return this.preferencesService.updatePreferences(userId, dto);
    }

    /**
     * Delete user notification preferences
     */
    @Delete(':userId')
    async deletePreferences(@Param('userId') userId: string): Promise<{ message: string }> {
        return this.preferencesService.deletePreferences(userId);
    }
}
