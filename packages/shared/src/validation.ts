import { z } from 'zod';

/** Remove caracteres de controle/terminadores do coletor e espaços; NÃO altera caracteres válidos. */
export function normalizeVin(raw: string | null | undefined): string {
  return (raw ?? '')
    .toString()
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, '')
    .toUpperCase();
}

export type VinMode = 'STRICT' | 'LOOSE';

export function isValidVin(vin: string, mode: VinMode = 'STRICT'): boolean {
  if (mode === 'LOOSE') return /^[A-Z0-9]{11,20}$/.test(vin);
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin);
}

export function normalizePlate(raw: string | null | undefined): string {
  return (raw ?? '').toString().replace(/[\s-]/g, '').toUpperCase();
}

/** Padrão antigo (AAA1234) ou Mercosul (AAA1A23). */
export function isValidPlate(plate: string): boolean {
  return /^[A-Z]{3}\d{4}$/.test(plate) || /^[A-Z]{3}\d[A-Z]\d{2}$/.test(plate);
}

// ---------- Schemas Zod (reutilizados por API e Web) ----------
export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Informe e-mail ou matrícula').max(120),
  password: z.string().min(1, 'Informe a senha').max(200),
});

const passwordRule = z.string().min(8, 'Mínimo de 8 caracteres').max(200);

export const createUserSchema = z
  .object({
    name: z.string().trim().min(3).max(120),
    role: z.enum(['ADMIN', 'OPERATOR']),
    email: z.string().trim().toLowerCase().email().optional().or(z.literal('').transform(() => undefined)),
    registrationNumber: z.string().trim().min(1).max(30).optional().or(z.literal('').transform(() => undefined)),
    shift: z.enum(['FIRST', 'SECOND']).optional(),
    password: passwordRule,
  })
  .superRefine((v, ctx) => {
    if (v.role === 'ADMIN' && !v.email) ctx.addIssue({ code: 'custom', path: ['email'], message: 'Administrativo exige e-mail' });
    if (v.role === 'OPERATOR' && !v.registrationNumber)
      ctx.addIssue({ code: 'custom', path: ['registrationNumber'], message: 'Operador exige matrícula' });
    if (v.role === 'OPERATOR' && !v.shift)
      ctx.addIssue({ code: 'custom', path: ['shift'], message: 'Selecione o turno do operador' });
  });
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  name: z.string().trim().min(3).max(120).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  registrationNumber: z.string().trim().min(1).max(30).optional(),
  shift: z.enum(['FIRST', 'SECOND']).optional(),
  active: z.boolean().optional(),
});
export const resetPasswordSchema = z.object({ password: passwordRule });

export const distributionSchema = z.object({
  workOrderId: z.string().min(1),
  selections: z
    .array(z.object({ operatorId: z.string().min(1), category: z.enum(['RETIRA_CHAVE', 'NAO_RETIRA_CHAVE', 'TAG_SEM_PARAR_QR_CODE']), quantity: z.number().int().min(1), locations: z.array(z.string().trim().min(1).max(30)).optional() }))
    .min(1, 'Selecione ao menos um operador'),
});

export const scanSchema = z.object({
  vin: z.string().min(1).max(100),
  operationId: z.string().uuid(),
  deviceIdentifier: z.string().max(100).optional(),
});
export const confirmStartSchema = z.object({ workOrderVehicleId: z.string().min(1), operationId: z.string().uuid() });
export const completeSchema = z.object({ operationId: z.string().uuid() });
export const outOfSlotSchema = z.object({
  operationId: z.string().uuid(),
  confirmed: z.literal(true),
  note: z.string().trim().max(500).optional(),
});
export const platePreparationSchema = z.object({ status: z.enum(['FOUND', 'NOT_FOUND']) });
export const closePlatePreparationSchema = z.object({
  assignmentId: z.string().min(1),
});
export const resolveOccurrenceSchema = z.object({
  newLocation: z.string().trim().min(1).max(30).optional(),
  note: z.string().trim().max(500).optional(),
});
export const changeLocationSchema = z.object({
  newLocation: z.string().trim().min(1).max(30),
  reason: z.string().trim().min(3).max(500),
});
export const reassignSchema = z.object({
  workOrderVehicleId: z.string().min(1),
  toOperatorId: z.string().min(1),
  reason: z.string().trim().min(3).max(500),
});
export const closeServiceSchema = z.object({
  assignmentId: z.string().min(1),
  reason: z.string().trim().max(1000).optional(),
});
export const locationRulesSchema = z.object({
  rules: z.array(z.object({
    pattern: z.string().min(1).max(100).refine((p) => { try { new RegExp(p); return true; } catch { return false; } }, 'Regex inválida'),
    zone: z.enum(['INTERNAL', 'EXTERNAL']),
    priority: z.number().int().min(0).max(1000),
    description: z.string().max(200).optional(),
  })),
});
