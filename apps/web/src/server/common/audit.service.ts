import { Prisma } from '@prisma/client';
import { PrismaService, Tx } from './prisma.service';

export interface AuditEntry {
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  previousData?: unknown;
  newData?: unknown;
}

export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntry, tx?: Tx) {
    const db = tx ?? this.prisma;
    await db.auditLog.create({
      data: {
        userId: entry.userId ?? null,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        previousData: (entry.previousData ?? undefined) as Prisma.InputJsonValue | undefined,
        newData: (entry.newData ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  }
}
