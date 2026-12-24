import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { RolesGuard } from '../../auth/roles.guard';
import { Roles } from '../../auth/roles.decorator';
import { CurrentUser, AuthUser } from '../../auth/current-user.decorator';
import { BeneficiariesService } from '../../beneficiaries/beneficiaries.service';

@Controller('api/v1/beneficiaries')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.PATIENT)
export class V1BeneficiariesController {
  constructor(private beneficiaries: BeneficiariesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.beneficiaries.list(user);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() body: { fullName: string; relation?: string },
  ) {
    return this.beneficiaries.create(user, body);
  }
}