import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AppointmentStatus, ConsultationType, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../auth/current-user.decorator';
import { AppointmentsService } from '../appointments/appointments.service';

@Injectable()
export class PractitionerWorkflowService {
  constructor(
    private prisma: PrismaService,
    private appointments: AppointmentsService,
  ) {}

  private async practitionerFor(user: AuthUser) {
    if (user.role !== UserRole.PRACTITIONER) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Réservé aux praticiens',
      });
    }
    const p = await this.prisma.practitioner.findUnique({
      where: { userId: user.userId },
    });
    if (!p) throw new NotFoundException('Profil praticien introuvable');
    return p;
  }

  async listPending(user: AuthUser) {
    const p = await this.practitionerFor(user);
    const rows = await this.prisma.appointment.findMany({
      where: {
        practitionerId: p.id,
        status: AppointmentStatus.PENDING,
      },
      include: {
        practitioner: { include: { user: { select: { fullName: true } } } },
        patient: { select: { fullName: true, email: true } },
      },
      orderBy: { startsAt: 'asc' },
    });
    return rows.map((a) => this.appointments.enrichForUser(a, user));
  }

  async accept(user: AuthUser, appointmentId: string) {
    return this.decide(user, appointmentId, AppointmentStatus.CONFIRMED);
  }

  async reject(user: AuthUser, appointmentId: string) {
    return this.decide(user, appointmentId, AppointmentStatus.REJECTED);
  }

  private async decide(
    user: AuthUser,
    appointmentId: string,
    status: AppointmentStatus,
  ) {
    if (
      status !== AppointmentStatus.CONFIRMED &&
      status !== AppointmentStatus.REJECTED
    ) {
      throw new BadRequestException('Statut invalide');
    }
    const p = await this.practitionerFor(user);
    // Une validation ne doit pas réactiver un RDV annulé pendant la décision.
    return this.appointments.calendarTransaction(async (tx) => {
      const appt = await tx.appointment.findUnique({
        where: { id: appointmentId },
      });
      if (!appt || appt.practitionerId !== p.id) {
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'RDV introuvable',
        });
      }
      if (appt.status !== AppointmentStatus.PENDING) {
        throw new BadRequestException('RDV non en attente de validation');
      }
      const roomName =
        status === AppointmentStatus.CONFIRMED && appt.type === ConsultationType.VIDEO
          ? appt.livekitRoomName ?? `appt-${appt.id}`
          : appt.livekitRoomName;
      const updated = await tx.appointment.update({
        where: { id: appointmentId },
        data: { status, livekitRoomName: roomName },
        include: {
          practitioner: { include: { user: { select: { fullName: true } } } },
          patient: { select: { fullName: true, email: true } },
        },
      });
      return this.appointments.enrichForUser(updated, user);
    });
  }

  async addSlotBlock(
    user: AuthUser,
    body: { startsAt: string; endsAt: string; reason?: string },
  ) {
    const p = await this.practitionerFor(user);
    const startsAt = new Date(body.startsAt);
    const endsAt = new Date(body.endsAt);
    if (!(endsAt > startsAt)) throw new BadRequestException('Plage invalide');
    return this.appointments.calendarTransaction(async (tx) => {
      await this.appointments.assertNoBooking(tx, p.id, startsAt, endsAt);
      return tx.slotBlock.create({
        data: {
          practitionerId: p.id,
          startsAt,
          endsAt,
          reason: body.reason,
        },
      });
    });
  }

  async removeSlotBlock(user: AuthUser, blockId: string) {
    const p = await this.practitionerFor(user);
    const block = await this.prisma.slotBlock.findUnique({
      where: { id: blockId },
    });
    if (!block || block.practitionerId !== p.id) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Blocage introuvable' });
    }
    await this.prisma.slotBlock.delete({ where: { id: blockId } });
    return { deleted: true };
  }

  async listBlocks(user: AuthUser) {
    const p = await this.practitionerFor(user);
    return this.prisma.slotBlock.findMany({
      where: { practitionerId: p.id },
      orderBy: { startsAt: 'asc' },
    });
  }

  async me(user: AuthUser) {
    const p = await this.practitionerFor(user);
    return this.prisma.practitioner.findUnique({
      where: { id: p.id },
      include: {
        user: { select: { fullName: true, email: true, phone: true, city: true } },
      },
    });
  }

  async updateProfile(
    user: AuthUser,
    body: { consultationMinutes?: number; requiresApproval?: boolean },
  ) {
    const p = await this.practitionerFor(user);
    const data: { consultationMinutes?: number; requiresApproval?: boolean } = {};
    if (body.consultationMinutes !== undefined) {
      if (body.consultationMinutes !== 15 && body.consultationMinutes !== 20) {
        throw new BadRequestException('Durée autorisée : 15 ou 20 minutes');
      }
      data.consultationMinutes = body.consultationMinutes;
    }
    if (body.requiresApproval !== undefined) {
      data.requiresApproval = Boolean(body.requiresApproval);
    }
    return this.prisma.practitioner.update({
      where: { id: p.id },
      data,
      include: {
        user: { select: { fullName: true, email: true, phone: true, city: true } },
      },
    });
  }
}