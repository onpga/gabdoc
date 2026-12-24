import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { practitionerSearch } from '../search/practitioner-search';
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

  async list(query: ListPractitionersQueryDto) {
    const { where, match } = practitionerSearch(query);
    const rows = await this.prisma.practitioner.findMany({
      where,
      select: {
        id: true,
        specialty: true,
        city: true,
        address: true,
        bio: true,
        keywords: true,
        consultationMinutes: true,
        requiresApproval: true,
        acceptsInPerson: true,
        acceptsVideo: true,
        photoUrl: true,
        user: { select: { fullName: true } },
      },
      orderBy: { user: { fullName: 'asc' } },
    });
    return rows.filter((row) => match(row, row.user.fullName));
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