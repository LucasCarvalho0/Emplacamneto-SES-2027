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
