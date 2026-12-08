import { Prisma } from '@prisma/client';
import { CATEGORY_LABEL } from '@sese/shared';
import { PrismaService } from '../../common/prisma.service';
import { render, type Table } from './exporters';

type Q = Record<string, string | undefined>;
const dateRange = (q: Q) => (q.from || q.to ? { serviceDate: { ...(q.from ? { gte: new Date(`${q.from}T00:00:00.000Z`) } : {}), ...(q.to ? { lte: new Date(`${q.to}T00:00:00.000Z`) } : {}) } } : {});
const fmtDur = (s: number | null) => (s == null ? '' : `${Math.floor(s / 3600)}h${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`);

export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Relatório por operador: um registro por lote de operador, OS e categoria. */
  async operators(q: Q) {
    const where: Prisma.OperatorAssignmentWhereInput = {
      ...(q.operatorId ? { operatorId: q.operatorId } : {}),
      ...(q.registration ? { operator: { registrationNumber: q.registration } } : {}),
      ...(q.category === 'RETIRA_CHAVE' || q.category === 'NAO_RETIRA_CHAVE' || q.category === 'TAG_SEM_PARAR_QR_CODE' ? { category: q.category } : {}),
      workOrder: { ...(q.workOrderId ? { id: q.workOrderId } : {}), ...dateRange(q) },
    };
    const list = await this.prisma.operatorAssignment.findMany({
      where, orderBy: [{ workOrder: { serviceDate: 'desc' } }, { operator: { name: 'asc' } }],
      include: {
        operator: { select: { name: true, registrationNumber: true } }, workOrder: { select: { code: true, serviceDate: true } }, closure: true,
        vehicleAssignments: { where: { status: 'ACTIVE' }, include: { workOrderVehicle: { include: { service: true } } } },
      },
    });
    return list.map((a) => {
      const lines = a.vehicleAssignments.map((v) => v.workOrderVehicle);
      const completed = lines.filter((l) => l.status === 'COMPLETED');
      const execSeconds = completed.reduce((s, l) => s + (l.service?.durationSeconds ?? 0), 0);
      return {
        operator: a.operator?.name ?? 'Acesso excluído', registration: a.operator?.registrationNumber ?? '', serviceDate: a.workOrder.serviceDate.toISOString().slice(0, 10), workOrder: a.workOrder.code, batchNumber: a.batchNumber,
        category: CATEGORY_LABEL[a.category], closeReason: a.closure?.closeReason ?? null, assigned: a.closure?.totalAssigned ?? lines.length, completed: a.closure?.totalCompleted ?? completed.length,
        pending: a.closure ? a.closure.totalAssigned - a.closure.totalCompleted : lines.filter((l) => !['COMPLETED', 'CANCELLED'].includes(l.status)).length, outOfSlot: lines.filter((l) => l.status === 'OUT_OF_SLOT').length,
        executionSeconds: execSeconds, perHour: execSeconds > 0 ? Number(((completed.length / execSeconds) * 3600).toFixed(1)) : null,
        closed: !!a.closure,
      };
    });
  }

  async general(q: Q) {
    const lineWhere: Prisma.WorkOrderVehicleWhereInput = {
      status: { not: 'CANCELLED' },
      workOrder: { ...(q.workOrderId ? { id: q.workOrderId } : {}), ...dateRange(q) },
      ...(q.category === 'RETIRA_CHAVE' || q.category === 'NAO_RETIRA_CHAVE' || q.category === 'TAG_SEM_PARAR_QR_CODE' ? { category: q.category } : {}),
    };
    const [byStatus, byCategory, byDay] = await Promise.all([
      this.prisma.workOrderVehicle.groupBy({ by: ['status'], where: lineWhere, _count: true }),
      this.prisma.workOrderVehicle.groupBy({ by: ['category', 'status'], where: lineWhere, _count: true }),
      this.prisma.workOrderVehicle.findMany({ where: lineWhere, select: { status: true, workOrder: { select: { serviceDate: true } } } }),
    ]);
    const st = (s: string) => byStatus.find((x) => x.status === s)?._count ?? 0;
    const total = byStatus.reduce((a, b) => a + b._count, 0);
    const days = new Map<string, { total: number; completed: number }>();
    byDay.forEach((l) => {
      const d = l.workOrder.serviceDate.toISOString().slice(0, 10);
      const x = days.get(d) ?? { total: 0, completed: 0 };
      x.total++; if (l.status === 'COMPLETED') x.completed++;
      days.set(d, x);
    });
    const operators = await this.operators(q);
    const byOp = new Map<string, { operator: string; registration: string | null; assigned: number; completed: number }>();
    operators.forEach((o) => { const x = byOp.get(o.operator) ?? { operator: o.operator, registration: o.registration, assigned: 0, completed: 0 }; x.assigned += o.assigned; x.completed += o.completed; byOp.set(o.operator, x); });
    return {
      total, completed: st('COMPLETED'), pending: st('PENDING') + st('ASSIGNED') + st('IN_PROGRESS'), outOfSlot: st('OUT_OF_SLOT'),
      byCategory: ['RETIRA_CHAVE', 'NAO_RETIRA_CHAVE', 'TAG_SEM_PARAR_QR_CODE'].map((c) => ({ category: CATEGORY_LABEL[c as keyof typeof CATEGORY_LABEL], total: byCategory.filter((x) => x.category === c).reduce((a, b) => a + b._count, 0), completed: byCategory.find((x) => x.category === c && x.status === 'COMPLETED')?._count ?? 0 })).filter((category) => category.total > 0),
      byOperator: [...byOp.values()],
      byPeriod: [...days.entries()].sort().map(([date, v]) => ({ date, ...v })),
    };
  }

  async operatorsTable(q: Q): Promise<Table> {
    const rows = await this.operators(q);
    return {
      title: 'Relatório por operador',
      columns: ['Nome', 'Matrícula', 'Data', 'OS', 'Categoria', 'Atribuídos', 'Concluídos', 'Pendentes', 'Fora de vaga', 'Tempo de execução', 'Veíc./hora'],
      rows: rows.map((r) => [r.operator, r.registration, r.serviceDate, r.workOrder, r.category, r.assigned, r.completed, r.pending, r.outOfSlot, fmtDur(r.executionSeconds), r.perHour]),
    };
  }

  async generalTable(q: Q): Promise<Table> {
    const g = await this.general(q);
    return {
      title: 'Relatório geral',
      columns: ['Seção', 'Item', 'Total', 'Concluídos'],
      rows: [
        ['Resumo', 'Total de veículos', g.total, g.completed], ['Resumo', 'Pendentes', g.pending, ''], ['Resumo', 'Fora de vaga', g.outOfSlot, ''],
        ...g.byCategory.map((c) => ['Categoria', c.category, c.total, c.completed] as (string | number)[]),
        ...g.byOperator.map((o) => ['Operador', `${o.operator} (${o.registration ?? ''})`, o.assigned, o.completed] as (string | number)[]),
        ...g.byPeriod.map((p) => ['Período', p.date, p.total, p.completed] as (string | number)[]),
      ],
    };
  }
}
