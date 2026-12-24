import { ConsultationType } from '@prisma/client';
import { IsEnum, IsISO8601, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateAppointmentDto {
  @IsUUID()
  practitionerId!: string;

  @IsISO8601()
  startsAt!: string;

  @IsEnum(ConsultationType)
  type!: ConsultationType;

  @IsOptional()
  @IsUUID()
  beneficiaryId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  consultationReason?: string;
}