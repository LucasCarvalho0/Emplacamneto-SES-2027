import { LocationRuleLike, makeRouteComparator } from '@sese/shared';
import { PrismaService } from './prisma.service';

export class LocationRulesService {
  constructor(private readonly prisma: PrismaService) {}

  async rules(): Promise<LocationRuleLike[]> {
    const rows = await this.prisma.locationRule.findMany({ orderBy: { priority: 'asc' } });
    return rows.map((r) => ({ pattern: r.pattern, zone: r.zone, priority: r.priority }));
  }

  async comparator() {
    return makeRouteComparator(await this.rules());
  }
}
