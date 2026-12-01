import { BadRequestException, ConflictException, NotFoundException } from '../../common/http-errors';
import { CATEGORIES, distributeBalanced, type Category } from '@sese/shared';
import { PrismaService, Tx } from '../../common/prisma.service';
import { AuditService } from '../../common/audit.service';
import { LocationRulesService } from '../../common/location-rules.service';

type Selection = { operatorId: string; category: Category };
interface PlanItem { operatorId: string; operatorName: string; registrationNumber: string | null; category: Category; vehicleIds: string[]; firstLocation: string | null; lastLocation: string | null }

export class AssignmentsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly locations: LocationRulesService) {}

  /** Calcula o plano (sem gravar). Usado pela pré-visualização E recalculado na confirmação. */
  private async buildPlan(db: Tx | PrismaService, workOrderId: string, selections: Selection[]) {
    const wo = await db.workOrder.findUnique({ where: { id: workOrderId } });
    if (!wo) throw new NotFoundException('OS não encontrada');
    if (wo.status !== 'OPEN') throw new ConflictException('A OS não está aberta');

    const uniq = new Map(selections.map((s) => [`${s.operatorId}|${s.category}`, s]));
    const sel = [...uniq.values()];
    const operators = await db.user.findMany({ where: { id: { in: [...new Set(sel.map((s) => s.operatorId))] }, role: 'OPERATOR', active: true } });
    const byId = new Map(operators.map((o) => [o.id, o]));
    for (const s of sel) if (!byId.has(s.operatorId)) throw new BadRequestException('Operador inexistente, inativo ou sem perfil de operador');

    const cmp = await this.locations.comparator();
    const pending = (await db.workOrderVehicle.findMany({
      where: { workOrderId, status: 'PENDING' },
      select: { id: true, category: true, currentLocation: true, sequence: true },
    })).sort((a, b) => cmp(a.currentLocation, b.currentLocation) || a.sequence - b.sequence);

    const plan: PlanItem[] = [];
    const warnings: string[] = [];
    for (const category of CATEGORIES) {
      const lines = pending.filter((l) => l.category === category);
      if (lines.length === 0) continue;
      const ops = sel.filter((s) => s.category === category).map((s) => s.operatorId);
      if (ops.length === 0) { warnings.push(`${lines.length} veículo(s) de ${category} permanecem pendentes: nenhum operador selecionado para a categoria.`); continue; }
      for (const part of distributeBalanced(lines, ops)) {
        const o = byId.get(part.operatorId)!;
        plan.push({
          operatorId: o.id, operatorName: o.name, registrationNumber: o.registrationNumber, category,
          vehicleIds: part.items.map((i) => i.id),
          firstLocation: part.items[0]?.currentLocation ?? null, lastLocation: part.items.at(-1)?.currentLocation ?? null,
        });
      }
    }
    const orphanSel = sel.filter((s) => !pending.some((l) => l.category === s.category));
    orphanSel.forEach((s) => warnings.push(`Operador ${byId.get(s.operatorId)!.name} selecionado para ${s.category}, mas não há veículos pendentes nessa categoria.`));
    return { plan, warnings, pendingTotal: pending.length };
  }

  async preview(workOrderId: string, selections: Selection[]) {
    const { plan, warnings, pendingTotal } = await this.buildPlan(this.prisma, workOrderId, selections);
    return { pendingTotal, warnings, plan: plan.map(({ vehicleIds, ...p }) => ({ ...p, count: vehicleIds.length })) };
  }

  async confirm(workOrderId: string, selections: Selection[], actorId: string) {
    const result = await this.prisma.critical(async (tx) => {
      // trava a OS para serializar distribuições concorrentes
      await tx.$queryRaw`SELECT id FROM "WorkOrder" WHERE id = ${workOrderId} FOR UPDATE`;
      const { plan, warnings } = await this.buildPlan(tx, workOrderId, selections);
      if (plan.length === 0) throw new ConflictException('Nada a distribuir (sem veículos pendentes ou sem operador para a categoria).');

      let assigned = 0;
      for (const p of plan) {
        if (p.vehicleIds.length === 0) continue;
        const oa = await tx.operatorAssignment.upsert({
          where: { workOrderId_operatorId_category: { workOrderId, operatorId: p.operatorId, category: p.category } },
          create: { workOrderId, operatorId: p.operatorId, category: p.category, assignedById: actorId },
          update: { status: 'ACTIVE', platePreparationClosedAt: null },
        });
        const moved = await tx.workOrderVehicle.updateMany({ where: { id: { in: p.vehicleIds }, status: 'PENDING' }, data: { status: 'ASSIGNED', version: { increment: 1 } } });
        if (moved.count !== p.vehicleIds.length) throw new ConflictException('Os veículos mudaram durante a distribuição. Recarregue e tente novamente.');
        await tx.vehicleAssignment.createMany({ data: p.vehicleIds.map((id) => ({ workOrderVehicleId: id, operatorAssignmentId: oa.id })) });
        assigned += moved.count;
      }
      await this.audit.log({ userId: actorId, action: 'DISTRIBUTE', entity: 'WorkOrder', entityId: workOrderId,
        newData: { assigned, plan: plan.map((p) => ({ operatorId: p.operatorId, category: p.category, count: p.vehicleIds.length })) } }, tx);
      return { assigned, warnings, plan: plan.map(({ vehicleIds, ...p }) => ({ ...p, count: vehicleIds.length })) };
    });
    return result;
  }

  /** Reatribuição individual (somente ASSIGNED, antes do início), com motivo e auditoria. */
  async reassign(workOrderVehicleId: string, toOperatorId: string, reason: string, actorId: string) {
    return this.prisma.critical(async (tx) => {
      const line = await tx.workOrderVehicle.findUnique({ where: { id: workOrderVehicleId }, include: { workOrder: true, assignments: { where: { status: 'ACTIVE' } } } });
      if (!line) throw new NotFoundException('Veículo da OS não encontrado');
      if (line.workOrder.status !== 'OPEN') throw new ConflictException('OS encerrada');
      if (line.status !== 'ASSIGNED') throw new ConflictException(`Reatribuição só é permitida antes do início (status atual: ${line.status})`);
      const target = await tx.user.findFirst({ where: { id: toOperatorId, role: 'OPERATOR', active: true } });
      if (!target) throw new BadRequestException('Operador de destino inválido');

      // bloqueia corrida com a primeira leitura: só prossegue se ainda estiver ASSIGNED na mesma versão
      const guard = await tx.workOrderVehicle.updateMany({ where: { id: line.id, status: 'ASSIGNED', version: line.version }, data: { version: { increment: 1 } } });
      if (guard.count !== 1) throw new ConflictException('O veículo foi alterado/iniciado neste instante. Atualize a tela.');

      const old = line.assignments[0];
      if (old) {
        await tx.vehicleAssignment.update({ where: { id: old.id }, data: { status: 'REPLACED', replacedAt: new Date(), reason } });
        await tx.operatorAssignment.update({ where: { id: old.operatorAssignmentId }, data: { platePreparationClosedAt: null } });
      }
      await tx.workOrderVehicle.update({ where: { id: line.id }, data: { platePreparationStatus: 'PENDING', platePreparedAt: null, platePreparedById: null } });
      const oa = await tx.operatorAssignment.upsert({
        where: { workOrderId_operatorId_category: { workOrderId: line.workOrderId, operatorId: toOperatorId, category: line.category } },
        create: { workOrderId: line.workOrderId, operatorId: toOperatorId, category: line.category, assignedById: actorId },
        update: { status: 'ACTIVE', platePreparationClosedAt: null },
      });
      await tx.vehicleAssignment.create({ data: { workOrderVehicleId: line.id, operatorAssignmentId: oa.id, reason } });
      await this.audit.log({ userId: actorId, action: 'REASSIGN', entity: 'WorkOrderVehicle', entityId: line.id, previousData: { operatorAssignmentId: old?.operatorAssignmentId }, newData: { toOperatorId, reason } }, tx);
      return { ok: true };
    });
  }
}
