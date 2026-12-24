import { ForbiddenException, Injectable } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../auth/current-user.decorator';

@Injectable()
export class BeneficiariesService {
  constructor(private prisma: PrismaService) {}

  private assertPatient(user: AuthUser) {
    if (user.role !== UserRole.PATIENT) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Réservé aux patients' });
    }
  }

  list(user: AuthUser) {
    this.assertPatient(user);
    return this.prisma.beneficiary.findMany({
      where: { ownerId: user.userId },
      orderBy: { fullName: 'asc' },
    });
  }

  create(user: AuthUser, body: { fullName: string; relation?: string }) {
    this.assertPatient(user);
    return this.prisma.beneficiary.create({
      data: {
        ownerId: user.userId,
        fullName: body.fullName,
        relation: body.relation,
      },
    });
  }
}