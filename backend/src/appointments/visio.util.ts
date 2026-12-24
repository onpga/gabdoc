import { AppointmentStatus, ConsultationType } from '@prisma/client';

export const JOIN_EARLY_MS = 5 * 60 * 1000;
export const TOKEN_GRACE_MS = 2 * 60 * 1000;
export const VISIO_WARN_BEFORE_END_MS = 2 * 60 * 1000;

export type VisioPhase =
  | 'not_video'
  | 'not_confirmed'
  | 'waiting'
  | 'active'
  | 'warning'
  | 'elapsed'
  | 'ended'
  | 'closed';

export function computeVisioState(
  appt: {
    type: ConsultationType;
    status: AppointmentStatus;
    startsAt: Date;
    endsAt: Date;
    visioExtendedUntil?: Date | null;
    visioEndedAt?: Date | null;
  },
  now = Date.now(),
) {
  if (appt.type !== ConsultationType.VIDEO) {
    return {
      phase: 'not_video' as VisioPhase,
      joinable: false,
      joinMessage: 'RDV au cabinet',
      serverTime: new Date(now).toISOString(),
    };
  }
  if (appt.status !== AppointmentStatus.CONFIRMED) {
    return {
      phase: 'not_confirmed' as VisioPhase,
      joinable: false,
      joinMessage: 'RDV non confirmé',
      serverTime: new Date(now).toISOString(),
    };
  }
  if (appt.visioEndedAt) {
    return {
      phase: 'ended' as VisioPhase,
      joinable: false,
      joinMessage: 'Consultation terminée',
      serverTime: new Date(now).toISOString(),
    };
  }

  const effectiveEnd = (
    appt.visioExtendedUntil && appt.visioExtendedUntil.getTime() > appt.endsAt.getTime()
      ? appt.visioExtendedUntil
      : appt.endsAt
  ).getTime();
  const windowStart = appt.startsAt.getTime() - JOIN_EARLY_MS;
  const windowEnd = effectiveEnd + TOKEN_GRACE_MS;
  const warnAt = effectiveEnd - VISIO_WARN_BEFORE_END_MS;

  let phase: VisioPhase = 'closed';
  let joinable = false;
  let joinMessage = 'Créneau terminé (heure serveur)';

  if (now < windowStart) {
    phase = 'waiting';
    joinable = false;
    const min = Math.ceil((windowStart - now) / 60000);
    joinMessage =
      min <= 180
        ? `Ouverture dans ~${min} min (heure serveur)`
        : 'Visio : 5 min avant le créneau (heure serveur)';
  } else if (now > windowEnd) {
    phase = 'closed';
    joinable = false;
    joinMessage = 'Créneau terminé (heure serveur)';
  } else if (now >= warnAt && now < effectiveEnd) {
    phase = 'warning';
    joinable = true;
    joinMessage = 'Fin du créneau dans ~2 min — vous pouvez prolonger ou terminer';
  } else if (now >= effectiveEnd && now <= windowEnd) {
    phase = 'elapsed';
    joinable = true;
    joinMessage = 'Créneau écoulé — prolongez ou terminez la consultation';
  } else {
    phase = 'active';
    joinable = true;
    joinMessage = 'Visio ouverte — vous pouvez rejoindre';
  }

  return {
    phase,
    joinable,
    joinMessage,
    serverTime: new Date(now).toISOString(),
    effectiveEndsAt: new Date(effectiveEnd).toISOString(),
    windowEndsAt: new Date(windowEnd).toISOString(),
    warnAt: new Date(warnAt).toISOString(),
  };
}