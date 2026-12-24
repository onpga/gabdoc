import { ConsultationType } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';

export class ListPractitionersQueryDto {
  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  specialty?: string;

  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsEnum(ConsultationType)
  type?: ConsultationType;
}