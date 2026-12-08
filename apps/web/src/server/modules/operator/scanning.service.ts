import { BadRequestException, ConflictException, NotFoundException } from '../../common/http-errors';
import { Prisma } from '@prisma/client';
import { SCAN_MESSAGES, decideScan, normalizeVin, type ScanCode } from '@sese/shared';
import { PrismaService } from '../../common/prisma.service';
import { AuditService } from '../../common/audit.service';
import type { AuthUser } from '../../common/auth.types';

export interface ScanResponse {
  ok: boolean;
  code: ScanCode;
  message: string;
  action: 'NONE' | 'CONFIRM_START' | 'START' | 'SECOND_READ' | 'FINISH';
  vehicle?: { id: string; vin: string; plate: string; model: string; color: string; client: string; location: string; category: string; status: string };
  info?: { completedAt?: string; operatorName?: string; operationId?: string };
}

const lineInclude = {
  vehicle: true,
  service: true,
  assignments: { where: { status: 'ACTIVE' as const }, include: { operatorAssignment: true } },
};
type Line = Prisma.WorkOrderVehicleGetPayload<{ include: typeof lineInclude }>;

const vehicleView = (l: Line, status = l.status) => ({
  id: l.id, vin: l.vehicle.vin, plate: l.plate, model: l.vehicle.model, color: l.vehicle.color,
  client: l.client, location: l.currentLocation, category: l.category, status,
});

export class ScanningService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  private async stored(operatorId: string, operationId: string): Promise<ScanResponse | null> {
    const prev = await this.prisma.scanEvent.findUnique({ where: { operatorId_operationId: { operatorId, operationId } } });
    return (prev?.responseJson as unknown as ScanResponse) ?? null;
  }

  private async reject(user: AuthUser, vin: string, code: ScanCode, input: { operationId: string; deviceIdentifier?: string }, extra: Partial<ScanResponse> = {}, lineId?: string): Promise<ScanResponse> {
    const res: ScanResponse = { ok: false, code, message: SCAN_MESSAGES[code as keyof typeof SCAN_MESSAGES], action: 'NONE', ...extra };
    try {
      await this.prisma.scanEvent.create({
        data: { operatorId: user.id, vinRead: vin, eventType: 'REJECTED', result: code, message: res.message, operationId: input.operationId, deviceIdentifier: input.deviceIdentifier, workOrderVehicleId: lineId, responseJson: res as unknown as Prisma.InputJsonValue },
      });
    } catch (e: any) { if (e?.code !== 'P2002') throw e; }
    return res;
  }

  /** Leitura do coletor. TODA decisão é do servidor; o front só exibe o resultado. */
  async scan(user: AuthUser, input: { vin: string; operationId: string; deviceIdentifier?: string }): Promise<ScanResponse> {
    const done = await this.stored(user.id, input.operationId);
    if (done) return done; // reenvio idempotente (falha de conexão)

    const vin = normalizeVin(input.vin);
    if (!vin) throw new BadRequestException('Leitura vazia');

    const vehicle = await this.prisma.vehicle.findUnique({ where: { vin } });
    const lines: Line[] = vehicle
      ? await this.prisma.workOrderVehicle.findMany({ where: { vehicleId: vehicle.id, status: { notIn: ['COMPLETED', 'CANCELLED'] }, workOrder: { status: 'OPEN' } }, include: lineInclude })
      : [];
    const completedLine = vehicle
      ? await this.prisma.workOrderVehicle.findFirst({ where: { vehicleId: vehicle.id, status: 'COMPLETED' }, orderBy: { updatedAt: 'desc' }, include: { service: { include: { operator: { select: { id: true, name: true } } } } } })
      : null;

    const matches = await Promise.all(lines.map(async (l) => ({
      line: l,
      hasAssignment: !!(await this.prisma.operatorAssignment.findFirst({ where: { workOrderId: l.workOrderId, operatorId: user.id, status: 'ACTIVE' }, select: { id: true } })),
    })));

    const decision = decideScan({
      operatorId: user.id, vehicleExists: !!vehicle, completedElsewhere: !!completedLine,
      openMatches: matches.map(({ line, hasAssignment }) => ({
        status: line.status, assignedOperatorId: line.assignments[0]?.operatorAssignment.operatorId ?? null,
        operatorHasAssignmentInWorkOrder: hasAssignment, serviceOperatorId: line.service?.operatorId ?? null, secondReadDone: !!line.service?.secondReadAt,
      })),
    });

    if (decision.action === 'NONE') {
      const extra: Partial<ScanResponse> = {};
      if (decision.code === 'ALREADY_DONE' && completedLine?.service) {
        extra.info = { completedAt: completedLine.service.completedAt?.toISOString() };
        // nome de outro operador só aparece se for o próprio usuário (respeita permissões)
        if (completedLine.service.operatorId === user.id && completedLine.service.operator) extra.info.operatorName = completedLine.service.operator.name;
      }
      if (decision.code === 'CONFLICT') await this.audit.log({ userId: user.id, action: 'SCAN_CONFLICT', entity: 'Vehicle', entityId: vehicle?.id, newData: { vin, lines: lines.map((l) => l.id) } });
      return this.reject(user, vin, decision.code, input, extra, lines[0]?.id);
    }

    const line = lines[0];
    if (decision.action === 'START') {
      if (!line.assignments[0]?.operatorAssignment.platePreparationClosedAt) {
        throw new ConflictException('Separe e confirme todas as placas da OS antes de iniciar o emplacamento.');
      }
      return {
        ok: true,
        code: 'CONFIRM_START',
        message: SCAN_MESSAGES.CONFIRM_START,
        action: 'CONFIRM_START',
        vehicle: vehicleView(line, 'ASSIGNED'),
        info: { operationId: input.operationId },
      };
    }
    try {
      return await this.secondRead(user, line, vin, input);
    } catch (e: any) {
      if (e?.code === 'P2002') { // mesma operationId processada em paralelo, ou serviço já existente
        const again = await this.stored(user.id, input.operationId);
        if (again) return again;
        return this.reject(user, vin, 'CONFLICT', input, {}, line.id);
      }
      throw e;
    }
  }

  async confirmStart(user: AuthUser, workOrderVehicleId: string, operationId: string): Promise<ScanResponse> {
    const done = await this.stored(user.id, operationId);
    if (done) return done;
    const line = await this.prisma.workOrderVehicle.findFirst({
      where: { id: workOrderVehicleId, workOrder: { status: 'OPEN' } },
      include: lineInclude,
    });
    if (!line) return this.reject(user, '', 'NOT_FOUND', { operationId });
    const assignment = line.assignments[0]?.operatorAssignment;
    if (!assignment || assignment.operatorId !== user.id) return this.reject(user, line.vehicle.vin, 'NOT_ASSIGNED_TO_YOU', { operationId }, {}, line.id);
    if (!assignment.platePreparationClosedAt) throw new ConflictException('Separe e confirme todas as placas da OS antes de iniciar o emplacamento.');
    if (line.status !== 'ASSIGNED') return this.reject(user, line.vehicle.vin, line.status === 'COMPLETED' ? 'ALREADY_DONE' : 'CONFLICT', { operationId }, {}, line.id);
    try {
      return await this.start(user, line, line.vehicle.vin, { operationId });
    } catch (e: any) {
      if (e?.code === 'P2002') {
        const again = await this.stored(user.id, operationId);
        if (again) return again;
        return this.reject(user, line.vehicle.vin, 'CONFLICT', { operationId }, {}, line.id);
      }
      throw e;
    }
  }

  private async start(user: AuthUser, line: Line, vin: string, input: { operationId: string; deviceIdentifier?: string }): Promise<ScanResponse> {
    if (!line.assignments[0]?.operatorAssignment.platePreparationClosedAt) {
      throw new ConflictException('Separe e confirme todas as placas da OS antes de iniciar o emplacamento.');
    }
    return this.prisma.critical(async (tx) => {
      // Concorrência: só UM vence a transição ASSIGNED -> IN_PROGRESS (checagem de status+versão).
      const claimed = await tx.workOrderVehicle.updateMany({ where: { id: line.id, status: 'ASSIGNED', version: line.version }, data: { status: 'IN_PROGRESS', version: { increment: 1 } } });
      if (claimed.count !== 1) throw Object.assign(new Error('race'), { code: 'P2002' });
      const now = new Date();
      const svc = await tx.vehicleService.create({ data: { workOrderVehicleId: line.id, operatorId: user.id, startedAt: now } });
      const res: ScanResponse = { ok: true, code: 'STARTED', message: SCAN_MESSAGES.STARTED, action: 'START', vehicle: vehicleView(line, 'IN_PROGRESS') };
      await tx.scanEvent.create({ data: { operatorId: user.id, vinRead: vin, eventType: 'START', result: 'STARTED', message: res.message, operationId: input.operationId, deviceIdentifier: input.deviceIdentifier, vehicleServiceId: svc.id, workOrderVehicleId: line.id, responseJson: res as unknown as Prisma.InputJsonValue, occurredAt: now } });
      return res;
    });
  }

  private async secondRead(user: AuthUser, line: Line, vin: string, input: { operationId: string; deviceIdentifier?: string }): Promise<ScanResponse> {
    return this.prisma.critical(async (tx) => {
      const now = new Date();
      // A second read is a one-time transition. The null guard prevents two
      // concurrent scans with different operation IDs from recording it twice.
      const upd = await tx.vehicleService.updateMany({ where: { id: line.service!.id, operatorId: user.id, status: 'IN_PROGRESS', secondReadAt: null }, data: { secondReadAt: now } });
      if (upd.count !== 1) throw Object.assign(new Error('race'), { code: 'P2002' });
      const res: ScanResponse = { ok: true, code: 'CONFIRM_FINISH', message: SCAN_MESSAGES.CONFIRM_FINISH, action: 'FINISH', vehicle: vehicleView(line) };
      await tx.scanEvent.create({ data: { operatorId: user.id, vinRead: vin, eventType: 'SECOND_READ', result: 'CONFIRM_FINISH', message: res.message, operationId: input.operationId, deviceIdentifier: input.deviceIdentifier, vehicleServiceId: line.service!.id, workOrderVehicleId: line.id, responseJson: res as unknown as Prisma.InputJsonValue, occurredAt: now } });
      return res;
    });
  }

  /** Confirmação de conclusão: exige serviço iniciado + segunda leitura registrada, tudo do MESMO operador. */
  async complete(user: AuthUser, workOrderVehicleId: string, operationId: string): Promise<ScanResponse> {
    const done = await this.stored(user.id, operationId);
    if (done) return done;

    const line = await this.prisma.workOrderVehicle.findUnique({ where: { id: workOrderVehicleId }, include: lineInclude });
    if (!line) throw new NotFoundException(SCAN_MESSAGES.NOT_FOUND);
    const vin = line.vehicle.vin;
    const mine = line.assignments[0]?.operatorAssignment.operatorId === user.id;
    if (!mine) return this.reject(user, vin, 'NOT_ASSIGNED_TO_YOU', { operationId }, {}, line.id);
    if (line.status === 'COMPLETED') return this.reject(user, vin, 'ALREADY_DONE', { operationId }, { info: { completedAt: line.service?.completedAt?.toISOString() } }, line.id);
    if (line.status !== 'IN_PROGRESS' || !line.service || line.service.operatorId !== user.id) return this.reject(user, vin, 'CONFLICT', { operationId }, {}, line.id);
    if (!line.service.secondReadAt) throw new ConflictException('Faça a segunda leitura do chassi antes de confirmar a conclusão.');

    try {
      return await this.prisma.critical(async (tx) => {
        const now = new Date();
        const claimed = await tx.workOrderVehicle.updateMany({ where: { id: line.id, status: 'IN_PROGRESS' }, data: { status: 'COMPLETED', version: { increment: 1 } } });
        if (claimed.count !== 1) throw Object.assign(new Error('race'), { code: 'P2002' });
        const duration = Math.max(0, Math.round((now.getTime() - line.service!.startedAt.getTime()) / 1000));
        await tx.vehicleService.update({ where: { id: line.service!.id }, data: { status: 'COMPLETED', completedAt: now, durationSeconds: duration } });
        const res: ScanResponse = { ok: true, code: 'FINISHED', message: SCAN_MESSAGES.FINISHED, action: 'NONE', vehicle: vehicleView(line, 'COMPLETED') };
        await tx.scanEvent.create({ data: { operatorId: user.id, vinRead: vin, eventType: 'FINISH', result: 'FINISHED', message: res.message, operationId, vehicleServiceId: line.service!.id, workOrderVehicleId: line.id, responseJson: res as unknown as Prisma.InputJsonValue, occurredAt: now } });
        await this.audit.log({ userId: user.id, action: 'VEHICLE_COMPLETED', entity: 'WorkOrderVehicle', entityId: line.id, newData: { vin, plate: line.plate, durationSeconds: duration } }, tx);
        return res;
      });
    } catch (e: any) {
      if (e?.code === 'P2002') return (await this.stored(user.id, operationId)) ?? this.reject(user, vin, 'ALREADY_DONE', { operationId }, {}, line.id);
      throw e;
    }
  }
}
