import { BadRequestException, ConflictException, NotFoundException } from '../../common/http-errors';
import { normalizeLocation } from '@sese/shared';
import { PrismaService } from '../../common/prisma.service';
import { AuditService } from '../../common/audit.service';

export class OccurrencesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list(status?: 'OPEN' | 'RESOLVED' | '', q?: string) {
    const needle = (q ?? '').trim().toUpperCase();
    const activeOnly = { status: 'OPEN' as const, workOrder: { status: 'OPEN' as const }, workOrderVehicle: { status: 'OUT_OF_SLOT' as const } };
    return this.prisma.outOfSlotOccurrence.findMany({
      where: {
        ...(status === 'RESOLVED' ? { status: 'RESOLVED' as const } : status === 'OPEN' ? activeOnly : { OR: [{ status: 'RESOLVED' as const }, activeOnly] }),
        ...(needle ? { AND: [{ OR: [{ vehicle: { vin: { contains: needle } } }, { workOrderVehicle: { plate: { contains: needle } } }, { operator: { name: { contains: q!.trim(), mode: 'insensitive' } } }, { operator: { registrationNumber: { contains: q!.trim() } } }] }] } : {}),
      },
      orderBy: { reportedAt: 'desc' }, take: 300,
      include: { vehicle: true, operator: { select: { name: true, registrationNumber: true } }, workOrder: { select: { code: true } }, workOrderVehicle: { select: { plate: true, currentLocation: true, status: true, category: true } } },
    });
  }

  async addNote(id: string, note: string, actorId: string) {
    const occ = await this.prisma.outOfSlotOccurrence.findUnique({ where: { id } });
    if (!occ) throw new NotFoundException('Ocorrência não encontrada');
    await this.prisma.outOfSlotOccurrence.update({ where: { id }, data: { adminNote: note } });
    await this.audit.log({ userId: actorId, action: 'OCCURRENCE_NOTE', entity: 'OutOfSlotOccurrence', entityId: id, previousData: { adminNote: occ.adminNote }, newData: { adminNote: note } });
    return { ok: true };
  }

  /** Encerra a ocorrência (opcionalmente com nova vaga). A ocorrência original NUNCA é apagada. */
  async resolve(id: string, input: { newLocation?: string; note?: string }, actorId: string) {
    return this.prisma.critical(async (tx) => {
      const occ = await tx.outOfSlotOccurrence.findUnique({ where: { id }, include: { workOrderVehicle: { include: { assignments: { where: { status: 'ACTIVE' }, include: { operatorAssignment: { select: { operatorId: true, status: true } } } } } } } });
      if (!occ) throw new NotFoundException('Ocorrência não encontrada');
      if (occ.status !== 'OPEN') throw new ConflictException('Ocorrência já encerrada');
      const line = occ.workOrderVehicle;
      if (line.status !== 'OUT_OF_SLOT') throw new ConflictException(`Veículo não está mais fora de vaga (status ${line.status})`);

      const newLoc = input.newLocation ? normalizeLocation(input.newLocation) : null;
      const hasActiveOperator = line.assignments.some((assignment) => assignment.operatorAssignment.status === 'ACTIVE' && !!assignment.operatorAssignment.operatorId);
      const nextStatus = hasActiveOperator ? 'ASSIGNED' : 'PENDING';
      const back = await tx.workOrderVehicle.updateMany({
        where: { id: line.id, status: 'OUT_OF_SLOT', version: line.version },
        data: { status: nextStatus, version: { increment: 1 }, ...(newLoc ? { currentLocation: newLoc } : {}) },
      });
      if (back.count !== 1) throw new ConflictException('O veículo foi alterado neste instante. Atualize a tela.');
      if (newLoc && newLoc !== line.currentLocation)
        await tx.locationHistory.create({ data: { workOrderVehicleId: line.id, previousLocation: line.currentLocation, newLocation: newLoc, changedById: actorId, reason: `Resolução de fora de vaga (ocorrência ${occ.id})` } });
      await tx.outOfSlotOccurrence.update({ where: { id }, data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedById: actorId, newLocation: newLoc, adminNote: input.note ?? occ.adminNote } });
      await this.audit.log({ userId: actorId, action: 'OCCURRENCE_RESOLVED', entity: 'OutOfSlotOccurrence', entityId: id, previousData: { location: line.currentLocation }, newData: { newLocation: newLoc, note: input.note } }, tx);
      return { ok: true, newLocation: newLoc ?? line.currentLocation };
    });
  }

  /** Atualização administrativa de vaga de qualquer veículo ainda não concluído (histórico preservado). */
  async changeLocation(workOrderVehicleId: string, newLocation: string, reason: string, actorId: string) {
    const newLoc = normalizeLocation(newLocation);
    if (!newLoc) throw new BadRequestException('Vaga inválida');
    return this.prisma.critical(async (tx) => {
      const line = await tx.workOrderVehicle.findUnique({ where: { id: workOrderVehicleId } });
      if (!line) throw new NotFoundException('Veículo da OS não encontrado');
      if (line.status === 'COMPLETED' || line.status === 'CANCELLED') throw new ConflictException('Veículo já finalizado/cancelado');
      if (line.currentLocation === newLoc) return { ok: true, unchanged: true };
      await tx.workOrderVehicle.update({ where: { id: line.id }, data: { currentLocation: newLoc, version: { increment: 1 } } });
      await tx.locationHistory.create({ data: { workOrderVehicleId: line.id, previousLocation: line.currentLocation, newLocation: newLoc, changedById: actorId, reason } });
      await this.audit.log({ userId: actorId, action: 'LOCATION_CHANGED', entity: 'WorkOrderVehicle', entityId: line.id, previousData: { location: line.currentLocation }, newData: { location: newLoc, reason } }, tx);
      return { ok: true };
    });
  }
}
