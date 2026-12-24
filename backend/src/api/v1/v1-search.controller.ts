import { Controller, Delete, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser, AuthUser } from '../../auth/current-user.decorator';
import { SearchService } from '../../search/search.service';

@Controller('api/v1/search')
export class V1SearchController {
  constructor(private search: SearchService) {}

  @Get('suggest')
  @UseGuards(JwtAuthGuard)
  suggest(
    @CurrentUser() user: AuthUser,
    @Query('q') q?: string,
    @Query('type') type?: string,
    @Query('city') city?: string,
    @Query('specialty') specialty?: string,
  ) {
    return this.search.suggest(q ?? '', user.userId, type, { city, specialty });
  }

  @Get('suggest-public')
  suggestPublic(
    @Query('q') q?: string,
    @Query('type') type?: string,
    @Query('city') city?: string,
    @Query('specialty') specialty?: string,
  ) {
    return this.search.suggest(q ?? '', undefined, type, { city, specialty });
  }

  @Delete('recent')
  @UseGuards(JwtAuthGuard)
  clearRecent(@CurrentUser() user: AuthUser) {
    return this.search.clearRecent(user.userId);
  }
}
