import { ConflictException, NotFoundException } from '../../common/http-errors';
import bcrypt from 'bcryptjs';
import type { CreateUserInput } from '@sese/shared';
import { PrismaService } from '../../common/prisma.service';
import { AuditService } from '../../common/audit.service';

const SAFE = { id: true, name: true, role: true, shift: true, email: true, registrationNumber: true, active: true, lastLoginAt: true, createdAt: true } as const;

export class UsersService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list(role?: 'ADMIN' | 'OPERATOR', onlyActive = false) {
    return this.prisma.user.findMany({
      where: { ...(role ? { role } : {}), ...(onlyActive ? { active: true } : {}) },
      select: SAFE, orderBy: { name: 'asc' },
    });
  }

  async create(input: CreateUserInput, actorId: string) {
    try {
      const u = await this.prisma.user.create({
        data: {
          name: input.name, role: input.role,
          email: input.role === 'ADMIN' ? input.email : (input.email ?? null),
          registrationNumber: input.role === 'OPERATOR' ? input.registrationNumber : null,
          shift: input.role === 'OPERATOR' ? input.shift : null,
          passwordHash: await bcrypt.hash(input.password, 12),
        },
        select: SAFE,
      });
      await this.audit.log({ userId: actorId, action: 'USER_CREATE', entity: 'User', entityId: u.id, newData: u });
      return u;
    } catch (e: any) {
      if (e?.code === 'P2002') throw new ConflictException('Matrícula ou e-mail já cadastrado');
      throw e;
    }
  }

  async update(id: string, data: { name?: string; email?: string; registrationNumber?: string; shift?: 'FIRST' | 'SECOND'; active?: boolean }, actorId: string) {
    const before = await this.prisma.user.findUnique({ where: { id }, select: SAFE });
    if (!before) throw new NotFoundException('Usuário não encontrado');
    if (id === actorId && data.active === false) throw new ConflictException('Você não pode desativar a si mesmo');
    if (before.role === 'OPERATOR' && data.email !== undefined) throw new ConflictException('Operador não utiliza e-mail para autenticação');
    if (before.role === 'ADMIN' && data.registrationNumber !== undefined) throw new ConflictException('Administrativo não utiliza matrícula para autenticação');
    if (before.role === 'ADMIN' && data.shift !== undefined) throw new ConflictException('Administrativo não utiliza turno operacional');
    const u = await this.prisma.user.update({ where: { id }, data, select: SAFE });
    if (data.active === false) await this.prisma.session.deleteMany({ where: { userId: id } }); // derruba sessões; histórico permanece
    await this.audit.log({ userId: actorId, action: 'USER_UPDATE', entity: 'User', entityId: id, previousData: before, newData: u });
    return u;
  }

  /** Permanently removes the account and detaches historical records from its identity. */
  async remove(id: string, actorId: string) {
    return this.prisma.critical(async (tx) => {
      const target = await tx.user.findUnique({ where: { id }, select: SAFE });
      if (!target) throw new NotFoundException('Usuário não encontrado');
      if (id === actorId) throw new ConflictException('Você não pode excluir o próprio acesso');
      if (target.role === 'ADMIN') {
        const otherActiveAdmins = await tx.user.count({ where: { id: { not: id }, role: 'ADMIN', active: true } });
        if (otherActiveAdmins === 0) throw new ConflictException('Mantenha pelo menos um acesso administrativo ativo no sistema');
      }

      const personalValues = [...new Set([target.name, target.email, target.registrationNumber].filter((value): value is string => !!value))];
      await tx.$queryRaw`SELECT set_config('sese.employee_pii', ${JSON.stringify(personalValues)}, true)`;
      const uniqueIdentities = [target.email, target.registrationNumber].filter((value): value is string => !!value);
      if (uniqueIdentities.length) await tx.$executeRaw`UPDATE "AuditLog"
          SET "previousData" = sese_redact_employee_json("previousData"),
              "newData" = sese_redact_employee_json("newData")
          WHERE position(${uniqueIdentities[0]} in COALESCE("previousData"::text, '')) > 0
             OR position(${uniqueIdentities[0]} in COALESCE("newData"::text, '')) > 0
             OR position(${uniqueIdentities[1] ?? uniqueIdentities[0]} in COALESCE("previousData"::text, '')) > 0
             OR position(${uniqueIdentities[1] ?? uniqueIdentities[0]} in COALESCE("newData"::text, '')) > 0`;

      if (target.role === 'OPERATOR') {
        const assignedInProgress = await tx.operatorAssignment.findFirst({
          where: { operatorId: id, status: 'ACTIVE', vehicleAssignments: { some: { status: 'ACTIVE', workOrderVehicle: { status: 'IN_PROGRESS' } } } },
          select: { id: true },
        });
        const serviceInProgress = await tx.vehicleService.findFirst({ where: { operatorId: id, status: 'IN_PROGRESS' }, select: { id: true } });
        if (assignedInProgress || serviceInProgress) throw new ConflictException('Conclua ou resolva o emplacamento em andamento antes de excluir este operador');

        const assignments = await tx.operatorAssignment.findMany({
          where: { operatorId: id, status: 'ACTIVE' },
          include: { vehicleAssignments: { where: { status: 'ACTIVE' }, include: { workOrderVehicle: { select: { id: true, status: true, version: true } } } } },
        });
        let returnedToQueue = 0;
        for (const assignment of assignments) {
          for (const item of assignment.vehicleAssignments) {
            const line = item.workOrderVehicle;
            if (line.status === 'COMPLETED') continue;
            if (line.status === 'ASSIGNED') {
              const reset = await tx.workOrderVehicle.updateMany({
                where: { id: line.id, status: 'ASSIGNED', version: line.version },
                data: { status: 'PENDING', version: { increment: 1 }, platePreparationStatus: 'PENDING', platePreparedAt: null, platePreparedById: null },
              });
              if (reset.count !== 1) throw new ConflictException('Um veículo mudou durante a exclusão. Atualize a tela e tente novamente.');
              returnedToQueue++;
            } else if (line.status === 'OUT_OF_SLOT') {
              const held = await tx.workOrderVehicle.updateMany({ where: { id: line.id, status: 'OUT_OF_SLOT', version: line.version }, data: { version: { increment: 1 } } });
              if (held.count !== 1) throw new ConflictException('A ocorrência fora de vaga mudou durante a exclusão. Atualize a tela e tente novamente.');
            }
            await tx.vehicleAssignment.update({ where: { id: item.id }, data: { status: 'REPLACED', replacedAt: new Date(), reason: 'Operador excluído pelo administrativo' } });
          }
          await tx.operatorAssignment.update({ where: { id: assignment.id }, data: { status: 'CLOSED' } });
        }

        await this.audit.log({ userId: actorId, action: 'USER_DELETE', entity: 'User', entityId: id, newData: { role: target.role, returnedToQueue } }, tx);
        await tx.user.delete({ where: { id } });
        return { ok: true, returnedToQueue };
      }

      await this.audit.log({ userId: actorId, action: 'USER_DELETE', entity: 'User', entityId: id, newData: { role: target.role } }, tx);
      await tx.user.delete({ where: { id } });
      return { ok: true, returnedToQueue: 0 };
    });
  }

  async resetPassword(id: string, password: string, actorId: string) {
    if (!(await this.prisma.user.findUnique({ where: { id } }))) throw new NotFoundException('Usuário não encontrado');
    await this.prisma.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(password, 12), failedLogins: 0, lockedUntil: null } });
    await this.prisma.session.deleteMany({ where: { userId: id } });
    await this.audit.log({ userId: actorId, action: 'USER_PASSWORD_RESET', entity: 'User', entityId: id });
  }

  /** Histórico do colaborador: serviços e encerramentos (nunca é apagado ao desativar). */
  async history(id: string) {
    const [services, closures] = await Promise.all([
      this.prisma.vehicleService.findMany({
        where: { operatorId: id }, orderBy: { startedAt: 'desc' }, take: 200,
        include: { workOrderVehicle: { include: { vehicle: true, workOrder: { select: { code: true } } } } },
      }),
      this.prisma.serviceClosure.findMany({ where: { operatorId: id }, orderBy: { closedAt: 'desc' }, include: { workOrder: { select: { code: true } } } }),
    ]);
    return { services, closures };
  }
}
