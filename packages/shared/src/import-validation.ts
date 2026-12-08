import type { Category } from './constants';
import { isValidPlate, isValidVin, type VinMode } from './validation';

export interface ParsedRow {
  sheet: string;
  rowNumber: number;
  category: Category;
  vin: string;
  plate: string;
  location: string;
  model: string;
  color: string;
  client: string;
  document: string;
  keyRemovalRaw: string;
  keysQty: number | null;
  raw: Record<string, unknown>;
}

export type IssueCode =
  | 'VIN_MISSING' | 'VIN_INVALID' | 'PLATE_MISSING' | 'PLATE_INVALID'
  | 'VIN_DUPLICATE' | 'PLATE_DUPLICATE' | 'VIN_IN_OPEN_WO'
  | 'LOCATION_MISSING' | 'CATEGORY_INCONSISTENT';

export interface RowIssue {
  sheet: string;
  rowNumber: number;
  code: IssueCode;
  message: string;
  severity: 'ERROR' | 'WARNING';
}

export interface ValidationOutcome {
  validRows: ParsedRow[];
  invalidRows: ParsedRow[];
  issues: RowIssue[];
}

const YES = new Set(['SIM', 'S', 'YES', 'Y', 'X', '1', 'TRUE', 'VERDADEIRO']);
const NO = new Set(['NAO', 'NÃO', 'N', 'NO', '0', 'FALSE', 'FALSO']);

/**
 * Valida linhas já normalizadas. NÃO corrige nada: linha com problema crítico fica fora
 * da importação. Duplicidades invalidam TODAS as linhas envolvidas (não se escolhe uma "certa").
 */
export function validateImportRows(
  rows: ParsedRow[],
  opts: { vinMode: VinMode; vinsInOpenWorkOrders: Set<string> },
): ValidationOutcome {
  const issues: RowIssue[] = [];
  const bad = new Set<ParsedRow>();
  const add = (r: ParsedRow, code: IssueCode, message: string, severity: 'ERROR' | 'WARNING' = 'ERROR') => {
    issues.push({ sheet: r.sheet, rowNumber: r.rowNumber, code, message, severity });
    if (severity === 'ERROR') bad.add(r);
  };

  const byVin = new Map<string, ParsedRow[]>();
  const byPlate = new Map<string, ParsedRow[]>();

  for (const r of rows) {
    if (!r.vin) add(r, 'VIN_MISSING', 'Chassi ausente');
    else if (!isValidVin(r.vin, opts.vinMode)) add(r, 'VIN_INVALID', `Chassi inválido: ${r.vin}`);
    else {
      byVin.set(r.vin, [...(byVin.get(r.vin) ?? []), r]);
      if (opts.vinsInOpenWorkOrders.has(r.vin)) add(r, 'VIN_IN_OPEN_WO', `Chassi ${r.vin} já está em outra OS aberta`);
    }
    if (!r.plate) add(r, 'PLATE_MISSING', 'Placa ausente');
    else if (!isValidPlate(r.plate)) add(r, 'PLATE_INVALID', `Placa inválida: ${r.plate}`);
    else byPlate.set(r.plate, [...(byPlate.get(r.plate) ?? []), r]);
    if (!r.location) add(r, 'LOCATION_MISSING', 'Vaga ausente');

    const k = r.keyRemovalRaw.trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (k) {
      const wantsRemove = YES.has(k);
      const wantsNot = NO.has(k);
      if ((r.category === 'NAO_RETIRA_CHAVE' && wantsRemove) || (r.category === 'RETIRA_CHAVE' && wantsNot) || (r.category === 'TAG_SEM_PARAR_QR_CODE' && wantsNot))
        add(r, 'CATEGORY_INCONSISTENT', `Coluna "RETIRAR CHAVE" (${r.keyRemovalRaw}) contradiz a aba ${r.sheet}`);
    }
  }
  for (const [vin, list] of byVin)
    if (list.length > 1) list.forEach((r) => add(r, 'VIN_DUPLICATE', `Chassi ${vin} repetido na OS (linhas ${list.map((x) => `${x.sheet}:${x.rowNumber}`).join(', ')})`));
  for (const [plate, list] of byPlate)
    if (list.length > 1) list.forEach((r) => add(r, 'PLATE_DUPLICATE', `Placa ${plate} repetida na OS (linhas ${list.map((x) => `${x.sheet}:${x.rowNumber}`).join(', ')})`));

  return {
    validRows: rows.filter((r) => !bad.has(r)),
    invalidRows: rows.filter((r) => bad.has(r)),
    issues,
  };
}
