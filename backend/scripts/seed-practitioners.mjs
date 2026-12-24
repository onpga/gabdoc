/**
 * Upsert praticiens démo depuis prisma/demo-practitioners.json
 * Prod : railway ssh -s gabdoc-api -- node scripts/seed-practitioners.mjs
 */
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcrypt';
import { PrismaClient, UserRole } from '@prisma/client';

const __dirname = dirname(fileURLToPath(import.meta.url));
const prisma = new PrismaClient();
const DEMO_PASSWORD = 'Demo1234!';

const jsonPath = join(__dirname, '..', 'prisma', 'demo-practitioners.json');
const practitioners = JSON.parse(readFileSync(jsonPath, 'utf8'));

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  for (const p of practitioners) {
    const photoUrl =
      p.photoUrl ?? `https://i.pravatar.cc/400?u=${encodeURIComponent(p.email)}`;
    const user = await prisma.user.upsert({
      where: { email: p.email },
      update: {
        fullName: p.fullName,
        city: p.city,
        practitioner: {
          update: {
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
    console.log('OK', user.email);
  }
  const count = await prisma.practitioner.count();
  console.log('Total praticiens en base:', count);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });