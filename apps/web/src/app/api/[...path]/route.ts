import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  changeLocationSchema,
  closePlatePreparationSchema,
  closeServiceSchema,
  confirmStartSchema,
  completeSchema,
  createUserSchema,
  distributionSchema,
  locationRulesSchema,
  loginSchema,
  outOfSlotSchema,
  platePreparationSchema,
  reassignSchema,
  resetPasswordSchema,
  resolveOccurrenceSchema,
  scanSchema,
  updateUserSchema,
} from '@sese/shared';
import { HttpException, BadRequestException, ForbiddenException, NotFoundException, UnauthorizedException } from '@/server/common/http-errors';
import { hashToken, SESSION_COOKIE } from '@/server/common/session';
import type { AuthUser } from '@/server/common/auth.types';
import { services } from '@/server/services';
import { render } from '@/server/modules/reports/exporters';

export const runtime = 'nodejs';

const requests = new Map<string, number[]>();
const confirmImportSchema = z.object({
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  importValidOnly: z.boolean().default(false),
});
const noteSchema = z.object({ note: z.string().trim().min(1).max(500) });
const closeWorkOrderSchema = z.object({ reason: z.string().trim().max(1000).optional() });

function rateLimit(key: string, max: number, windowMs = 60_000) {
  const now = Date.now();
  const recent = (requests.get(key) ?? []).filter((at) => now - at < windowMs);
  if (recent.length >= max) throw new HttpException('Muitas requisicoes. Tente novamente em instantes.', 429);
  recent.push(now);
  requests.set(key, recent);
  if (requests.size > 5_000) {
    for (const [entry, times] of requests) if (!times.some((at) => now - at < windowMs)) requests.delete(entry);
  }
}

function clientIp(request: NextRequest) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    ?? request.headers.get('x-real-ip')
    ?? 'unknown';
}

function validate<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new BadRequestException({
      message: 'Dados invalidos',
      issues: result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    });
  }
  return result.data;
}

async function bodyJson(request: NextRequest) {
  try { return await request.json(); }
  catch { throw new BadRequestException('Corpo JSON invalido'); }
}

async function authenticatedUser(request: NextRequest): Promise<AuthUser> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) throw new UnauthorizedException('Sessao ausente');
  const session = await services.prisma.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  if (!session || session.expiresAt < new Date() || !session.user.active) {
    throw new UnauthorizedException('Sessao invalida ou expirada');
  }
  const user = session.user;
  return { id: user.id, name: user.name, role: user.role, shift: user.shift, email: user.email, registrationNumber: user.registrationNumber };
}

function requireRole(user: AuthUser, ...roles: AuthUser['role'][]) {
  if (!roles.includes(user.role)) throw new ForbiddenException('Acesso negado para este perfil');
}

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

function segments(request: NextRequest) {
  return request.nextUrl.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
}

async function dispatch(request: NextRequest) {
  const path = segments(request);
  const method = request.method.toUpperCase();
  const route = path.join('/');
  const ip = clientIp(request);

  if (method === 'POST' && route === 'auth/login') {
    // Uma unidade pode ter 20 operadores autenticando no mesmo IP compartilhado.
    rateLimit(`login:${ip}`, 30);
    const input = validate(loginSchema, await bodyJson(request));
    const result = await services.auth.login(input.identifier, input.password, {
      ip,
      userAgent: request.headers.get('user-agent') ?? undefined,
    });
    const response = json({ user: result.user, redirectTo: result.redirectTo });
    response.cookies.set(SESSION_COOKIE, result.token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      expires: result.expiresAt,
      path: '/',
    });
    return response;
  }

  const user = await authenticatedUser(request);
  // Cada operador faz ~40 consultas/min no polling normal de 3s.
  // O limite individual evita bloquear toda a equipe atrás do mesmo IP.
  rateLimit(`user:${user.id}`, 300);

  if (method === 'POST' && route === 'auth/logout') {
    await services.auth.logout(request.cookies.get(SESSION_COOKIE)?.value);
    const response = new NextResponse(null, { status: 204 });
    response.cookies.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', expires: new Date(0) });
    return response;
  }
  if (method === 'GET' && route === 'auth/me') {
    return json({ user, redirectTo: user.role === 'ADMIN' ? '/admin' : '/operator' });
  }

  if (route === 'operator/summary' && method === 'GET') {
    requireRole(user, 'OPERATOR');
    return json(await services.operator.summary(user));
  }
  if (route === 'operator/vehicles' && method === 'GET') {
    requireRole(user, 'OPERATOR');
    return json(await services.operator.vehicles(user, request.nextUrl.searchParams.get('q') ?? undefined));
  }
  if (route === 'operator/scan' && method === 'POST') {
    requireRole(user, 'OPERATOR');
    rateLimit(`scan:${user.id}`, 120);
    return json(await services.scanning.scan(user, validate(scanSchema, await bodyJson(request))));
  }
  if (route === 'operator/confirm-start' && method === 'POST') {
    requireRole(user, 'OPERATOR');
    rateLimit(`scan:${user.id}`, 120);
    const input = validate(confirmStartSchema, await bodyJson(request));
    return json(await services.scanning.confirmStart(user, input.workOrderVehicleId, input.operationId));
  }
  if (path[0] === 'operator' && path[1] === 'vehicles' && path[2] && path.length === 4 && method === 'POST') {
    requireRole(user, 'OPERATOR');
    if (path[3] === 'complete') {
      const input = validate(completeSchema, await bodyJson(request));
      return json(await services.scanning.complete(user, path[2], input.operationId));
    }
    if (path[3] === 'out-of-slot') {
      const input = validate(outOfSlotSchema, await bodyJson(request));
      return json(await services.operator.reportOutOfSlot(user, path[2], input.note));
    }
    if (path[3] === 'plate-preparation') {
      const input = validate(platePreparationSchema, await bodyJson(request));
      return json(await services.operator.markPlatePreparation(user, path[2], input.status));
    }
  }
  if (route === 'operator/close-plate-preparation' && method === 'POST') {
    requireRole(user, 'OPERATOR');
    const input = validate(closePlatePreparationSchema, await bodyJson(request));
    return json(await services.operator.closePlatePreparation(user, input.assignmentId));
  }
  if (route === 'operator/close-service' && method === 'POST') {
    requireRole(user, 'OPERATOR');
    const input = validate(closeServiceSchema, await bodyJson(request));
    return json(await services.operator.closeService(user, input.assignmentId, input.reason));
  }

  if (route === 'dashboard' && method === 'GET') {
    requireRole(user, 'ADMIN');
    return json(await services.dashboard.indicators());
  }
  if (route === 'dashboard/tracking' && method === 'GET') {
    requireRole(user, 'ADMIN');
    return json(await services.dashboard.tracking());
  }
  if (route === 'users' && method === 'GET') {
    requireRole(user, 'ADMIN');
    const role = request.nextUrl.searchParams.get('role') as 'ADMIN' | 'OPERATOR' | null;
    return json(await services.users.list(role ?? undefined, request.nextUrl.searchParams.get('active') === 'true'));
  }
  if (route === 'users' && method === 'POST') {
    requireRole(user, 'ADMIN');
    return json(await services.users.create(validate(createUserSchema, await bodyJson(request)), user.id));
  }
  if (path[0] === 'users' && path[1] && path[2] === 'history' && method === 'GET') {
    requireRole(user, 'ADMIN');
    return json(await services.users.history(path[1]));
  }
  if (path[0] === 'users' && path[1] && path[2] === 'reset-password' && method === 'POST') {
    requireRole(user, 'ADMIN');
    const input = validate(resetPasswordSchema, await bodyJson(request));
    await services.users.resetPassword(path[1], input.password, user.id);
    return json({ ok: true });
  }
  if (path[0] === 'users' && path[1] && path.length === 2 && method === 'PATCH') {
    requireRole(user, 'ADMIN');
    return json(await services.users.update(path[1], validate(updateUserSchema, await bodyJson(request)), user.id));
  }
  if (path[0] === 'users' && path[1] && path.length === 2 && method === 'DELETE') {
    requireRole(user, 'ADMIN');
    return json(await services.users.remove(path[1], user.id));
  }

  if (route === 'work-orders' && method === 'GET') {
    requireRole(user, 'ADMIN');
    return json(await services.workOrders.list());
  }
  if (path[0] === 'work-orders' && path[1] === 'import' && path[2] === 'preview' && method === 'POST') {
    requireRole(user, 'ADMIN');
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) throw new BadRequestException('Envie o arquivo no campo "file"');
    const maxBytes = Number(process.env.UPLOAD_MAX_MB ?? 10) * 1024 * 1024;
    if (file.size > maxBytes) throw new HttpException('Arquivo excede o limite de tamanho permitido', 413);
    return json(await services.workOrders.preview({ originalname: file.name, buffer: Buffer.from(await file.arrayBuffer()) }, user.id));
  }
  if (path[0] === 'work-orders' && path[1] === 'import' && path[2] && path[3] === 'errors.csv' && method === 'GET') {
    requireRole(user, 'ADMIN');
    const csv = await services.workOrders.errorsCsv(path[2]);
    return new NextResponse(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="erros-importacao.csv"' } });
  }
  if (path[0] === 'work-orders' && path[1] === 'import' && path[2] && path[3] === 'confirm' && method === 'POST') {
    requireRole(user, 'ADMIN');
    const input = validate(confirmImportSchema, await bodyJson(request));
    return json(await services.workOrders.confirm(path[2], user.id, { ...input, importValidOnly: input.importValidOnly ?? false }));
  }
  if (path[0] === 'work-orders' && path[1] === 'import' && path[2] && path.length === 3 && method === 'DELETE') {
    requireRole(user, 'ADMIN');
    await services.workOrders.discard(path[2], user.id);
    return json({ ok: true });
  }
  if (path[0] === 'work-orders' && path[1] && path.length === 2 && method === 'GET') {
    requireRole(user, 'ADMIN');
    return json(await services.workOrders.detail(path[1]));
  }
  if (path[0] === 'work-orders' && path[1] && path[2] === 'close' && path.length === 3 && method === 'POST') {
    requireRole(user, 'ADMIN');
    const input = validate(closeWorkOrderSchema, await bodyJson(request));
    return json(await services.workOrders.close(path[1], input.reason, user.id));
  }

  if (route === 'assignments/preview' && method === 'POST') {
    requireRole(user, 'ADMIN');
    const input = validate(distributionSchema, await bodyJson(request));
    return json(await services.assignments.preview(input.workOrderId, input.selections));
  }
  if (route === 'assignments/confirm' && method === 'POST') {
    requireRole(user, 'ADMIN');
    const input = validate(distributionSchema, await bodyJson(request));
    return json(await services.assignments.confirm(input.workOrderId, input.selections, user.id));
  }
  if (route === 'assignments/reassign' && method === 'POST') {
    requireRole(user, 'ADMIN');
    const input = validate(reassignSchema, await bodyJson(request));
    return json(await services.assignments.reassign(input.workOrderVehicleId, input.toOperatorId, input.reason, user.id));
  }

  if (route === 'occurrences' && method === 'GET') {
    requireRole(user, 'ADMIN');
    const status = request.nextUrl.searchParams.get('status') as 'OPEN' | 'RESOLVED' | null;
    return json(await services.occurrences.list(status ?? undefined, request.nextUrl.searchParams.get('q') ?? undefined));
  }
  if (path[0] === 'occurrences' && path[1] && path[2] === 'note' && method === 'POST') {
    requireRole(user, 'ADMIN');
    const input = validate(noteSchema, await bodyJson(request));
    return json(await services.occurrences.addNote(path[1], input.note, user.id));
  }
  if (path[0] === 'occurrences' && path[1] && path[2] === 'resolve' && method === 'POST') {
    requireRole(user, 'ADMIN');
    return json(await services.occurrences.resolve(path[1], validate(resolveOccurrenceSchema, await bodyJson(request)), user.id));
  }
  if (path[0] === 'work-order-vehicles' && path[1] && path[2] === 'location' && method === 'POST') {
    requireRole(user, 'ADMIN');
    const input = validate(changeLocationSchema, await bodyJson(request));
    return json(await services.occurrences.changeLocation(path[1], input.newLocation, input.reason, user.id));
  }

  if (route === 'history' && method === 'GET') {
    requireRole(user, 'ADMIN');
    return json(await services.history.search(Object.fromEntries(request.nextUrl.searchParams.entries())));
  }
  if (route === 'reports/operators' && method === 'GET') {
    requireRole(user, 'ADMIN');
    return json(await services.reports.operators(Object.fromEntries(request.nextUrl.searchParams.entries())));
  }
  if (route === 'reports/general' && method === 'GET') {
    requireRole(user, 'ADMIN');
    return json(await services.reports.general(Object.fromEntries(request.nextUrl.searchParams.entries())));
  }
  if (route === 'reports/export' && method === 'GET') {
    requireRole(user, 'ADMIN');
    const query = Object.fromEntries(request.nextUrl.searchParams.entries());
    const table = query.report === 'daily-vehicles'
      ? await services.reports.dailyVehiclesTable(query.day ?? '', query.mode ?? 'all')
      : query.report === 'general' ? await services.reports.generalTable(query) : await services.reports.operatorsTable(query);
    const output = await render(table, query.format ?? 'csv');
    const filename = query.report === 'daily-vehicles' ? `chassis-${query.mode ?? 'all'}-${query.day}.${output.ext}` : `relatorio-${query.report ?? 'operadores'}.${output.ext}`;
    return new NextResponse(output.buffer, { headers: {
      'Content-Type': output.mime,
      'Content-Disposition': `attachment; filename="${filename}"`,
    } });
  }

  if (route === 'settings/location-rules' && method === 'GET') {
    requireRole(user, 'ADMIN');
    return json(await services.prisma.locationRule.findMany({ orderBy: { priority: 'asc' } }));
  }
  if (route === 'settings/location-rules' && method === 'PUT') {
    requireRole(user, 'ADMIN');
    const input = validate(locationRulesSchema, await bodyJson(request));
    const before = await services.prisma.locationRule.findMany();
    await services.prisma.$transaction([
      services.prisma.locationRule.deleteMany(),
      services.prisma.locationRule.createMany({ data: input.rules }),
    ]);
    await services.audit.log({ userId: user.id, action: 'LOCATION_RULES_REPLACE', entity: 'LocationRule', previousData: before, newData: input.rules });
    return json(await services.prisma.locationRule.findMany({ orderBy: { priority: 'asc' } }));
  }

  throw new NotFoundException('Rota nao encontrada');
}

async function handler(request: NextRequest) {
  try {
    return await dispatch(request);
  } catch (error: any) {
    const prismaErrorCode = error?.code ?? error?.errorCode;
    if (error instanceof HttpException) {
      const response = error.getResponse();
      const body = typeof response === 'string' ? { message: response } : response;
      return NextResponse.json({ statusCode: error.getStatus(), ...body }, { status: error.getStatus() });
    }
    if (prismaErrorCode === 'P2002') {
      return NextResponse.json({ statusCode: 409, message: 'Registro duplicado (restricao de unicidade).' }, { status: 409 });
    }
    if (prismaErrorCode === 'P2021' || prismaErrorCode === 'P2022') {
      return NextResponse.json({ statusCode: 503, message: 'O banco precisa receber a atualização do sistema. Aplique as migrations pendentes e reinicie o servidor.' }, { status: 503 });
    }
    if (['P1001', 'P1002', 'P1008', 'P1017', 'P2024'].includes(prismaErrorCode) || error?.name === 'PrismaClientInitializationError') {
      const urlHost = (value?: string) => { try { return value ? new URL(value).host : null; } catch { return value ? 'invalid-url' : null; } };
      console.error('Database unavailable', { name: error?.name, code: prismaErrorCode, message: String(error?.message ?? '').split('\n')[0], keys: Object.getOwnPropertyNames(error), pooledHost: urlHost(process.env.DATABASE_URL_POOLED), directHost: urlHost(process.env.DATABASE_URL_DIRECT), stack: String(error?.stack ?? '').split('\n').slice(0, 5) });
      return NextResponse.json({ statusCode: 503, message: 'Banco de dados temporariamente indisponivel. Tente novamente em instantes.' }, { status: 503, headers: { 'Retry-After': '2' } });
    }
    console.error('Next API error', error);
    return NextResponse.json({ statusCode: 500, message: 'Erro interno. Tente novamente.' }, { status: 500 });
  }
}

export const GET = handler;
export const POST = handler;
export const PATCH = handler;
export const PUT = handler;
export const DELETE = handler;
