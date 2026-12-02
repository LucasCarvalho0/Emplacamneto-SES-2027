import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { assertExcelFile, detectCategory, parseWorkbook } from '../src/server/modules/work-orders/excel-parser';

function workbookBuffer() {
  const workbook = XLSX.utils.book_new();
  const headers = ['CHASSI', 'PLACA', 'VAGA', 'MODELO', 'COR', 'CLIENTE', 'RETIRAR CHAVE'];
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ['Relatorio de veiculos'],
    [],
    headers,
    ['3N1CN7AD5KL123456', 'abc-1234', 'A01', 'KICKS', 'PRATA', 'CLIENTE A', 'SIM'],
  ]), 'RETIRA CHAVE');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    headers,
    ['3N1CN7AD5KL123457', 'DEF1A23', 'A02', 'KICKS', 'BRANCO', 'CLIENTE B', 'NAO'],
  ]), 'NAO RETIRA CHAVE');
  return Buffer.from(XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }));
}

test('recognizes both key-removal categories, including accented sheet names', () => {
  assert.equal(detectCategory('RETIRA CHAVE'), 'RETIRA_CHAVE');
  assert.equal(detectCategory('NÃO RETIRA CHAVE'), 'NAO_RETIRA_CHAVE');
});

test('reads headers below a title row and separates vehicles by worksheet category', () => {
  const buffer = workbookBuffer();
  assert.doesNotThrow(() => assertExcelFile('ordens.xlsx', buffer));

  const result = parseWorkbook(buffer);
  assert.equal(result.rows.length, 2);
  assert.deepEqual(result.rows.map((row) => row.category), ['RETIRA_CHAVE', 'NAO_RETIRA_CHAVE']);
  assert.deepEqual(result.rows.map((row) => row.plate), ['ABC1234', 'DEF1A23']);
  assert.deepEqual(result.sheets.map((sheet) => sheet.headerRow), [3, 1]);
});
