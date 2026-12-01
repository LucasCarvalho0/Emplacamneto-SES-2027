import * as XLSX from 'xlsx';
import PDFDocument from 'pdfkit';

export type Cell = string | number | null;
export interface Table { title: string; columns: string[]; rows: Cell[][] }

export function toCsv(t: Table): Buffer {
  const esc = (v: Cell) => {
    const text = String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trimStart();
    const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return Buffer.from('\uFEFF' + [t.columns.map(esc).join(';'), ...t.rows.map((r) => r.map(esc).join(';'))].join('\r\n'), 'utf8');
}

export function toXlsx(t: Table): Buffer {
  const ws = XLSX.utils.aoa_to_sheet([t.columns, ...t.rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, t.title.slice(0, 31));
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

export function toPdf(t: Table): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 28 });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c)).on('end', () => resolve(Buffer.concat(chunks))).on('error', reject);
    doc.fontSize(14).text(`EMPLACAMENTO SESÉ — ${t.title}`).moveDown(0.3);
    doc.fontSize(8).fillColor('#555').text(`Gerado em ${new Date().toLocaleString('pt-BR')}`).fillColor('#000').moveDown(0.6);
    const w = (doc.page.width - 56) / t.columns.length;
    const row = (cells: Cell[], bold: boolean) => {
      const y = doc.y;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(7);
      cells.forEach((c, i) => doc.text(String(c ?? ''), 28 + i * w, y, { width: w - 4, height: 18, ellipsis: true }));
      doc.y = y + 16;
      if (doc.y > doc.page.height - 50) { doc.addPage(); doc.y = 28; }
    };
    row(t.columns, true);
    t.rows.forEach((r) => row(r, false));
    doc.end();
  });
}

export async function render(t: Table, format: string): Promise<{ buffer: Buffer; mime: string; ext: string }> {
  if (format === 'xlsx') return { buffer: toXlsx(t), mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ext: 'xlsx' };
  if (format === 'pdf') return { buffer: await toPdf(t), mime: 'application/pdf', ext: 'pdf' };
  return { buffer: toCsv(t), mime: 'text/csv; charset=utf-8', ext: 'csv' };
}
