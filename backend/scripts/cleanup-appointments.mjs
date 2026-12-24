/**
 * Supprime les RDV incohérents : patient = même personne que le praticien.
 * Prod : railway ssh -s gabdoc-api -- node scripts/cleanup-appointments.mjs
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const all = await prisma.appointment.findMany({
    include: {
      patient: { select: { id: true, email: true, fullName: true, role: true } },
      practitioner: { select: { id: true, userId: true, user: { select: { email: true } } } },
    },
  });

  const self = all.filter((a) => a.patientId === a.practitioner.userId);
  const pracAsPatient = all.filter((a) => a.patient.role === 'PRACTITIONER');

  const toDelete = [...new Set([...self, ...pracAsPatient].map((a) => a.id))];

  console.log('RDV total:', all.length);
  console.log('À supprimer (auto-réservation / praticien comme patient):', toDelete.length);

  if (toDelete.length) {
    await prisma.notificationLog.deleteMany({
      where: { appointmentId: { in: toDelete } },
    });
    await prisma.appointment.deleteMany({ where: { id: { in: toDelete } } });
    for (const id of toDelete) console.log('supprimé', id);
  }

  const left = await prisma.appointment.count();
  console.log('RDV restants:', left);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });