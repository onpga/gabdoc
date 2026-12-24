import { Injectable } from '@nestjs/common';
import { ConsultationType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListPractitionersQueryDto } from './dto/list-practitioners.query';

@Injectable()
export class PractitionersService {
  constructor(private prisma: PrismaService) {}

  async filters() {
    const rows = await this.prisma.practitioner.findMany({
      select: { city: true, specialty: true },
    });
    const cities = [...new Set(rows.map((r) => r.city))].sort((a, b) =>
      a.localeCompare(b, 'fr'),
    );
    const specialties = [...new Set(rows.map((r) => r.specialty))].sort(
      (a, b) => a.localeCompare(b, 'fr'),
    );
    return { cities, specialties };
  }

  list(query: ListPractitionersQueryDto) {
    const where: Prisma.PractitionerWhereInput = {};
    if (query.city?.trim()) {
      where.city = { contains: query.city.trim(), mode: 'insensitive' };
    }
    if (query.specialty)
      where.specialty = { contains: query.specialty, mode: 'insensitive' };
    if (query.q) {
      where.OR = [
        { specialty: { contains: query.q, mode: 'insensitive' } },
        { user: { fullName: { contains: query.q, mode: 'insensitive' } } },
      ];
    }
    if (query.type === ConsultationType.VIDEO) where.acceptsVideo = true;
    if (query.type === ConsultationType.IN_PERSON) where.acceptsInPerson = true;

    return this.prisma.practitioner.findMany({
      where,
      include: {
        user: { select: { fullName: true, email: true } },
      },
      orderBy: { user: { fullName: 'asc' } },
    });
  }

  findOne(id: string) {
    return this.prisma.practitioner.findUnique({
      where: { id },
      include: {
        user: { select: { fullName: true, email: true, phone: true } },
      },
    });
  }
}