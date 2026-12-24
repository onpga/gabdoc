import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser, AuthUser } from '../../auth/current-user.decorator';
import { AppointmentsService } from '../../appointments/appointments.service';
import { CreateAppointmentDto } from '../../appointments/dto/create-appointment.dto';

@Controller('api/v1/appointments')
@UseGuards(JwtAuthGuard)
export class V1AppointmentsController {
  constructor(private appointments: AppointmentsService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateAppointmentDto) {
    return this.appointments.create(user, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.appointments.listForUser(user);
  }

  @Get(':id')
  one(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.appointments.getOne(user, id);
  }

  @Get(':id/video-token')
  videoToken(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.appointments.videoToken(id, user);
  }

  @Get(':id/visio-state')
  visioState(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.appointments.visioState(user, id);
  }

  @Post(':id/visio/prolong')
  prolong(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.appointments.prolongVisio(user, id);
  }

  @Post(':id/visio/end')
  endVisio(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.appointments.endVisio(user, id);
  }

  @Patch(':id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.appointments.cancel(user, id);
  }

  @Patch(':id/reschedule')
  reschedule(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body('startsAt') startsAt: string,
  ) {
    return this.appointments.reschedule(user, id, startsAt);
  }
}