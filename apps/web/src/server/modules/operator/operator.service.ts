import { BadRequestException, ConflictException, NotFoundException } from '../../common/http-errors';
import { Prisma } from '@prisma/client';
import { compareOperatorVehicleOrder, type Category } from '@sese/shared';
import { PrismaService } from '../../common/prisma.service';
import { AuditService } from '../../common/audit.service';
import type { AuthUser } from '../../common/auth.types';

export class OperatorService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  private myLines(userId: string, needle?: string) {
    const normalizedNeedle = needle?.trim().toUpperCase().replace(/\s+/g, '');
    return this.prisma.workOrderVehicle.findMany({
      where: {
        status: { not: 'CANCELLED' }, workOrder: { status: 'OPEN' },
        assignments: { some: { status: 'ACTIVE', operatorAssignment: { operatorId: userId, status: 'ACTIVE' } } },
        ...(normalizedNeedle ? { OR: [
          { vehicle: { is: { vin: { contains: normalizedNeedle, mode: 'insensitive' } } } },
          { plate: { contains: normalizedNeedle, mode: 'insensitive' } },
          { currentLocation: { contains: normalizedNeedle, mode: 'insensitive' } },
        ] } : {}),
      },
      select: {
        id: true, vehicleId: true, workOrderId: true, plate: true, client: true, currentLocation: true, category: true, status: true,
        platePreparationStatus: true, platePreparedAt: true, sequence: true,
        vehicle: { select: { vin: true, model: true, color: true } },
        workOrder: { select: { code: true } },
        assignments: { where: { status: 'ACTIVE' }, select: { operatorAssignment: { select: { id: true } } } },
        occurrences: { where: { operatorId: userId, status: 'RESOLVED' }, orderBy: { resolvedAt: 'desc' }, take: 1, select: { originalLocation: true, newLocation: true, adminNote: true, resolvedAt: true } },
      },
    });
  }

  async summary(user: AuthUser) {
    const [statusCounts, assignments] = await Promise.all([this.prisma.workOrderVehicle.groupBy({
      by: ['status'],
      where: { status: { not: 'CANCELLED' }, workOrder: { status: 'OPEN' }, assignments: { some: { status: 'ACTIVE', operatorAssignment: { operatorId: user.id, status: 'ACTIVE' } } } },
      _count: true,
    }), this.prisma.operatorAssignment.findMany({
      where: { operatorId: user.id, status: { in: ['ACTIVE', 'CLOSED'] }, workOrder: { status: 'OPEN' } },
      include: { workOrder: { select: { code: true } }, vehicleAssignments: { where: { status: 'ACTIVE' }, include: { workOrderVehicle: { select: { status: true, platePreparationStatus: true, plate: true, currentLocation: true, vehicle: { select: { vin: true } } } } } } },
    })]);
    const count = (status: string) => statusCounts.find((row) => row.status === status)?._count ?? 0;
    const total = statusCounts.reduce((sum, row) => sum + row._count, 0);
    const completed = count('COMPLETED');
    return {
      operator: { name: user.name, registrationNumber: user.registrationNumber },
      vinMode: process.env.VIN_MODE === 'LOOSE' ? 'LOOSE' : 'STRICT',
      date: new Date().toISOString(),
      total, completed, pending: total - completed,
      inProgress: count('IN_PROGRESS'),
      outOfSlot: count('OUT_OF_SLOT'),
      percent: total ? Math.round((completed / total) * 100) : 0,
      platePreparationComplete: assignments.filter((a) => a.status === 'ACTIVE').every((a) => !!a.platePreparationClosedAt),
      assignments: assignments.sort((a, b) => a.workOrder.code.localeCompare(b.workOrder.code, 'pt-BR', { numeric: true }) || a.category.localeCompare(b.category)).map((a) => {
        const assignedLines = a.vehicleAssignments.map((v) => v.workOrderVehicle).filter((l) => l.status !== 'CANCELLED' && l.status !== 'COMPLETED');
        const found = assignedLines.filter((l) => l.platePreparationStatus === 'FOUND').length;
        const notFound = assignedLines.filter((l) => l.platePreparationStatus === 'NOT_FOUND').length;
        const plateRemaining = assignedLines.filter((l) => l.platePreparationStatus === 'PENDING').length;
        const incomplete = a.vehicleAssignments.map((v) => v.workOrderVehicle).filter((l) => l.status !== 'COMPLETED' && l.status !== 'CANCELLED');
        const serviceStarted = a.vehicleAssignments.some((v) => v.workOrderVehicle.status === 'IN_PROGRESS' || v.workOrderVehicle.status === 'COMPLETED');
        return { id: a.id, batchNumber: a.batchNumber, workOrderId: a.workOrderId, code: a.workOrder.code, category: a.category, status: a.status, platePreparationClosedAt: a.platePreparationClosedAt, plateTotal: assignedLines.length, plateFound: found, plateNotFound: notFound, plateRemaining, serviceStarted,
          servicePending: incomplete.length, serviceInProgress: incomplete.filter((l) => l.status === 'IN_PROGRESS').length,
          servicePendencies: incomplete.map((l) => ({ plate: l.plate, vin: l.vehicle.vin, location: l.currentLocation, status: l.status })) };
      }),
    };
  }

  /** Lists the operator work orders and vehicles in alphabetical order. */
  async vehicles(user: AuthUser, q?: string) {
    const needle = (q ?? '').trim().toUpperCase().replace(/\s+/g, '');
    const lines = await this.myLines(user.id, needle);
    return lines
      .sort((a, b) => compareOperatorVehicleOrder(
          { workOrderCode: a.workOrder.code, location: a.currentLocation, plate: a.plate, sequence: a.sequence },
          { workOrderCode: b.workOrder.code, location: b.currentLocation, plate: b.plate, sequence: b.sequence },
        ))
      .map((l) => ({ id: l.id, vin: l.vehicle.vin, plate: l.plate, model: l.vehicle.model, color: l.vehicle.color, client: l.client, location: l.currentLocation, category: l.category, status: l.status, workOrderId: l.workOrderId, workOrder: l.workOrder.code, platePreparationStatus: l.platePreparationStatus, platePreparedAt: l.platePreparedAt, operatorAssignmentId: l.assignments[0]?.operatorAssignment.id, resolvedOutOfSlot: l.occurrences[0] ?? null }));
  }

  /** Registra a busca física da placa atribuída ao operador e preserva a trilha no audit log. */
  async markPlatePreparation(user: AuthUser, workOrderVehicleId: string, status: 'FOUND' | 'NOT_FOUND') {
    return this.prisma.critical(async (tx) => {
      const line = await tx.workOrderVehicle.findUnique({
        where: { id: workOrderVehicleId },
        include: { workOrder: true, assignments: { where: { status: 'ACTIVE' }, include: { operatorAssignment: true } } },
      });
      if (!line) throw new NotFoundException('Placa da OS não encontrada');
      const assignment = line.assignments[0]?.operatorAssignment;
      if (!assignment || assignment.operatorId !== user.id || assignment.status !== 'ACTIVE') throw new ConflictException('Esta placa não está atribuída a você');
      if (line.workOrder.status !== 'OPEN') throw new ConflictException('OS encerrada');
      if (line.status === 'IN_PROGRESS' || line.status === 'COMPLETED' || line.status === 'CANCELLED') throw new ConflictException('A separação da placa deve ocorrer antes do início do emplacamento');
      if (line.platePreparationStatus === 'FOUND' && status === 'NOT_FOUND') throw new ConflictException('Esta placa já foi confirmada como encontrada');
      if (line.platePreparationStatus === status) return { ok: true, status, unchanged: true };

      const now = new Date();
      await tx.workOrderVehicle.update({ where: { id: line.id }, data: { platePreparationStatus: status, platePreparedAt: now, platePreparedById: user.id } });
      await this.audit.log({ userId: user.id, action: status === 'FOUND' ? 'PLATE_FOUND' : 'PLATE_NOT_FOUND', entity: 'WorkOrderVehicle', entityId: line.id, previousData: { platePreparationStatus: line.platePreparationStatus }, newData: { platePreparationStatus: status, plate: line.plate, workOrder: line.workOrder.code } }, tx);
      return { ok: true, status };
    });
  }

  /** Fecha a separação somente quando todas as placas daquela OS/categoria foram encontradas. */
  async closePlatePreparation(user: AuthUser, assignmentId: string) {
    return this.prisma.critical(async (tx) => {
      const assignment = await tx.operatorAssignment.findFirst({
        where: { id: assignmentId, operatorId: user.id },
        include: { workOrder: true, vehicleAssignments: { where: { status: 'ACTIVE' }, include: { workOrderVehicle: { include: { vehicle: true } } } } },
      });
      if (!assignment || assignment.status !== 'ACTIVE') throw new NotFoundException('Atribuição ativa não encontrada');
      if (assignment.workOrder.status !== 'OPEN') throw new ConflictException('OS encerrada');
      if (assignment.platePreparationClosedAt) return { ok: true, alreadyClosed: true, closedAt: assignment.platePreparationClosedAt };

      const lines = assignment.vehicleAssignments.map((v) => v.workOrderVehicle).filter((l) => l.status !== 'CANCELLED' && l.status !== 'COMPLETED');
      const unclassified = lines.filter((l) => l.platePreparationStatus === 'PENDING');
      if (unclassified.length) throw new ConflictException({ message: 'Marque cada placa como encontrada ou pendente/não localizada antes de concluir a separação.', plates: unclassified.map((l) => ({ plate: l.plate, vin: l.vehicle.vin, location: l.currentLocation, status: l.platePreparationStatus })) });

      const closedAt = new Date();
      await tx.operatorAssignment.update({ where: { id: assignment.id }, data: { platePreparationClosedAt: closedAt } });
      await this.audit.log({ userId: user.id, action: 'PLATE_PREPARATION_CLOSED', entity: 'OperatorAssignment', entityId: assignment.id, newData: { workOrderId: assignment.workOrderId, category: assignment.category, batchNumber: assignment.batchNumber, total: lines.length, found: lines.filter((l) => l.platePreparationStatus === 'FOUND').length, notFound: lines.filter((l) => l.platePreparationStatus === 'NOT_FOUND').length, closedAt } }, tx);
      return { ok: true, closedAt };
    });
  }

  async reportOutOfSlot(user: AuthUser, workOrderVehicleId: string, note?: string) {
    return this.prisma.critical(async (tx) => {
      const line = await tx.workOrderVehicle.findUnique({ where: { id: workOrderVehicleId }, include: { workOrder: true, assignments: { where: { status: 'ACTIVE' }, include: { operatorAssignment: true } } } });
      if (!line) throw new NotFoundException('Veículo não encontrado');
      if (line.assignments[0]?.operatorAssignment.operatorId !== user.id) throw new ConflictException('VEÍCULO NÃO ATRIBUÍDO A VOCÊ');
      if (line.workOrder.status !== 'OPEN') throw new ConflictException('OS encerrada');
      if (line.status === 'OUT_OF_SLOT') return { ok: true, alreadyReported: true }; // idempotente
      if (line.status !== 'ASSIGNED') throw new ConflictException(`Não é possível informar fora de vaga com o veículo em status ${line.status}`);
      const claimed = await tx.workOrderVehicle.updateMany({ where: { id: line.id, status: 'ASSIGNED', version: line.version }, data: { status: 'OUT_OF_SLOT', version: { increment: 1 } } });
      if (claimed.count !== 1) throw new ConflictException('O veículo foi alterado neste instante. Atualize a lista.');
      const occ = await tx.outOfSlotOccurrence.create({
        data: { workOrderVehicleId: line.id, vehicleId: line.vehicleId, workOrderId: line.workOrderId, operatorId: user.id, originalLocation: line.currentLocation, reason: note || 'Veículo não encontrado na vaga informada' },
      });
      await this.audit.log({ userId: user.id, action: 'OUT_OF_SLOT_REPORTED', entity: 'OutOfSlotOccurrence', entityId: occ.id, newData: { workOrderVehicleId: line.id, location: line.currentLocation } }, tx);
      return { ok: true, occurrenceId: occ.id };
    });
  }

  /** Encerra o lote mesmo com saldo, devolvendo veÃ­culos nÃ£o iniciados Ã  fila da OS. */
  async closeService(user: AuthUser, assignmentId: string, reason?: string) {
    return this.prisma.critical(async (tx) => {
      const assignment = await tx.operatorAssignment.findFirst({
        where: { id: assignmentId, operatorId: user.id }, include: { closure: true, workOrder: true,
          vehicleAssignments: { where: { status: 'ACTIVE' }, include: { workOrderVehicle: { include: { vehicle: true, service: true } } } } },
      });
      if (!assignment) throw new NotFoundException('VocÃª nÃ£o possui este lote');
      if (assignment.closure) return { ok: true, alreadyClosed: true, closure: assignment.closure, released: 0, pendingAdmin: 0 };
      if (assignment.status !== 'ACTIVE') throw new ConflictException('Este lote jÃ¡ foi encerrado');
      if (assignment.workOrder.status !== 'OPEN') throw new ConflictException('OS encerrada');

      await tx.$queryRaw`SELECT id FROM "WorkOrder" WHERE id = ${assignment.workOrderId} FOR UPDATE`;
      const lines = assignment.vehicleAssignments.map((v) => ({ vehicleAssignment: v, line: v.workOrderVehicle }));
      const countedLines = lines.filter(({ line }) => line.status !== 'CANCELLED');
      const activeServices = lines.filter(({ line }) => line.status === 'IN_PROGRESS');
      if (activeServices.length) throw new ConflictException({
        message: 'Conclua o emplacamento que estÃ¡ em andamento antes de encerrar o lote.',
        pendencies: activeServices.map(({ line }) => ({ vin: line.vehicle.vin, plate: line.plate, location: line.currentLocation, status: line.status, reason: 'Emplacamento em andamento' })),
      });
      const unfinished = lines.filter(({ line }) => line.status !== 'COMPLETED' && line.status !== 'CANCELLED');
      const closeReason = reason?.trim() || null;
      if (unfinished.length && !closeReason) throw new BadRequestException('Informe o motivo obrigatÃ³rio para encerrar o lote com pendÃªncias.');

      const now = new Date();
      let released = 0;
      let pendingAdmin = 0;
      for (const { vehicleAssignment, line } of unfinished) {
        if (line.status === 'ASSIGNED') {
          const reset = await tx.workOrderVehicle.updateMany({ where: { id: line.id, status: 'ASSIGNED', version: line.version }, data: { status: 'PENDING', version: { increment: 1 }, platePreparationStatus: 'PENDING', platePreparedAt: null, platePreparedById: null } });
          if (reset.count !== 1) throw new ConflictException('Um veÃ­culo foi iniciado enquanto o lote era encerrado. Atualize e tente novamente.');
          released++;
        } else {
          // Fora de vaga/bloqueios permanecem para tratamento do administrativo, sem ficar na tela do operador.
          pendingAdmin++;
        }
        await tx.vehicleAssignment.update({ where: { id: vehicleAssignment.id }, data: { status: 'REPLACED', replacedAt: now, reason: closeReason ?? 'Lote encerrado' } });
      }

      const completedLines = countedLines.filter(({ line }) => line.status === 'COMPLETED').map(({ line }) => line);
      const started = completedLines.map((line) => line.service?.startedAt).filter(Boolean) as Date[];
      const first = started.length ? new Date(Math.min(...started.map((d) => d.getTime()))) : null;
      const closing = await tx.operatorAssignment.updateMany({ where: { id: assignment.id, status: 'ACTIVE' }, data: { status: 'CLOSED' } });
      if (closing.count !== 1) throw new ConflictException('Lote jÃ¡ encerrado');
      const closure = await tx.serviceClosure.create({
        data: { operatorAssignmentId: assignment.id, workOrderId: assignment.workOrderId, operatorId: user.id, category: assignment.category, totalAssigned: countedLines.length, totalCompleted: completedLines.length, closeReason, firstStartedAt: first, closedAt: now, durationSeconds: first ? Math.round((now.getTime() - first.getTime()) / 1000) : 0 },
      });
      const remaining = await tx.workOrderVehicle.count({ where: { workOrderId: assignment.workOrderId, status: { notIn: ['COMPLETED', 'CANCELLED'] } } });
      const activeAssignments = await tx.operatorAssignment.count({ where: { workOrderId: assignment.workOrderId, status: 'ACTIVE' } });
      if (remaining === 0 && activeAssignments === 0) await tx.workOrder.update({ where: { id: assignment.workOrderId }, data: { status: 'CLOSED', closedAt: now, closedById: user.id } });
      const auditData = JSON.parse(JSON.stringify({ ...closure, released, pendingAdmin })) as Prisma.InputJsonValue;
      await this.audit.log({ userId: user.id, action: 'SERVICE_CLOSED', entity: 'ServiceClosure', entityId: closure.id, newData: auditData }, tx);
      return { ok: true, closure, released, pendingAdmin };
    });
  }
}
