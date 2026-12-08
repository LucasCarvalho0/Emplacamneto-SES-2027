import { Prisma } from '@prisma/client';
import { normalizePlate, normalizeVin } from '@sese/shared';
import { PrismaService } from '../../common/prisma.service';

export class HistoryService {
  constructor(private readonly prisma: PrismaService) {}

  async search(q: Record<string, string | undefined>) {
    const and: Prisma.WorkOrderVehicleWhereInput[] = [];
    if (q.vin) and.push({ vehicle: { vin: { contains: normalizeVin(q.vin) } } });
    if (q.plate) and.push({ plate: { contains: normalizePlate(q.plate) } });
    if (q.workOrder) and.push({ workOrder: { code: { contains: q.workOrder.trim(), mode: 'insensitive' } } });
    if (q.category === 'RETIRA_CHAVE' || q.category === 'NAO_RETIRA_CHAVE' || q.category === 'TAG_SEM_PARAR_QR_CODE') and.push({ category: q.category });
    if (q.status) and.push({ status: q.status as any });
    if (q.operator) and.push({ OR: [{ service: { operator: { name: { contains: q.operator.trim(), mode: 'insensitive' } } } }, { assignments: { some: { status: 'ACTIVE', operatorAssignment: { operator: { name: { contains: q.operator.trim(), mode: 'insensitive' } } } } } }] });
    if (q.registration) and.push({ OR: [{ service: { operator: { registrationNumber: q.registration.trim() } } }, { assignments: { some: { status: 'ACTIVE', operatorAssignment: { operator: { registrationNumber: q.registration.trim() } } } } }] });
    if (q.from || q.to) {
      and.push({ workOrder: { serviceDate: { ...(q.from ? { gte: new Date(`${q.from}T00:00:00.000Z`) } : {}), ...(q.to ? { lte: new Date(`${q.to}T00:00:00.000Z`) } : {}) } } });
    }
    const page = Math.max(1, Number(q.page ?? 1));
    const pageSize = Math.min(100, Math.max(1, Number(q.pageSize ?? 50)));
    const where: Prisma.WorkOrderVehicleWhereInput = and.length ? { AND: and } : {};
    const [total, rows] = await Promise.all([
      this.prisma.workOrderVehicle.count({ where }),
      this.prisma.workOrderVehicle.findMany({
        where, orderBy: [{ workOrder: { serviceDate: 'desc' } }, { sequence: 'asc' }], skip: (page - 1) * pageSize, take: pageSize,
        include: {
          vehicle: true, workOrder: { select: { code: true, serviceDate: true } },
          service: { include: { operator: { select: { name: true, registrationNumber: true } } } },
          assignments: { where: { status: 'ACTIVE' }, include: { operatorAssignment: { include: { operator: { select: { name: true, registrationNumber: true } } } } } },
          occurrences: { orderBy: { reportedAt: 'asc' }, include: { operator: { select: { name: true } } } },
          locations: { orderBy: { changedAt: 'asc' }, include: { changedBy: { select: { name: true } } } },
        },
      }),
    ]);
    return {
      total, page, pageSize,
      items: rows.map((r) => {
        const op = r.service?.operator ?? r.assignments[0]?.operatorAssignment.operator ?? null;
        return {
          id: r.id, vin: r.vehicle.vin, plate: r.plate, model: r.vehicle.model, color: r.vehicle.color, client: r.client,
          workOrder: r.workOrder.code, serviceDate: r.workOrder.serviceDate, category: r.category, status: r.status,
          originalLocation: r.originalLocation, currentLocation: r.currentLocation,
          operator: op, executedBy: r.service?.operator ?? null,
          startedAt: r.service?.startedAt ?? null, completedAt: r.service?.completedAt ?? null, durationSeconds: r.service?.durationSeconds ?? null,
          occurrences: r.occurrences, locationChanges: r.locations,
        };
      }),
    };
  }
}
