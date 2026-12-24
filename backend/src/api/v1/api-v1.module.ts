import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuthModule } from '../../auth/auth.module';
import { AppointmentsModule } from '../../appointments/appointments.module';
import { PractitionersModule } from '../../practitioners/practitioners.module';
import { SearchModule } from '../../search/search.module';
import { DocumentsModule } from '../../documents/documents.module';
import { BeneficiariesModule } from '../../beneficiaries/beneficiaries.module';
import { V1HealthController } from './v1-health.controller';
import { V1AuthController } from './v1-auth.controller';
import { V1AppointmentsController } from './v1-appointments.controller';
import { V1PractitionersController } from './v1-practitioners.controller';
import { V1SearchController } from './v1-search.controller';
import { V1PractitionerWorkflowController } from './v1-practitioner-workflow.controller';
import { V1DocumentsController } from './v1-documents.controller';
import { V1BeneficiariesController } from './v1-beneficiaries.controller';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    AppointmentsModule,
    PractitionersModule,
    SearchModule,
    DocumentsModule,
    BeneficiariesModule,
  ],
  controllers: [
    V1HealthController,
    V1AuthController,
    V1AppointmentsController,
    V1PractitionersController,
    V1SearchController,
    V1PractitionerWorkflowController,
    V1DocumentsController,
    V1BeneficiariesController,
  ],
})
export class ApiV1Module {}