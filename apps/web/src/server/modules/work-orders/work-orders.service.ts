import { BadRequestException, ConflictException, NotFoundException, UnprocessableEntityException } from '../../common/http-errors';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { validateImportRows, type ParsedRow, type RowIssue, type VinMode } from '@sese/shared';
import { PrismaService } from '../../common/prisma.service';
import { AuditService } from '../../common/audit.service';
import { LocationRulesService } from '../../common/location-rules.service';
import { assertExcelFile, parseWorkbook } from './excel-parser';

function chunked<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

export class WorkOrdersService {
  private readonly vinMode = (process.env.VIN_MODE === 'LOOSE' ? 'LOOSE' : 'STRICT') as VinMode;

  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly locations: LocationRulesService) {}

  private async vinsInOpenWorkOrders(vins: string[]): Promise<Set<string>> {
    if (!vins.length) return new Set();
    const rows = await this.prisma.workOrderVehicle.findMany({
      where: { vehicle: { vin: { in: vins } }, status: { notIn: ['COMPLETED', 'CANCELLED'] }, workOrder: { status: 'OPEN' } },
      select: { vehicle: { select: { vin: true } } },
    });
    return new Set(rows.map((r) => r.vehicle.vin));
  }

  private summarize(rows: ParsedRow[], valid: ParsedRow[], invalid: ParsedRow[], issues: RowIssue[]) {
    const count = (l: ParsedRow[], c: string) => l.filter((r) => r.category === c).length;
    return {
      totalRecords: rows.length,
      retiraChave: count(rows, 'RETIRA_CHAVE'),
      naoRetiraChave: count(rows, 'NAO_RETIRA_CHAVE'),
      validRecords: valid.length,
      invalidRecords: invalid.length,
      duplicateRecords: new Set(issues.filter((i) => i.code === 'VIN_DUPLICATE' || i.code === 'PLATE_DUPLICATE').map((i) => `${i.sheet}:${i.rowNumber}`)).size,
    };
  }

  async preview(file: { originalname: string; buffer: Buffer }, userId: string) {
    try { assertExcelFile(file.originalname, file.buffer); } catch (e: any) { throw new BadRequestException(e.message); }
    let parsed;
    try { parsed = parseWorkbook(file.buffer); } catch { throw new BadRequestException('Não foi possível ler a planilha. Verifique se o arquivo não está corrompido ou protegido por senha.'); }
    if (parsed.rows.length === 0) throw new UnprocessableEntityException({ message: 'Nenhum registro encontrado na planilha.', sheets: parsed.sheets });

    const open = await this.vinsInOpenWorkOrders([...new Set(parsed.rows.map((r) => r.vin).filter(Boolean))]);
    const outcome = validateImportRows(parsed.rows, { vinMode: this.vinMode, vinsInOpenWorkOrders: open });
    const stats = this.summarize(parsed.rows, outcome.validRows, outcome.invalidRows, outcome.issues);
    const fileHash = createHash('sha256').update(file.buffer).digest('hex');
    const previouslyImported = await this.prisma.importBatch.findFirst({ where: { fileHash, status: 'CONFIRMED' }, select: { workOrder: { select: { code: true } } } });

    const batch = await this.prisma.importBatch.create({
      data: {
        fileName: file.originalname.slice(0, 200), fileHash, fileBytes: file.buffer, createdById: userId,
        stats: { ...stats, sheets: parsed.sheets } as unknown as Prisma.InputJsonValue,
        parsedRows: parsed.rows as unknown as Prisma.InputJsonValue,
        issues: outcome.issues as unknown as Prisma.InputJsonValue,
        unknownHeaders: parsed.unknownHeaders as Prisma.InputJsonValue,
      },
    });
    await this.audit.log({ userId, action: 'IMPORT_PREVIEW', entity: 'ImportBatch', entityId: batch.id, newData: { fileName: file.originalname, ...stats } });
    return {
      batchId: batch.id, fileName: batch.fileName, stats, sheets: parsed.sheets, unknownHeaders: parsed.unknownHeaders,
      issues: outcome.issues.slice(0, 1000), issuesTotal: outcome.issues.length,
      alreadyImportedAs: previouslyImported?.workOrder?.code ?? null,
      sample: outcome.validRows.slice(0, 20),
    };
  }

  async errorsCsv(batchId: string): Promise<string> {
    const b = await this.prisma.importBatch.findUnique({ where: { id: batchId } });
    if (!b) throw new NotFoundException('Importação não encontrada');
    const issues = b.issues as unknown as RowIssue[];
    const esc = (v: unknown) => {
      const text = String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trimStart();
      // Prefix spreadsheet formula markers so downloaded CSVs remain inert.
      const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    return '\uFEFF' + ['aba;linha;severidade;codigo;mensagem', ...issues.map((i) => [i.sheet, i.rowNumber, i.severity, i.code, i.message].map(esc).join(';'))].join('\r\n');
  }

  async discard(batchId: string, userId: string) {
    const r = await this.prisma.importBatch.updateMany({ where: { id: batchId, status: 'PREVIEW' }, data: { status: 'DISCARDED' } });
    if (r.count === 0) throw new ConflictException('Importação não está mais em pré-visualização');
    await this.audit.log({ userId, action: 'IMPORT_DISCARD', entity: 'ImportBatch', entityId: batchId });
  }

  /** Confirmação: reavalia os dados no servidor (não confia no frontend) e grava tudo em UMA transação. */
  async confirm(batchId: string, userId: string, opts: { serviceDate?: string; importValidOnly: boolean }) {
    const batch = await this.prisma.importBatch.findUnique({ where: { id: batchId } });
    if (!batch) throw new NotFoundException('Importação não encontrada');
    if (batch.status !== 'PREVIEW') throw new ConflictException('Esta importação já foi confirmada ou descartada');

    const rows = batch.parsedRows as unknown as ParsedRow[];
    const open = await this.vinsInOpenWorkOrders([...new Set(rows.map((r) => r.vin).filter(Boolean))]);
    const outcome = validateImportRows(rows, { vinMode: this.vinMode, vinsInOpenWorkOrders: open });
    if (outcome.invalidRows.length > 0 && !opts.importValidOnly)
      throw new UnprocessableEntityException(`Existem ${outcome.invalidRows.length} registros com erro. Corrija a planilha ou confirme importar somente os válidos.`);
    if (outcome.validRows.length === 0) throw new UnprocessableEntityException('Nenhum registro válido para importar');

    const serviceDate = opts.serviceDate ? new Date(`${opts.serviceDate}T00:00:00.000Z`) : new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z');
    if (Number.isNaN(serviceDate.getTime())) throw new BadRequestException('Data do serviço inválida');
    const stats = { ...(batch.stats as object), ...this.summarize(rows, outcome.validRows, outcome.invalidRows, outcome.issues), imported: outcome.validRows.length };

    const wo = await this.prisma.critical(async (tx) => {
      const claimed = await tx.importBatch.updateMany({ where: { id: batchId, status: 'PREVIEW' }, data: { status: 'CONFIRMED', confirmedAt: new Date(), stats: stats as Prisma.InputJsonValue } });
      if (claimed.count !== 1) throw new ConflictException('Importação já confirmada por outra requisição');

      const ymd = serviceDate.toISOString().slice(0, 10).replace(/-/g, '');
      const seq = (await tx.workOrder.count({ where: { serviceDate } })) + 1;
      const order = await tx.workOrder.create({
        data: { code: `OS-${ymd}-${String(seq).padStart(3, '0')}`, sourceFileName: batch.fileName, sourceFileHash: batch.fileHash, serviceDate, importedById: userId },
      });

      const vehicleIds = new Map<string, string>();
      const vins = outcome.validRows.map((row) => row.vin);

      // Avoid one network round trip per vehicle: large spreadsheets can exceed
      // the interactive transaction timeout when each VIN is upserted serially.
      for (const batchRows of chunked(outcome.validRows, 500)) {
        await tx.vehicle.createMany({
          data: batchRows.map((row) => ({ vin: row.vin, model: row.model, color: row.color })),
          skipDuplicates: true,
        });
      }

      // Keep the previous upsert behavior by refreshing model/color in bulk.
      for (const batchRows of chunked(outcome.validRows, 500)) {
        const values = batchRows.map((row) => Prisma.sql`(${row.vin}, ${row.model}, ${row.color})`);
        await tx.$executeRaw(Prisma.sql`
          UPDATE "Vehicle" AS vehicle
          SET "model" = incoming."model",
              "color" = incoming."color",
              "updatedAt" = CURRENT_TIMESTAMP
          FROM (VALUES ${Prisma.join(values)}) AS incoming("vin", "model", "color")
          WHERE vehicle."vin" = incoming."vin"
        `);
      }

      for (const batchVins of chunked(vins, 500)) {
        const vehicles = await tx.vehicle.findMany({ where: { vin: { in: batchVins } }, select: { id: true, vin: true } });
        for (const vehicle of vehicles) vehicleIds.set(vehicle.vin, vehicle.id);
      }

      const orderVehicles = outcome.validRows.map((r, i) => ({
          workOrderId: order.id, vehicleId: vehicleIds.get(r.vin)!, plate: r.plate, client: r.client, document: r.document, keysQty: r.keysQty,
          category: r.category, originalLocation: r.location, currentLocation: r.location, status: 'PENDING' as const,
          sequence: i + 1, sourceSheet: r.sheet, sourceRow: r.rowNumber, rawData: r.raw as Prisma.InputJsonValue,
      }));
      for (const batchRows of chunked(orderVehicles, 500)) {
        await tx.workOrderVehicle.createMany({ data: batchRows });
      }
      await tx.importBatch.update({ where: { id: batchId }, data: { workOrderId: order.id } });
      await this.audit.log({ userId, action: 'IMPORT_CONFIRM', entity: 'WorkOrder', entityId: order.id, newData: { code: order.code, fileName: batch.fileName, ...stats } }, tx);
      return order;
    });
    return { workOrderId: wo.id, code: wo.code, imported: outcome.validRows.length, skipped: outcome.invalidRows.length };
  }

  async list() {
    const orders = await this.prisma.workOrder.findMany({ orderBy: { importedAt: 'desc' }, take: 100, include: { importedBy: { select: { name: true } } } });
    const groups = await this.prisma.workOrderVehicle.groupBy({ by: ['workOrderId', 'status'], _count: true, where: { workOrderId: { in: orders.map((o) => o.id) } } });
    return orders.map((o) => {
      const byStatus: Record<string, number> = {};
      groups.filter((g) => g.workOrderId === o.id).forEach((g) => (byStatus[g.status] = g._count));
      return { id: o.id, code: o.code, sourceFileName: o.sourceFileName, serviceDate: o.serviceDate, status: o.status, importedAt: o.importedAt, importedBy: o.importedBy.name, closedAt: o.closedAt, byStatus, total: Object.values(byStatus).reduce((a, b) => a + b, 0) };
    });
  }

  async detail(id: string) {
    const wo = await this.prisma.workOrder.findUnique({ where: { id }, include: { importedBy: { select: { name: true } } } });
    if (!wo) throw new NotFoundException('OS não encontrada');
    const cmp = await this.locations.comparator();
    const lines = await this.prisma.workOrderVehicle.findMany({
      where: { workOrderId: id },
      include: { vehicle: true, assignments: { where: { status: 'ACTIVE' }, include: { operatorAssignment: { include: { operator: { select: { id: true, name: true, registrationNumber: true } } } } } } },
    });
    const vehicles = lines
      .map((l) => ({ id: l.id, vin: l.vehicle.vin, plate: l.plate, model: l.vehicle.model, color: l.vehicle.color, client: l.client, category: l.category, location: l.currentLocation, status: l.status, operator: l.assignments[0]?.operatorAssignment.operator ?? null }))
      .sort((a, b) => cmp(a.location, b.location));
    return { ...wo, vehicles };
  }
}
