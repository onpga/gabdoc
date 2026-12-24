import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { RolesGuard } from '../../auth/roles.guard';
import { Roles } from '../../auth/roles.decorator';
import { CurrentUser, AuthUser } from '../../auth/current-user.decorator';
import { PractitionerWorkflowService } from '../../practitioners/practitioner-workflow.service';

@Controller('api/v1/practitioner')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.PRACTITIONER)
export class V1PractitionerWorkflowController {
  constructor(private workflow: PractitionerWorkflowService) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.workflow.me(user);
  }

  @Patch('profile')
  updateProfile(
    @CurrentUser() user: AuthUser,
    @Body() body: { consultationMinutes?: number; requiresApproval?: boolean },
  ) {
    return this.workflow.updateProfile(user, body);
  }

  @Get('appointments/pending')
  pending(@CurrentUser() user: AuthUser) {
    return this.workflow.listPending(user);
  }

  @Post('appointments/:id/accept')
  accept(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.workflow.accept(user, id);
  }

  @Post('appointments/:id/reject')
  reject(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.workflow.reject(user, id);
  }

  @Get('slot-blocks')
  blocks(@CurrentUser() user: AuthUser) {
    return this.workflow.listBlocks(user);
  }

  @Post('slot-blocks')
  addBlock(
    @CurrentUser() user: AuthUser,
    @Body() body: { startsAt: string; endsAt: string; reason?: string },
  ) {
    return this.workflow.addSlotBlock(user, body);
  }

  @Delete('slot-blocks/:id')
  removeBlock(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.workflow.removeSlotBlock(user, id);
  }
}