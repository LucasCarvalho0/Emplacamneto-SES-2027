import { BadRequestException, ConflictException, NotFoundException } from '../../common/http-errors';
import { CATEGORIES, comparePlatesAlphabetically, type Category } from '@sese/shared';
import { PrismaService, Tx } from '../../common/prisma.service';
import { AuditService } from '../../common/audit.service';

type Selection = { operatorId: string; category: Category; quantity: number; locations?: string[] };
interface PlanItem { operatorId: string; operatorName: string; registrationNumber: string | null; category: Category; vehicleIds: string[]; firstLocation: string | null; lastLocation: string | null }

export class AssignmentsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  private async buildPlan(db: Tx | PrismaService, workOrderId: string, selections: Selection[]) {
    const wo = await db.workOrder.findUnique({ where: { id: workOrderId } });
    if (!wo) throw new NotFoundException('OS não encontrada');
    if (wo.status !== 'OPEN') throw new ConflictException('A OS não está aberta');

    const uniq = new Map(selections.map((s) => [`${s.operatorId}|${s.category}`, s]));
    const sel = [...uniq.values()];
    const operators = await db.user.findMany({ where: { id: { in: [...new Set(sel.map((s) => s.operatorId))] }, role: 'OPERATOR', active: true } });
    const byId = new Map(operators.map((o) => [o.id, o]));
    for (const s of sel) if (!byId.has(s.operatorId)) throw new BadRequestException('Operador inexistente, inativo ou sem perfil de operador');

    const pending = (await db.workOrderVehicle.findMany({
      where: { workOrderId, status: 'PENDING' },
      select: { id: true, category: true, currentLocation: true, sequence: true, plate: true },
    }));
    const plan: PlanItem[] = [];
    const warnings: string[] = [];
    for (const category of CATEGORIES) {
      let available = pending.filter((l) => l.category === category).sort(comparePlatesAlphabetically);
      const categorySelections = sel.filter((s) => s.category === category);
      if (!available.length || !categorySelections.length) {
        if (available.length && !categorySelections.length) warnings.push(`${available.length} veículo(s) de ${category} permanecem pendentes: nenhum operador selecionado para a categoria.`);
        continue;
      }
      for (const selection of categorySelections) {
        const allowedLocations = selection.locations?.length ? new Set(selection.locations.map((v) => v.trim().toUpperCase())) : null;
        const eligible = available.filter((line) => !allowedLocations || allowedLocations.has(line.currentLocation.trim().toUpperCase()));
        if (selection.quantity < 30 && (available.length >= 30 || selection.quantity < eligible.length)) throw new BadRequestException('Cada lote deve ter entre 30 e 35 veículos; lote menor só é permitido para concluir o saldo final da categoria.');
        const picked = eligible.slice(0, selection.quantity);
        if (picked.length < 30 && available.length > picked.length) throw new BadRequestException('Para distribuir um saldo final menor que 30, selecione todas as vagas pendentes desta categoria.');
        const pickedIds = new Set(picked.map((line) => line.id));
        available = available.filter((line) => !pickedIds.has(line.id));
        if (picked.length < selection.quantity && picked.length >= 30) warnings.push(`${byId.get(selection.operatorId)!.name}: lote limitado a ${picked.length}, quantidade disponível nos filtros selecionados.`);
        if (!picked.length) continue;
        const operator = byId.get(selection.operatorId)!;
        const activeBatch = await db.operatorAssignment.findFirst({ where: { workOrderId, operatorId: selection.operatorId, category, status: 'ACTIVE' }, select: { batchNumber: true } });
        if (activeBatch) throw new ConflictException(`${operator.name} ainda precisa encerrar o lote ${activeBatch.batchNumber} de ${category} antes de receber outro.`);
        plan.push({
          operatorId: operator.id, operatorName: operator.name, registrationNumber: operator.registrationNumber, category,
          vehicleIds: picked.map((line) => line.id), firstLocation: picked[0]?.currentLocation ?? null, lastLocation: picked.at(-1)?.currentLocation ?? null,
        });
      }
      if (available.length) warnings.push(`${available.length} veículo(s) de ${category} permanecem pendentes nesta OS.`);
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
    return this.prisma.critical(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "WorkOrder" WHERE id = ${workOrderId} FOR UPDATE`;
      const { plan, warnings } = await this.buildPlan(tx, workOrderId, selections);
      if (!plan.length) throw new ConflictException('Nada a distribuir (sem veículos pendentes ou sem operador para a categoria).');
      let assigned = 0;
      for (const p of plan) {
        const last = await tx.operatorAssignment.findFirst({ where: { workOrderId, operatorId: p.operatorId, category: p.category }, orderBy: { batchNumber: 'desc' }, select: { batchNumber: true } });
        const assignment = await tx.operatorAssignment.create({ data: { workOrderId, operatorId: p.operatorId, category: p.category, batchNumber: (last?.batchNumber ?? 0) + 1, assignedById: actorId } });
        const moved = await tx.workOrderVehicle.updateMany({ where: { id: { in: p.vehicleIds }, status: 'PENDING' }, data: { status: 'ASSIGNED', version: { increment: 1 } } });
        if (moved.count !== p.vehicleIds.length) throw new ConflictException('Os veículos mudaram durante a distribuição. Recarregue e tente novamente.');
        await tx.vehicleAssignment.createMany({ data: p.vehicleIds.map((id) => ({ workOrderVehicleId: id, operatorAssignmentId: assignment.id })) });
        assigned += moved.count;
      }
      await this.audit.log({ userId: actorId, action: 'DISTRIBUTE', entity: 'WorkOrder', entityId: workOrderId, newData: { assigned, plan: plan.map((p) => ({ operatorId: p.operatorId, category: p.category, count: p.vehicleIds.length })) } }, tx);
      return { assigned, warnings, plan: plan.map(({ vehicleIds, ...p }) => ({ ...p, count: vehicleIds.length })) };
    });
  }

  async reassign(workOrderVehicleId: string, toOperatorId: string, reason: string, actorId: string) {
    return this.prisma.critical(async (tx) => {
      const line = await tx.workOrderVehicle.findUnique({ where: { id: workOrderVehicleId }, include: { workOrder: true, assignments: { where: { status: 'ACTIVE' } } } });
      if (!line) throw new NotFoundException('Veículo da OS não encontrado');
      await tx.$queryRaw`SELECT id FROM "WorkOrder" WHERE id = ${line.workOrderId} FOR UPDATE`;
      if (line.workOrder.status !== 'OPEN') throw new ConflictException('OS encerrada');
      if (line.status !== 'ASSIGNED') throw new ConflictException(`Reatribuição só é permitida antes do início (status atual: ${line.status})`);
      const target = await tx.user.findFirst({ where: { id: toOperatorId, role: 'OPERATOR', active: true } });
      if (!target) throw new BadRequestException('Operador de destino inválido');
      const guard = await tx.workOrderVehicle.updateMany({ where: { id: line.id, status: 'ASSIGNED', version: line.version }, data: { version: { increment: 1 } } });
      if (guard.count !== 1) throw new ConflictException('O veículo foi alterado/iniciado neste instante. Atualize a tela.');
      const old = line.assignments[0];
      if (old) {
        await tx.vehicleAssignment.update({ where: { id: old.id }, data: { status: 'REPLACED', replacedAt: new Date(), reason } });
        await tx.operatorAssignment.update({ where: { id: old.operatorAssignmentId }, data: { platePreparationClosedAt: null } });
      }
      await tx.workOrderVehicle.update({ where: { id: line.id }, data: { platePreparationStatus: 'PENDING', platePreparedAt: null, platePreparedById: null } });
      let assignment = await tx.operatorAssignment.findFirst({ where: { workOrderId: line.workOrderId, operatorId: toOperatorId, category: line.category, status: 'ACTIVE' }, orderBy: { batchNumber: 'desc' } });
      if (!assignment) {
        const last = await tx.operatorAssignment.findFirst({ where: { workOrderId: line.workOrderId, operatorId: toOperatorId, category: line.category }, orderBy: { batchNumber: 'desc' }, select: { batchNumber: true } });
        assignment = await tx.operatorAssignment.create({ data: { workOrderId: line.workOrderId, operatorId: toOperatorId, category: line.category, batchNumber: (last?.batchNumber ?? 0) + 1, assignedById: actorId } });
      }
      await tx.vehicleAssignment.create({ data: { workOrderVehicleId: line.id, operatorAssignmentId: assignment.id, reason } });
      await this.audit.log({ userId: actorId, action: 'REASSIGN', entity: 'WorkOrderVehicle', entityId: line.id, previousData: { operatorAssignmentId: old?.operatorAssignmentId }, newData: { toOperatorId, reason } }, tx);
      return { ok: true };
    });
  }
}
