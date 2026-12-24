/**
 * Met un RDV vidéo du patient démo dans la fenêtre LiveKit « maintenant ».
 * Prod : railway ssh -s gabdoc-api node scripts/visio-now.mjs
 *        ou railway run -s gabdoc-api node scripts/visio-now.mjs
 */
import { PrismaClient, ConsultationType, AppointmentStatus } from '@prisma/client';

const prisma = new PrismaClient();
const PATIENT_EMAIL = 'patient.demo@gabdoc.ga';
const PRACTITIONER_EMAIL = 'dr.mba@gabdoc.ga';

async function main() {
  const patient = await prisma.user.findUnique({ where: { email: PATIENT_EMAIL } });
  if (!patient) throw new Error(`Patient introuvable: ${PATIENT_EMAIL}`);

  const practitionerUser = await prisma.user.findUnique({
    where: { email: PRACTITIONER_EMAIL },
    include: { practitioner: true },
  });
  if (!practitionerUser?.practitioner) {
    throw new Error(`Praticien introuvable: ${PRACTITIONER_EMAIL}`);
  }

  const minutes = practitionerUser.practitioner.consultationMinutes;
  const now = Date.now();
  const startsAt = new Date(now - 2 * 60 * 1000);
  const endsAt = new Date(now + minutes * 60 * 1000);

  const existing = await prisma.appointment.findFirst({
    where: {
      patientId: patient.id,
      type: ConsultationType.VIDEO,
      status: AppointmentStatus.CONFIRMED,
    },
    orderBy: { startsAt: 'asc' },
  });

  let appt;
  if (existing) {
    appt = await prisma.appointment.update({
      where: { id: existing.id },
      data: { startsAt, endsAt },
    });
    console.log('RDV mis à jour (visio maintenant):', appt.id);
  } else {
    appt = await prisma.appointment.create({
      data: {
        patientId: patient.id,
        practitionerId: practitionerUser.practitioner.id,
        startsAt,
        endsAt,
        type: ConsultationType.VIDEO,
        status: AppointmentStatus.CONFIRMED,
        livekitRoomName: `appt-${crypto.randomUUID()}`,
      },
    });
    console.log('RDV créé (visio maintenant):', appt.id);
  }

  console.log('startsAt:', appt.startsAt.toISOString());
  console.log('endsAt:', appt.endsAt.toISOString());
  console.log('→ Rejoindre dans l’app entre 5 min avant et fin + 2 min (OK maintenant).');
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });