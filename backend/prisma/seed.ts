import {
  AppointmentStatus,
  ConsultationType,
  PrismaClient,
  UserRole,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { readFileSync } from 'fs';
import { join } from 'path';

const prisma = new PrismaClient();

const DEMO_PASSWORD = 'Demo1234!';

type DemoPractitioner = {
  fullName: string;
  email: string;
  specialty: string;
  city: string;
  minutes: number;
  address: string;
  acceptsVideo: boolean;
  photoUrl?: string;
};

const practitioners: DemoPractitioner[] = JSON.parse(
  readFileSync(join(__dirname, 'demo-practitioners.json'), 'utf8'),
);

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  for (const p of practitioners) {
    const photoUrl =
      p.photoUrl ??
      `https://i.pravatar.cc/400?u=${encodeURIComponent(p.email)}`;

    const user = await prisma.user.upsert({
      where: { email: p.email },
      update: {
        fullName: p.fullName,
        practitioner: {
          update: {
            specialty: p.specialty,
            city: p.city,
            address: p.address,
            consultationMinutes: p.minutes,
            acceptsVideo: p.acceptsVideo,
            photoUrl,
          },
        },
      },
      create: {
        email: p.email,
        passwordHash,
        fullName: p.fullName,
        phone: '+241060000000',
        city: p.city,
        role: UserRole.PRACTITIONER,
        practitioner: {
          create: {
            specialty: p.specialty,
            city: p.city,
            address: p.address,
            consultationMinutes: p.minutes,
            acceptsVideo: p.acceptsVideo,
            acceptsInPerson: true,
            bio: `Consultations ${p.specialty.toLowerCase()} à ${p.city}.`,
            photoUrl,
          },
        },
      },
    });
    console.log('Praticien:', user.email);
  }

  const patient = await prisma.user.upsert({
    where: { email: 'patient.demo@gabdoc.ga' },
    update: {},
    create: {
      email: 'patient.demo@gabdoc.ga',
      passwordHash,
      fullName: 'Marie Okomo',
      phone: '+241070000000',
      city: 'Libreville',
      role: UserRole.PATIENT,
    },
  });
  console.log('Patient:', patient.email);

  const mba = await prisma.practitioner.findFirst({
    where: { user: { email: 'dr.mba@gabdoc.ga' } },
  });
  if (mba) {
    const now = Date.now();
    const startsAt = new Date(now - 2 * 60 * 1000);
    const endsAt = new Date(now + mba.consultationMinutes * 60 * 1000);
    const visio = await prisma.appointment.findFirst({
      where: {
        patientId: patient.id,
        type: ConsultationType.VIDEO,
        status: AppointmentStatus.CONFIRMED,
      },
      orderBy: { startsAt: 'asc' },
    });
    if (visio) {
      await prisma.appointment.update({
        where: { id: visio.id },
        data: { startsAt, endsAt },
      });
      console.log('Visio démo « maintenant »:', visio.id);
    } else {
      await prisma.appointment.create({
        data: {
          patientId: patient.id,
          practitionerId: mba.id,
          startsAt,
          endsAt,
          type: ConsultationType.VIDEO,
          status: AppointmentStatus.CONFIRMED,
          livekitRoomName: `appt-${crypto.randomUUID()}`,
        },
      });
      console.log('Visio démo « maintenant » créée');
    }
  }

  console.log(`Mot de passe démo pour tous les comptes : ${DEMO_PASSWORD}`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });