import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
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

  async suggest(q: string, userId?: string) {
    const term = (q ?? '').trim();
    if (term.length < 2) {
      return { items: [], recent: userId ? await this.recent(userId) : [] };
    }
    if (term.length > 80 || /[<>]/.test(term)) {
      return { items: [], recent: [] };
    }

    const foldTerm = fold(term);
    const rows = await this.prisma.practitioner.findMany({
      take: 20,
      include: { user: { select: { fullName: true } } },
    });

    const items = rows
      .filter((r) => {
        const hay = fold(
          `${r.user.fullName} ${r.specialty} ${r.keywords ?? ''} ${r.bio ?? ''} ${r.city}`,
        );
        return hay.includes(foldTerm);
      })
      .slice(0, 12)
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
      items,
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