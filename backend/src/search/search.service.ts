import { Injectable } from '@nestjs/common';
import { ConsultationType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

function fold(s: string) {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
}

@Injectable()
export class SearchService {
  constructor(private prisma: PrismaService) {}

  async suggest(q: string, userId?: string, type?: string) {
    const term = (q ?? '').trim();
    if (term.length < 2) {
      return { specialties: [], cities: [], items: [], recent: userId ? await this.recent(userId) : [] };
    }
    if (term.length > 80 || /[<>]/.test(term)) {
      return { specialties: [], cities: [], items: [], recent: [] };
    }

    const foldTerm = fold(term);
    const validType = type === 'VIDEO' || type === 'IN_PERSON' ? type : undefined;
    const rows = await this.prisma.practitioner.findMany({
      where: validType === ConsultationType.VIDEO ? { acceptsVideo: true } : validType === ConsultationType.IN_PERSON ? { acceptsInPerson: true } : undefined,
      include: { user: { select: { fullName: true } } },
    });

    const specialtySet = new Map<string, string>();
    const citySet = new Map<string, string>();
    for (const r of rows) {
      if (fold(r.specialty).includes(foldTerm) || fold(r.keywords ?? '').includes(foldTerm)) {
        specialtySet.set(fold(r.specialty), r.specialty);
      }
      if (fold(r.city).includes(foldTerm)) {
        citySet.set(fold(r.city), r.city);
      }
    }

    const specialties = [...specialtySet.values()].sort((a, b) => a.localeCompare(b, 'fr'));
    const cities = [...citySet.values()].sort((a, b) => a.localeCompare(b, 'fr'));

    const items = rows
      .filter((r) => {
        const hay = fold(
          `${r.user.fullName} ${r.specialty} ${r.keywords ?? ''} ${r.bio ?? ''} ${r.city}`,
        );
        return hay.includes(foldTerm);
      })
      .slice(0, 8)
      .map((r) => ({
        practitionerId: r.id,
        fullName: r.user.fullName,
        specialty: r.specialty,
        city: r.city,
        acceptsVideo: r.acceptsVideo,
        photoUrl: r.photoUrl,
      }));

    if (userId && term.length >= 2) {
      await this.prisma.searchHistory.create({
        data: { userId, query: term.slice(0, 80) },
      });
    }

    return {
      specialties,
      cities,
      items: [],
      recent: userId ? await this.recent(userId) : [],
    };
  }

  async recent(userId: string) {
    const rows = await this.prisma.searchHistory.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 8,
    });
    const seen = new Set<string>();
    return rows
      .map((r) => r.query)
      .filter((q) => {
        if (seen.has(q)) return false;
        seen.add(q);
        return true;
      });
  }

  async clearRecent(userId: string) {
    await this.prisma.searchHistory.deleteMany({ where: { userId } });
    return { cleared: true };
  }
}
