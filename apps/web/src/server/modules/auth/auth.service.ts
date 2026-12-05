import { UnauthorizedException, HttpException, HttpStatus } from '../../common/http-errors';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../common/prisma.service';
import { AuditService } from '../../common/audit.service';
import { hashToken } from '../../common/session';

// Hash bcrypt (custo 12) de um valor aleatório descartado: iguala o tempo de resposta quando o usuário não existe.
const DUMMY_HASH = bcrypt.hashSync('sese-dummy-' + randomBytes(8).toString('hex'), 12);

/**
 * Autenticação por sessão própria (token opaco em cookie httpOnly; no banco só o SHA-256).
 * Fica atrás desta classe para permitir trocar pelo Better Auth (ver docs/architecture.md).
 */
export class AuthService {
  private readonly maxAttempts = Number(process.env.LOGIN_MAX_ATTEMPTS ?? 5);
  private readonly lockMinutes = Number(process.env.LOGIN_LOCK_MINUTES ?? 15);
  private readonly ttlHours = Number(process.env.SESSION_TTL_HOURS ?? 12);

  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  /** O perfil é derivado do TIPO de credencial no servidor: e-mail => ADMIN, matrícula => OPERATOR. */
  async login(identifier: string, password: string, meta: { ip?: string; userAgent?: string }) {
    const id = identifier.trim();
    const isEmail = id.includes('@');
    const user = await this.prisma.user.findFirst({
      where: isEmail ? { email: id.toLowerCase(), role: 'ADMIN' } : { registrationNumber: id, role: 'OPERATOR' },
    });

    if (user?.lockedUntil && user.lockedUntil > new Date())
      throw new HttpException('Conta temporariamente bloqueada por tentativas excessivas. Tente mais tarde.', HttpStatus.TOO_MANY_REQUESTS);

    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok || !user.active) {
      if (user) {
        const failed = user.failedLogins + 1;
        await this.prisma.user.update({
          where: { id: user.id },
          data: { failedLogins: failed, lockedUntil: failed >= this.maxAttempts ? new Date(Date.now() + this.lockMinutes * 60_000) : null },
        });
        await this.audit.log({ userId: user.id, action: 'LOGIN_FAILED', entity: 'User', entityId: user.id });
      }
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + this.ttlHours * 3_600_000);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } }),
      this.prisma.session.create({ data: { tokenHash: hashToken(token), userId: user.id, expiresAt, ip: meta.ip, userAgent: meta.userAgent?.slice(0, 250) } }),
      this.prisma.session.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } }),
    ]);
    await this.audit.log({ userId: user.id, action: 'LOGIN', entity: 'User', entityId: user.id });
    return {
      token, expiresAt,
      user: { id: user.id, name: user.name, role: user.role, shift: user.shift, email: user.email, registrationNumber: user.registrationNumber },
      redirectTo: user.role === 'ADMIN' ? '/admin' : '/operator',
    };
  }

  async logout(token?: string) {
    if (token) await this.prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
}
