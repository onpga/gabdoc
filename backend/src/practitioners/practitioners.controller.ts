import { Controller, Get, Param, Query } from '@nestjs/common';
import { PractitionersService } from './practitioners.service';
import { ListPractitionersQueryDto } from './dto/list-practitioners.query';
import { SlotsService } from './slots.service';

@Controller('practitioners')
export class PractitionersController {
  constructor(
    private practitioners: PractitionersService,
    private slots: SlotsService,
  ) {}

  @Get()
  list(@Query() query: ListPractitionersQueryDto) {
    return this.practitioners.list(query);
  }

  @Get('meta/filters')
  filters() {
    return this.practitioners.filters();
  }

  @Get(':id/slots')
  slotsFor(
    @Param('id') id: string,
    @Query('from') from?: string,
  ) {
    return this.slots.listAvailable(id, from);
  }

  @Get(':id')
  one(@Param('id') id: string) {
    return this.practitioners.findOne(id);
  }
}