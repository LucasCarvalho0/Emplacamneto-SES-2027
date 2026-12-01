import type { ScanCode, VehicleStatus } from './constants';

export interface ScanContext {
  /** Linhas de OS aberta encontradas para o chassi lido. */
  openMatches: Array<{
    status: VehicleStatus;
    assignedOperatorId: string | null;
    operatorHasAssignmentInWorkOrder: boolean;
    serviceOperatorId: string | null; // quem iniciou (se IN_PROGRESS)
    secondReadDone: boolean;
  }>;
  completedElsewhere: boolean; // existe execução concluída para o chassi
  vehicleExists: boolean;
  operatorId: string;
}

export type ScanDecision =
  | { code: Exclude<ScanCode, 'FINISHED'>; action: 'NONE' | 'START' | 'SECOND_READ' };

/** Decisão pura (sem I/O). O serviço aplica o efeito dentro de transação com checagem de versão. */
export function decideScan(ctx: ScanContext): ScanDecision {
  if (ctx.openMatches.length > 1) return { code: 'CONFLICT', action: 'NONE' };
  if (ctx.openMatches.length === 0) {
    if (ctx.completedElsewhere) return { code: 'ALREADY_DONE', action: 'NONE' };
    return { code: 'NOT_FOUND', action: 'NONE' };
  }
  const m = ctx.openMatches[0];
  if (m.status === 'COMPLETED') return { code: 'ALREADY_DONE', action: 'NONE' };
  if (!m.operatorHasAssignmentInWorkOrder) return { code: 'NOT_IN_YOUR_WORK_ORDER', action: 'NONE' };
  if (m.assignedOperatorId !== ctx.operatorId) return { code: 'NOT_ASSIGNED_TO_YOU', action: 'NONE' };
  switch (m.status) {
    case 'ASSIGNED':
      return { code: 'STARTED', action: 'START' };
    case 'IN_PROGRESS':
      if (m.serviceOperatorId !== ctx.operatorId) return { code: 'CONFLICT', action: 'NONE' };
      return { code: 'CONFIRM_FINISH', action: 'SECOND_READ' };
    case 'OUT_OF_SLOT':
      return { code: 'OUT_OF_SLOT', action: 'NONE' };
    default:
      return { code: 'CONFLICT', action: 'NONE' };
  }
}
