import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  AppointmentStatus,
  ConsultationType,
  NotificationType,
  UserRole,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LivekitService } from '../livekit/livekit.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { AuthUser } from '../auth/current-user.decorator';
import { computeVisioState } from './visio.util';

@Injectable()
export class AppointmentsService {
  constructor(
    private prisma: PrismaService,
    private livekit: LivekitService,
  ) {}

  async create(user: AuthUser, dto: CreateAppointmentDto) {
    if (user.role !== UserRole.PATIENT) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message:
          'Seul un compte patient peut réserver un rendez-vous.',
      });
    }

    const practitioner = await this.prisma.practitioner.findUnique({
      where: { id: dto.practitionerId },
    });
    if (!practitioner) throw new NotFoundException('Praticien introuvable');
    if (practitioner.userId === user.userId) {
      throw new BadRequestException(
        'Impossible de réserver un rendez-vous avec vous-même.',
      );
    }

    const minutes = practitioner.consultationMinutes;
    if (!Number.isFinite(minutes) || minutes < 10 || minutes > 60) {
      throw new BadRequestException('Durée de consultation invalide');
    }

    const startsAt = new Date(dto.startsAt);
    if (Number.isNaN(startsAt.getTime()))
      throw new BadRequestException('Date invalide');
    if (startsAt.getTime() < Date.now())
      throw new BadRequestException('Créneau dans le passé');

    const type = dto.type;
    if (type === ConsultationType.VIDEO && !practitioner.acceptsVideo)
      throw new BadRequestException('Téléconsultation non proposée');
    if (type === ConsultationType.IN_PERSON && !practitioner.acceptsInPerson)
      throw new BadRequestException('Consultation au cabinet non proposée');

    const endsAt = new Date(startsAt.getTime() + minutes * 60 * 1000);

    const blocked = await this.prisma.slotBlock.findFirst({
      where: {
        practitionerId: dto.practitionerId,
        startsAt: { lt: endsAt },
        endsAt: { gt: startsAt },
      },
    });
    if (blocked) {
      throw new ConflictException({
        code: 'SLOT_BLOCKED',
        message: 'Créneau bloqué par le praticien',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const overlap = await tx.appointment.findFirst({
        where: {
          practitionerId: dto.practitionerId,
          status: {
            in: [
              AppointmentStatus.PENDING,
              AppointmentStatus.CONFIRMED,
            ],
          },
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        },
      });
      if (overlap) {
        throw new ConflictException({
          code: 'SLOT_TAKEN',
          message: 'Créneau déjà réservé pour ce praticien',
        });
      }

      const status = practitioner.requiresApproval
        ? AppointmentStatus.PENDING
        : AppointmentStatus.CONFIRMED;

      const roomName =
        type === ConsultationType.VIDEO && status === AppointmentStatus.CONFIRMED
          ? `appt-${crypto.randomUUID()}`
          : null;

      const appointment = await tx.appointment.create({
        data: {
          patientId: user.userId,
          practitionerId: dto.practitionerId,
          beneficiaryId: dto.beneficiaryId ?? null,
          consultationReason: dto.consultationReason ?? null,
          startsAt,
          endsAt,
          type,
          status,
          livekitRoomName: roomName,
        },
        include: this.appointmentIncludes(),
      });

      if (status === AppointmentStatus.CONFIRMED) {
        await tx.notificationLog.create({
          data: {
            appointmentId: appointment.id,
            type: NotificationType.CONFIRMATION,
          },
        });
      }

      return this.enrichForUser(appointment, user);
    });
  }

  async listForUser(user: AuthUser) {
    const rows =
      user.role === UserRole.PATIENT
        ? await this.prisma.appointment.findMany({
            where: { patientId: user.userId },
            include: this.appointmentIncludes(),
            orderBy: { startsAt: 'asc' },
          })
        : await this.prisma.appointment.findMany({
            where: { practitioner: { userId: user.userId } },
            include: this.appointmentIncludes(),
            orderBy: { startsAt: 'asc' },
          });

    return rows.map((a) => this.enrichForUser(a, user));
  }

  async getOne(user: AuthUser, id: string) {
    const appt = await this.prisma.appointment.findUnique({
      where: { id },
      include: this.appointmentIncludesFull(),
    });
    if (!appt) throw new NotFoundException('RDV introuvable');
    this.assertCanAccess(user, appt);
    return this.enrichForUser(appt, user);
  }

  async cancel(user: AuthUser, id: string) {
    const appt = await this.prisma.appointment.findUnique({
      where: { id },
      include: { practitioner: true },
    });
    if (!appt) throw new NotFoundException('RDV introuvable');
    this.assertCanCancel(user, appt);
    if (
      appt.status === AppointmentStatus.CANCELLED ||
      appt.status === AppointmentStatus.COMPLETED
    ) {
      throw new BadRequestException('RDV déjà clôturé');
    }
    const updated = await this.prisma.appointment.update({
      where: { id },
      data: { status: AppointmentStatus.CANCELLED },
      include: this.appointmentIncludes(),
    });
    return this.enrichForUser(updated, user);
  }

  async reschedule(user: AuthUser, id: string, startsAtIso: string) {
    const appt = await this.prisma.appointment.findUnique({
      where: { id },
      include: { practitioner: true },
    });
    if (!appt) throw new NotFoundException('RDV introuvable');
    this.assertCanCancel(user, appt);
    const startsAt = new Date(startsAtIso);
    if (Number.isNaN(startsAt.getTime()))
      throw new BadRequestException('Date invalide');
    const minutes = appt.practitioner.consultationMinutes;
    const endsAt = new Date(startsAt.getTime() + minutes * 60 * 1000);

    return this.prisma.$transaction(async (tx) => {
      const overlap = await tx.appointment.findFirst({
        where: {
          id: { not: id },
          practitionerId: appt.practitionerId,
          status: {
            in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED],
          },
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        },
      });
      if (overlap) {
        throw new ConflictException({
          code: 'SLOT_TAKEN',
          message: 'Créneau déjà réservé',
        });
      }
      const updated = await tx.appointment.update({
        where: { id },
        data: {
          startsAt,
          endsAt,
          status:
            appt.practitioner.requiresApproval &&
            appt.status === AppointmentStatus.PENDING
              ? AppointmentStatus.PENDING
              : AppointmentStatus.CONFIRMED,
        },
        include: this.appointmentIncludes(),
      });
      return this.enrichForUser(updated, user);
    });
  }

  async prolongVisio(user: AuthUser, id: string) {
    const appt = await this.loadVideoAppt(id);
    this.assertCanAccess(user, appt);
    const minutes = appt.practitioner.consultationMinutes;
    const base = Math.max(
      Date.now(),
      appt.visioExtendedUntil?.getTime() ?? appt.endsAt.getTime(),
    );
    const updated = await this.prisma.appointment.update({
      where: { id },
      data: {
        visioExtendedUntil: new Date(base + minutes * 60 * 1000),
        visioEndedAt: null,
      },
      include: this.appointmentIncludes(),
    });
    return this.enrichForUser(updated, user);
  }

  async endVisio(user: AuthUser, id: string) {
    const appt = await this.loadVideoAppt(id);
    this.assertCanAccess(user, appt);
    const updated = await this.prisma.appointment.update({
      where: { id },
      data: { visioEndedAt: new Date() },
      include: this.appointmentIncludes(),
    });
    return this.enrichForUser(updated, user);
  }

  async visioState(user: AuthUser, id: string) {
    const appt = await this.loadVideoAppt(id);
    this.assertCanAccess(user, appt);
    return computeVisioState(appt);
  }

  async videoToken(appointmentId: string, user: AuthUser) {
    const appt = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        practitioner: { include: { user: true } },
        patient: true,
      },
    });
    if (!appt) throw new NotFoundException('RDV introuvable');
    if (appt.type !== ConsultationType.VIDEO)
      throw new BadRequestException('RDV non vidéo');
    if (appt.status !== AppointmentStatus.CONFIRMED)
      throw new UnprocessableEntityException({
        code: 'APPOINTMENT_NOT_CONFIRMED',
        message: 'RDV non confirmé',
      });

    this.assertCanAccess(user, appt);

    const state = computeVisioState(appt);
    if (!state.joinable) {
      throw new UnprocessableEntityException({
        code: 'VISIO_WINDOW_CLOSED',
        message: state.joinMessage,
      });
    }

    const windowEnd = new Date(state.windowEndsAt!).getTime();
    const roomName = appt.livekitRoomName ?? `appt-${appt.id}`;
    if (!appt.livekitRoomName) {
      await this.prisma.appointment.update({
        where: { id: appt.id },
        data: { livekitRoomName: roomName },
      });
    }

    const identity = user.userId;
    const name =
      user.role === UserRole.PATIENT
        ? appt.patient.fullName
        : appt.practitioner.user.fullName;

    const lk = await this.livekit.createParticipantToken({
      roomName,
      identity,
      name,
      expiresAt: new Date(windowEnd),
    });
    return { ...lk, visio: state };
  }

  private async loadVideoAppt(id: string) {
    const appt = await this.prisma.appointment.findUnique({
      where: { id },
      include: { practitioner: { include: { user: true } }, patient: true },
    });
    if (!appt) throw new NotFoundException('RDV introuvable');
    if (appt.type !== ConsultationType.VIDEO)
      throw new BadRequestException('RDV non vidéo');
    return appt;
  }

  private assertCanAccess(
    user: AuthUser,
    appt: {
      patientId: string;
      practitioner: { userId: string };
    },
  ) {
    const isPatient =
      user.role === UserRole.PATIENT && appt.patientId === user.userId;
    const isPractitioner =
      user.role === UserRole.PRACTITIONER &&
      appt.practitioner.userId === user.userId;
    if (!isPatient && !isPractitioner) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Accès refusé',
      });
    }
  }

  private assertCanCancel(
    user: AuthUser,
    appt: {
      patientId: string;
      practitionerId: string;
      practitioner?: { userId: string };
    },
  ) {
    if (user.role === UserRole.PATIENT && appt.patientId === user.userId)
      return;
    if (
      user.role === UserRole.PRACTITIONER &&
      appt.practitioner?.userId === user.userId
    )
      return;
    throw new ForbiddenException({
      code: 'FORBIDDEN',
      message: 'Accès refusé',
    });
  }

  enrichForUser(a: Record<string, unknown> & {
      type: ConsultationType;
      status: AppointmentStatus;
      startsAt: Date;
      endsAt: Date;
      visioExtendedUntil?: Date | null;
      visioEndedAt?: Date | null;
      practitioner?: { user: { fullName: string }; consultationMinutes: number };
      patient?: { fullName: string };
    },
    user: AuthUser,
  ) {
    const pr = a.practitioner;
    const minutes = pr?.consultationMinutes ?? 20;
    const visio = computeVisioState(a as Parameters<typeof computeVisioState>[0]);
    return {
      ...a,
      durationMinutes: minutes,
      joinable: visio.joinable,
      joinMessage: visio.joinMessage,
      visioPhase: visio.phase,
      visio,
      displayName:
        user.role === UserRole.PATIENT
          ? pr?.user.fullName ?? 'Praticien'
          : a.patient?.fullName ?? 'Patient',
      displayLabel: user.role === UserRole.PATIENT ? 'Praticien' : 'Patient',
    };
  }

  private appointmentIncludes() {
    return {
      practitioner: {
        include: {
          user: { select: { fullName: true } },
        },
      },
      patient: { select: { fullName: true, email: true } },
    };
  }

  private appointmentIncludesFull() {
    return {
      practitioner: {
        include: { user: { select: { fullName: true, email: true } } },
      },
      patient: { select: { fullName: true, email: true } },
      notifications: { orderBy: { sentAt: 'desc' as const } },
    };
  }
}