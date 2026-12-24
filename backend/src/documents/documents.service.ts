import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../auth/current-user.decorator';

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const UPLOAD_ROOT = join(__dirname, '..', '..', '..', 'uploads');

@Injectable()
export class DocumentsService {
  constructor(private prisma: PrismaService) {}

  async listForAppointment(user: AuthUser, appointmentId: string) {
    const appt = await this.loadAppt(appointmentId);
    this.assertAccess(user, appt);
    return this.prisma.document.findMany({
      where: { appointmentId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listPatientSeed(user: AuthUser) {
    if (user.role !== UserRole.PATIENT) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Accès refusé' });
    }
    return this.prisma.document.findMany({
      where: {
        patientId: user.userId,
        OR: [
          { appointmentId: null },
          { appointment: { patientId: user.userId } },
        ],
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async upload(
    user: AuthUser,
    appointmentId: string,
    file: Express.Multer.File,
  ) {
    const appt = await this.loadAppt(appointmentId);
    this.assertAccess(user, appt);

    if (!file) throw new NotFoundException('Fichier manquant');
    if (file.size > MAX_BYTES) {
      throw new PayloadTooLargeException('Fichier trop volumineux (max 8 Mo)');
    }
    if (!ALLOWED.has(file.mimetype)) {
      throw new UnsupportedMediaTypeException('Format non autorisé');
    }

    mkdirSync(UPLOAD_ROOT, { recursive: true });
    const id = randomUUID();
    const storagePath = join(UPLOAD_ROOT, id);
    writeFileSync(storagePath, file.buffer);

    return this.prisma.document.create({
      data: {
        id,
        appointmentId,
        patientId: appt.patientId,
        uploadedByUserId: user.userId,
        fileName: file.originalname.slice(0, 200),
        mimeType: file.mimetype,
        sizeBytes: file.size,
        storagePath,
      },
    });
  }

  async download(user: AuthUser, documentId: string) {
    const doc = await this.prisma.document.findUnique({
      where: { id: documentId },
      include: {
        appointment: {
          include: { practitioner: { include: { user: true } } },
        },
      },
    });
    if (!doc) throw new NotFoundException('Document introuvable');

    if (doc.appointment) {
      this.assertAccess(user, {
        patientId: doc.patientId,
        practitioner: doc.appointment.practitioner,
      });
    } else if (user.role !== UserRole.PATIENT || user.userId !== doc.patientId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Accès refusé' });
    }

    if (!existsSync(doc.storagePath)) {
      throw new NotFoundException('Fichier absent du stockage');
    }
    return {
      doc,
      stream: createReadStream(doc.storagePath),
    };
  }

  private async loadAppt(appointmentId: string) {
    const appt = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { practitioner: { include: { user: true } } },
    });
    if (!appt) throw new NotFoundException('RDV introuvable');
    return appt;
  }

  private assertAccess(
    user: AuthUser,
    appt: {
      patientId: string;
      practitioner: { userId: string };
    },
  ) {
    const okPatient =
      user.role === UserRole.PATIENT && appt.patientId === user.userId;
    const okPractitioner =
      user.role === UserRole.PRACTITIONER &&
      appt.practitioner.userId === user.userId;
    if (!okPatient && !okPractitioner) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Accès refusé' });
    }
  }
}