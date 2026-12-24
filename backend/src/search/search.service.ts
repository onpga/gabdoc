import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { cleanText, fold, practitionerSearch } from './practitioner-search';

@Injectable()
export class SearchService {
  constructor(private prisma: PrismaService) {}

  async suggest(
    q: string,
    userId?: string,
    type?: string,
    filters: { city?: string; specialty?: string } = {},
  ) {
    const term = cleanText(q);
    if (fold(term).length < 2) {
      return { specialties: [], cities: [], items: [], recent: userId ? await this.recent(userId) : [] };
    }
    if (term.length > 80 || /[<>]/.test(term)) {
      return { specialties: [], cities: [], items: [], recent: [] };
    }

    const { where, match } = practitionerSearch({ ...filters, type, q: term });
    const rows = await this.prisma.practitioner.findMany({
      where,
      select: { specialty: true, keywords: true, bio: true, city: true, address: true },
    });

    const specialtySet = new Map<string, string>();
    const citySet = new Map<string, string>();
    for (const r of rows) {
      const result = match(r);
      if (result?.specialty) {
        specialtySet.set(fold(r.specialty), cleanText(r.specialty));
      }
      if (result?.city) {
        citySet.set(fold(r.city), cleanText(r.city));
      }
    }

    const specialties = [...specialtySet.values()].sort((a, b) => a.localeCompare(b, 'fr'));
    const cities = [...citySet.values()].sort((a, b) => a.localeCompare(b, 'fr'));

    if (userId) {
      await this.prisma.searchHistory.create({
        data: { userId, query: term },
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
