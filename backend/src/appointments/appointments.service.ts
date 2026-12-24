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
  Practitioner,
  Prisma,
  UserRole,
} from '@prisma/client';
import { isISO8601 } from 'class-validator';
import { startOfDayLibreville } from '../common/timezone';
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

  // Les réservations et les blocages lisent le planning puis écrivent dans
  // deux tables distinctes. PostgreSQL doit aussi détecter les insertions concurrentes.
  async calendarTransaction<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>) {
    try {
      return await this.prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        throw new ConflictException({
          code: 'SLOT_TAKEN',
          message: 'Le planning a changé. Actualisez les créneaux disponibles.',
        });
      }
      throw error;
    }
  }

  async assertNoBooking(
    tx: Prisma.TransactionClient,
    practitionerId: string,
    startsAt: Date,
    endsAt: Date,
    exceptId?: string,
  ) {
    const overlap = await tx.appointment.findFirst({
      where: {
        practitionerId,
        ...(exceptId ? { id: { not: exceptId } } : {}),
        status: { in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED] },
        startsAt: { lt: endsAt },
        endsAt: { gt: startsAt },
      },
      select: { id: true },
    });
    if (overlap) {
      throw new ConflictException({
        code: 'SLOT_TAKEN',
        message: 'Créneau déjà réservé pour ce praticien',
      });
    }
  }

  private async availableSlot(
    tx: Prisma.TransactionClient,
    practitioner: Practitioner,
    startsAtIso: string,
    type: ConsultationType,
    exceptId?: string,
  ) {
    const minutes = practitioner.consultationMinutes;
    if (!Number.isInteger(minutes) || minutes < 10 || minutes > 60) {
      throw new BadRequestException('Durée de consultation invalide');
    }

    if (!isISO8601(startsAtIso, { strict: true }))
      throw new BadRequestException('Date invalide');
    const startsAt = new Date(startsAtIso);
    if (Number.isNaN(startsAt.getTime()))
      throw new BadRequestException('Date invalide');
    if (startsAt.getTime() <= Date.now())
      throw new BadRequestException('Créneau dans le passé');

    if (type === ConsultationType.VIDEO && !practitioner.acceptsVideo)
      throw new BadRequestException('Téléconsultation non proposée');
    if (type === ConsultationType.IN_PERSON && !practitioner.acceptsInPerson)
      throw new BadRequestException('Consultation au cabinet non proposée');

    // Même grille que SlotsService : 9 h–17 h à Libreville, y compris les durées du seed.
    const stepMs = minutes * 60_000;
    const day = startOfDayLibreville(startsAt).getTime();
    const opening = day + 9 * 3_600_000;
    const endsAt = new Date(startsAt.getTime() + stepMs);
    if (
      startsAt.getTime() < opening ||
      endsAt.getTime() > day + 17 * 3_600_000 ||
      (startsAt.getTime() - opening) % stepMs !== 0
    ) {
      throw new BadRequestException('Créneau hors calendrier du praticien');
    }

    const blocked = await tx.slotBlock.findFirst({
      where: {
        practitionerId: practitioner.id,
        startsAt: { lt: endsAt },
        endsAt: { gt: startsAt },
      },
      select: { id: true },
    });
    if (blocked) {
      throw new ConflictException({
        code: 'SLOT_BLOCKED',
        message: 'Créneau bloqué par le praticien',
      });
    }

    await this.assertNoBooking(tx, practitioner.id, startsAt, endsAt, exceptId);
    return { startsAt, endsAt };
  }

  async create(user: AuthUser, dto: CreateAppointmentDto) {
    if (user.role !== UserRole.PATIENT) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Seul un compte patient peut réserver un rendez-vous.',
      });
    }

    return this.calendarTransaction(async (tx) => {
      const practitioner = await tx.practitioner.findUnique({
        where: { id: dto.practitionerId },
      });
      if (!practitioner) throw new NotFoundException('Praticien introuvable');
      if (practitioner.userId === user.userId) {
        throw new BadRequestException(
          'Impossible de réserver un rendez-vous avec vous-même.',
        );
      }
      if (dto.beneficiaryId != null) {
        const beneficiary = await tx.beneficiary.findFirst({
          where: { id: dto.beneficiaryId, ownerId: user.userId },
          select: { id: true },
        });
        if (!beneficiary) throw new NotFoundException('Bénéficiaire introuvable');
      }

      const type = dto.type;
      const { startsAt, endsAt } = await this.availableSlot(
        tx, practitioner, dto.startsAt, type,
      );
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
    const beneficiary = appt.beneficiaryId
      ? await this.prisma.beneficiary.findFirst({
          where: { id: appt.beneficiaryId, ownerId: appt.patientId },
          select: { fullName: true },
        })
      : null;
    return this.enrichForUser({ ...appt, beneficiary }, user);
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
    return this.calendarTransaction(async (tx) => {
      const appt = await tx.appointment.findUnique({
        where: { id },
        include: { practitioner: true },
      });
      if (!appt) throw new NotFoundException('RDV introuvable');
      this.assertCanAccess(user, appt);
      if (
        (appt.status !== AppointmentStatus.PENDING &&
          appt.status !== AppointmentStatus.CONFIRMED) ||
        appt.startsAt.getTime() <= Date.now() ||
        appt.visioEndedAt
      ) {
        throw new BadRequestException('Ce rendez-vous ne peut plus être reporté');
      }
      const slot = await this.availableSlot(
        tx, appt.practitioner, startsAtIso, appt.type, id,
      );
      const updated = await tx.appointment.update({
        where: { id },
        data: slot,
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
    const minutes = Math.round((a.endsAt.getTime() - a.startsAt.getTime()) / 60_000);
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