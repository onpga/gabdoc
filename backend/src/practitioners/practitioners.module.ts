import { Module } from '@nestjs/common';
import { AppointmentsModule } from '../appointments/appointments.module';
import { PractitionersController } from './practitioners.controller';
import { PractitionersService } from './practitioners.service';
import { SlotsService } from './slots.service';
import { PractitionerWorkflowService } from './practitioner-workflow.service';

@Module({
  imports: [AppointmentsModule],
  controllers: [PractitionersController],
  providers: [PractitionersService, SlotsService, PractitionerWorkflowService],
  exports: [
    PractitionersService,
    SlotsService,
    PractitionerWorkflowService,
  ],
})
export class PractitionersModule {}