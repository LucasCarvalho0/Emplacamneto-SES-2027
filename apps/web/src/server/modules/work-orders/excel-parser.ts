import * as XLSX from 'xlsx';
import { normalizePlate, normalizeVin, type Category, type ParsedRow } from '@sese/shared';

export type Field = 'qty' | 'vin' | 'plate' | 'location' | 'model' | 'color' | 'client' | 'keyRemoval' | 'document' | 'keysQty';

/** Mapeamento de cabeçalhos (normalizados: sem acento, maiúsculo, só letras/números). */
export const HEADER_ALIASES: Record<Field, string[]> = {
  qty: ['QTD', 'QUANTIDADE', 'ITEM', 'N'],
  vin: ['VIN', 'CHASSI', 'CHASSIS'],
  plate: ['PLACA'],
  location: ['VAGA', 'LOCALIZACAO', 'LOCAL'],
  model: ['MODELO'],
  color: ['COR'],
  client: ['CLIENTE'],
  keyRemoval: ['RETIRARCHAVE', 'RETIRACHAVE'],
  document: ['DOCUMENTO', 'DOC'],
  keysQty: ['QUANTIDADEDECHAVESNOVEICULO', 'QUANTIDADEDECHAVES', 'QTDCHAVES', 'CHAVES', 'QTDDECHAVES'],
};

export const normHeader = (s: unknown) =>
  String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export interface SheetReport { sheet: string; category: Category | null; headerRow: number | null; rows: number; emptyRows: number; note?: string }
export interface ParseResult { rows: ParsedRow[]; sheets: SheetReport[]; unknownHeaders: Array<{ sheet: string; header: string }> }

export function detectCategory(sheetName: string): Category | null {
  const n = normHeader(sheetName);
  if (n.includes('TAG') && (n.includes('SEMPARAR') || n.includes('QRCODE'))) return 'TAG_SEM_PARAR_QR_CODE';
  if (n.includes('NAORETIRA')) return 'NAO_RETIRA_CHAVE'; // checar ANTES: "NÃO RETIRA CHAVE" contém "RETIRA CHAVE"
  if (n.includes('RETIRACHAVE') || n === 'RETIRA') return 'RETIRA_CHAVE';
  return null;
}

export function assertExcelFile(fileName: string, buf: Buffer) {
  if (!/\.(xlsx|xlsb)$/i.test(fileName)) throw new Error('Formato não suportado. Envie .xlsx ou .xlsb');
  // XLSX e XLSB são contêineres ZIP ("PK\x03\x04")
  if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) throw new Error('Arquivo inválido ou corrompido (não é um XLSX/XLSB)');
}

export function parseWorkbook(buf: Buffer): ParseResult {
  const wb = XLSX.read(buf, { type: 'buffer', cellDates: false, cellFormula: false });
  const rows: ParsedRow[] = [];
  const sheets: SheetReport[] = [];
  const unknownHeaders: ParseResult['unknownHeaders'] = [];

  for (const sheetName of wb.SheetNames) {
    const category = detectCategory(sheetName);
    const report: SheetReport = { sheet: sheetName, category, headerRow: null, rows: 0, emptyRows: 0 };
    sheets.push(report);
    if (!category) { report.note = 'Aba não reconhecida (esperado: RETIRA CHAVE / NÃO RETIRA CHAVE / TAG SEM PARAR + QR CODE). Ignorada.'; continue; }

    const grid = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheetName], { header: 1, raw: false, defval: '', blankrows: true });
    // Localiza a linha de cabeçalho nas primeiras 15 linhas: a que contém coluna de chassi.
    let headerIdx = -1;
    for (let i = 0; i < Math.min(grid.length, 15); i++) {
      if (grid[i].some((c) => HEADER_ALIASES.vin.includes(normHeader(c)))) { headerIdx = i; break; }
    }
    if (headerIdx < 0) { report.note = 'Cabeçalho com coluna de chassi (VIN/CHASSI) não encontrado.'; continue; }
    report.headerRow = headerIdx + 1;

    const headers = grid[headerIdx].map((h) => String(h ?? '').trim());
    const colOf: Partial<Record<Field, number>> = {};
    headers.forEach((h, idx) => {
      const n = normHeader(h);
      if (!n) return;
      const f = (Object.keys(HEADER_ALIASES) as Field[]).find((k) => HEADER_ALIASES[k].includes(n));
      if (f && colOf[f] === undefined) colOf[f] = idx;
      else if (!f) unknownHeaders.push({ sheet: sheetName, header: h });
    });
    const cell = (r: unknown[], f: Field) => (colOf[f] === undefined ? '' : String(r[colOf[f]!] ?? '').trim());

    for (let i = headerIdx + 1; i < grid.length; i++) {
      const r = grid[i];
      if (r.every((c) => String(c ?? '').trim() === '')) { report.emptyRows++; continue; }
      const kq = cell(r, 'keysQty');
      const raw: Record<string, unknown> = {};
      headers.forEach((h, idx) => { if (h) raw[h] = r[idx] ?? ''; });
      rows.push({
        sheet: sheetName, rowNumber: i + 1, category,
        vin: normalizeVin(cell(r, 'vin')),
        plate: normalizePlate(cell(r, 'plate')),
        location: cell(r, 'location').toUpperCase().replace(/\s+/g, ''),
        model: cell(r, 'model'), color: cell(r, 'color'), client: cell(r, 'client'), document: cell(r, 'document'),
        keyRemovalRaw: cell(r, 'keyRemoval'),
        keysQty: /^\d+$/.test(kq) ? parseInt(kq, 10) : null,
        raw,
      });
      report.rows++;
    }
  }
  return { rows, sheets, unknownHeaders };
}
