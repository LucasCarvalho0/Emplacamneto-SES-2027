import { Prisma } from '@prisma/client';
import { CATEGORY_LABEL } from '@sese/shared';
import { PrismaService } from '../../common/prisma.service';

export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /** Tudo calculado a partir do banco (nenhum número fixo). Escopo dos status: OS abertas. */
  async indicators() {
    const open: Prisma.WorkOrderVehicleWhereInput = { workOrder: { status: 'OPEN' } };
    const [byStatus, activeOperators, openWO, closedWO, daily, todayByOp] = await Promise.all([
      this.prisma.workOrderVehicle.groupBy({ by: ['status'], where: open, _count: true }),
      this.prisma.user.count({ where: { role: 'OPERATOR', active: true } }),
      this.prisma.workOrder.count({ where: { status: 'OPEN' } }),
      this.prisma.workOrder.count({ where: { status: 'CLOSED' } }),
      this.prisma.$queryRaw<Array<{ day: Date; total: bigint }>>`
        SELECT date_trunc('day', "completedAt") AS day, COUNT(*)::bigint AS total FROM "VehicleService"
        WHERE "status" = 'COMPLETED' AND "completedAt" >= now() - interval '14 days' GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw<Array<{ name: string; total: bigint }>>`
        SELECT u."name" AS name, COUNT(*)::bigint AS total FROM "VehicleService" s JOIN "User" u ON u."id" = s."operatorId"
        WHERE s."status" = 'COMPLETED' AND s."completedAt" >= date_trunc('day', now()) GROUP BY u."name" ORDER BY total DESC`,
    ]);
    const n = (s: string) => byStatus.find((x) => x.status === s)?._count ?? 0;
    return {
      totalImported: byStatus.reduce((a, b) => a + b._count, 0),
      pending: n('PENDING'), distributed: n('ASSIGNED'), inProgress: n('IN_PROGRESS'), completed: n('COMPLETED'), outOfSlot: n('OUT_OF_SLOT'),
      activeOperators, openWorkOrders: openWO, closedWorkOrders: closedWO,
      dailyCompleted: daily.map((d) => ({ day: d.day.toISOString().slice(0, 10), total: Number(d.total) })),
      todayByOperator: todayByOp.map((r) => ({ name: r.name, total: Number(r.total) })),
    };
  }

  /** Acompanhamento operacional (atualizado por polling no front). */
  async tracking() {
    const assignments = await this.prisma.operatorAssignment.findMany({
      where: { workOrder: { status: 'OPEN' } },
      include: {
        operator: { select: { name: true, registrationNumber: true } }, workOrder: { select: { code: true, serviceDate: true } }, closure: true,
        vehicleAssignments: { where: { status: 'ACTIVE' }, include: { workOrderVehicle: { include: { service: true, vehicle: { select: { vin: true } } } } } },
      },
    });
    return assignments.map((a) => {
      const lines = a.vehicleAssignments.map((v) => v.workOrderVehicle);
      const completed = a.closure?.totalCompleted ?? lines.filter((l) => l.status === 'COMPLETED').length;
      const assigned = a.closure?.totalAssigned ?? lines.length;
      const linesToPrepare = lines.filter((l) => l.status !== 'COMPLETED' && l.status !== 'CANCELLED');
      const platesFound = linesToPrepare.filter((l) => l.platePreparationStatus === 'FOUND').length;
      const platesNotFound = linesToPrepare.filter((l) => l.platePreparationStatus === 'NOT_FOUND');
      const times = lines.flatMap((l) => [l.service?.startedAt, l.service?.secondReadAt, l.service?.completedAt]).filter(Boolean) as Date[];
      const serviceStarts = lines.map((line) => line.service?.startedAt).filter((time): time is Date => time !== null && time !== undefined);
      const startedAt = serviceStarts.sort((left, right) => left.getTime() - right.getTime())[0] ?? null;
      const lastActivity = times.length ? new Date(Math.max(...times.map((time) => time.getTime()))) : null;
      const hourlyProduction: { from: Date; to: Date; completed: number }[] = [];
      if (startedAt) {
        // Expediente hora a hora em São Paulo: 07:00–15:40, com o último bloco reduzido.
        const [year, month, day] = a.workOrder.serviceDate.toISOString().slice(0, 10).split('-').map(Number);
        const saoPauloUtcOffset = 3;
        for (let hour = 7; hour <= 15; hour += 1) {
          const from = new Date(Date.UTC(year, month - 1, day, hour + saoPauloUtcOffset, 0));
          const to = new Date(Date.UTC(year, month - 1, day, hour + saoPauloUtcOffset + (hour === 15 ? 0 : 1), hour === 15 ? 40 : 0));
          const completed = lines.filter((line) => {
            const completedAt = line.service?.completedAt?.getTime();
            return completedAt != null && completedAt >= from.getTime() && completedAt < to.getTime();
          }).length;
          hourlyProduction.push({ from, to, completed });
        }
      }
      return {
        assignmentId: a.id, operatorId: a.operatorId, batchNumber: a.batchNumber, operator: a.operator?.name ?? 'Acesso excluído', registration: a.operator?.registrationNumber ?? '', workOrder: a.workOrder.code, category: CATEGORY_LABEL[a.category], closeReason: a.closure?.closeReason ?? null,
        assigned, completed, pending: assigned - completed, outOfSlot: lines.filter((l) => l.status === 'OUT_OF_SLOT').length,
        platesAssigned: linesToPrepare.length, platesFound, platesNotFound: platesNotFound.length, platePreparationClosedAt: a.platePreparationClosedAt,
        notFoundPlates: platesNotFound.map((l) => ({ plate: l.plate, vin: l.vehicle.vin, location: l.currentLocation })),
        percent: assigned ? Math.round((completed / assigned) * 100) : 0,
        startedAt,
        lastActivity,
        hourlyProduction,
        closed: a.status === 'CLOSED',
      };
    });
  }
}
