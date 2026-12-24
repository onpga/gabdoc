/**
 * Visio démo propre : nettoie RDV invalides + un seul RDV vidéo patient.demo ↔ Dr Mba « maintenant ».
 * railway ssh -s gabdoc-api -- node scripts/visio-fix.mjs
 */
import { PrismaClient, ConsultationType, AppointmentStatus } from '@prisma/client';

const prisma = new PrismaClient();
const PATIENT_EMAIL = 'patient.demo@gabdoc.ga';
const PRACTITIONER_EMAIL = 'dr.mba@gabdoc.ga';

async function main() {
  const patient = await prisma.user.findUnique({ where: { email: PATIENT_EMAIL } });
  const prUser = await prisma.user.findUnique({
    where: { email: PRACTITIONER_EMAIL },
    include: { practitioner: true },
  });
  if (!patient || !prUser?.practitioner) throw new Error('Comptes démo manquants');

  const all = await prisma.appointment.findMany({
    include: {
      patient: { select: { id: true, role: true } },
      practitioner: { select: { userId: true } },
    },
  });

  const badIds = all
    .filter(
      (a) =>
        a.patientId === a.practitioner.userId || a.patient.role === 'PRACTITIONER',
    )
    .map((a) => a.id);

  if (badIds.length) {
    await prisma.notificationLog.deleteMany({ where: { appointmentId: { in: badIds } } });
    await prisma.appointment.deleteMany({ where: { id: { in: badIds } } });
    console.log('Supprimé RDV invalides:', badIds.length);
  }

  const duplicates = await prisma.appointment.findMany({
    where: {
      patientId: patient.id,
      practitionerId: prUser.practitioner.id,
      type: ConsultationType.VIDEO,
    },
    orderBy: { startsAt: 'asc' },
  });

  let keep = duplicates[0];
  const drop = duplicates.slice(1).map((a) => a.id);
  if (drop.length) {
    await prisma.notificationLog.deleteMany({ where: { appointmentId: { in: drop } } });
    await prisma.appointment.deleteMany({ where: { id: { in: drop } } });
    console.log('Doublons vidéo supprimés:', drop.length);
  }

  const minutes = prUser.practitioner.consultationMinutes;
  const now = Date.now();
  const startsAt = new Date(now - 2 * 60 * 1000);
  const endsAt = new Date(now + minutes * 60 * 1000);
  const room = `appt-${crypto.randomUUID()}`;

  if (keep) {
    keep = await prisma.appointment.update({
      where: { id: keep.id },
      data: {
        startsAt,
        endsAt,
        status: AppointmentStatus.CONFIRMED,
        livekitRoomName: room,
      },
    });
  } else {
    keep = await prisma.appointment.create({
      data: {
        patientId: patient.id,
        practitionerId: prUser.practitioner.id,
        startsAt,
        endsAt,
        type: ConsultationType.VIDEO,
        status: AppointmentStatus.CONFIRMED,
        livekitRoomName: room,
      },
    });
  }

  console.log('RDV visio actif:', keep.id);
  console.log('Salle:', room);
  console.log('Patient → app Rejoindre | Praticien → /pro Rejoindre');
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });