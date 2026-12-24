import { Injectable, NotFoundException } from '@nestjs/common';
import { AppointmentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  librevilleLocalToUtc,
  librevilleParts,
  startOfDayLibreville,
} from '../common/timezone';

export type SlotStatus = 'available' | 'booked' | 'blocked' | 'pending';

@Injectable()
export class SlotsService {
  constructor(private prisma: PrismaService) {}

  async listAvailable(practitionerId: string, fromIso?: string) {
    const practitioner = await this.prisma.practitioner.findUnique({
      where: { id: practitionerId },
    });
    if (!practitioner) throw new NotFoundException('Praticien introuvable');

    const stepMs = practitioner.consultationMinutes * 60 * 1000;
    const from = fromIso ? new Date(fromIso) : new Date();
    const startDay = startOfDayLibreville(from);
    const days = 7;
    const workStartHour = 9;
    const workEndHour = 17;

    const rangeEnd = new Date(startDay);
    rangeEnd.setUTCDate(rangeEnd.getUTCDate() + days);

    const [booked, blocks] = await Promise.all([
      this.prisma.appointment.findMany({
        where: {
          practitionerId,
          status: {
            in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED],
          },
          startsAt: { gte: startDay, lt: rangeEnd },
        },
        select: { startsAt: true, endsAt: true, status: true },
      }),
      this.prisma.slotBlock.findMany({
        where: {
          practitionerId,
          startsAt: { lt: rangeEnd },
          endsAt: { gt: startDay },
        },
      }),
    ]);

    const calendar: {
      startsAt: string;
      endsAt: string;
      status: SlotStatus;
      durationMinutes: number;
    }[] = [];

    for (let d = 0; d < days; d++) {
      const base = new Date(startDay);
      base.setUTCDate(base.getUTCDate() + d);
      const bp = librevilleParts(base);
      let cursor = librevilleLocalToUtc(bp.year, bp.month, bp.day, workStartHour, 0);
      const dayEnd = librevilleLocalToUtc(bp.year, bp.month, bp.day, workEndHour, 0);

      while (cursor.getTime() + stepMs <= dayEnd.getTime()) {
        const slotStart = new Date(cursor);
        const slotEnd = new Date(cursor.getTime() + stepMs);
        if (slotStart.getTime() <= Date.now()) {
          cursor = slotEnd;
          continue;
        }
        const blocked = blocks.some(
          (b) => slotStart < b.endsAt && slotEnd > b.startsAt,
        );
        const booking = booked.find(
          (b) => slotStart < b.endsAt && slotEnd > b.startsAt,
        );
        let status: SlotStatus = 'available';
        if (blocked) status = 'blocked';
        else if (booking) {
          status =
            booking.status === AppointmentStatus.PENDING ? 'pending' : 'booked';
        }
        calendar.push({
          startsAt: slotStart.toISOString(),
          endsAt: slotEnd.toISOString(),
          status,
          durationMinutes: practitioner.consultationMinutes,
        });
        cursor = slotEnd;
      }
    }

    const legacyIso = calendar
      .filter((s) => s.status === 'available')
      .map((s) => s.startsAt);

    return {
      practitionerId,
      consultationMinutes: practitioner.consultationMinutes,
      timezone: 'Africa/Libreville',
      slots: legacyIso,
      calendar,
    };
  }
}