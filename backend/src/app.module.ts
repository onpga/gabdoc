import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { PractitionersModule } from './practitioners/practitioners.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { PrismaModule } from './prisma/prisma.module';
import { LivekitModule } from './livekit/livekit.module';
import { HealthController } from './health.controller';
import { InstallController } from './install/install.controller';
import { ApiV1Module } from './api/v1/api-v1.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    PractitionersModule,
    AppointmentsModule,
    LivekitModule,
    ApiV1Module,
  ],
  controllers: [HealthController, InstallController],
})
export class AppModule {}