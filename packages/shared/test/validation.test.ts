import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVin, isValidVin, isValidPlate, normalizePlate, validateImportRows, type ParsedRow } from '../src/index';

const row = (o: Partial<ParsedRow>): ParsedRow => ({
  sheet: 'RETIRA CHAVE', rowNumber: 2, category: 'RETIRA_CHAVE',
  vin: '3N1CN7AD5KL123456', plate: 'ABC1D23', location: 'A01', model: 'KICKS', color: 'PRATA',
  client: 'X', document: '', keyRemovalRaw: '', keysQty: 1, raw: {}, ...o,
});
const opts = { vinMode: 'STRICT' as const, vinsInOpenWorkOrders: new Set<string>() };

test('normalizeVin remove terminadores do coletor sem alterar caracteres válidos', () => {
  assert.equal(normalizeVin(' 3n1cn7ad5kl123456\r\n'), '3N1CN7AD5KL123456');
  assert.equal(normalizeVin('3N1\u200BCN7AD5KL123456'), '3N1CN7AD5KL123456');
});

test('validação de chassi e placa', () => {
  assert.ok(isValidVin('3N1CN7AD5KL123456'));
  assert.ok(!isValidVin('3N1CN7AD5KL12345'));
  assert.ok(!isValidVin('3N1CN7AD5KL12345O')); // O proibido
  assert.ok(isValidPlate('ABC1D23'));
  assert.ok(isValidPlate(normalizePlate('abc-1234')));
  assert.ok(!isValidPlate('AB12345'));
});

test('importação válida', () => {
  const r = validateImportRows([row({})], opts);
  assert.equal(r.validRows.length, 1);
  assert.equal(r.issues.length, 0);
});

test('chassi duplicado invalida TODAS as linhas envolvidas', () => {
  const r = validateImportRows([row({ rowNumber: 2 }), row({ rowNumber: 3, plate: 'DEF2E34' })], opts);
  assert.equal(r.validRows.length, 0);
  assert.ok(r.issues.some((i) => i.code === 'VIN_DUPLICATE'));
});

test('placa duplicada invalida as linhas', () => {
  const r = validateImportRows([row({ rowNumber: 2 }), row({ rowNumber: 3, vin: '3N1CN7AD5KL123457' })], opts);
  assert.equal(r.validRows.length, 0);
  assert.ok(r.issues.some((i) => i.code === 'PLATE_DUPLICATE'));
});

test('campos ausentes', () => {
  const r = validateImportRows([row({ vin: '' }), row({ rowNumber: 3, plate: '', vin: '3N1CN7AD5KL123457' }), row({ rowNumber: 4, location: '', vin: '3N1CN7AD5KL123458', plate: 'GHI3F45' })], opts);
  const codes = r.issues.map((i) => i.code);
  assert.ok(codes.includes('VIN_MISSING') && codes.includes('PLATE_MISSING') && codes.includes('LOCATION_MISSING'));
  assert.equal(r.validRows.length, 0);
});

test('chassi já em OS aberta e categoria inconsistente', () => {
  const r = validateImportRows(
    [row({}), row({ rowNumber: 3, vin: '3N1CN7AD5KL123457', plate: 'DEF2E34', category: 'NAO_RETIRA_CHAVE', sheet: 'NÃO RETIRA CHAVE', keyRemovalRaw: 'SIM' })],
    { ...opts, vinsInOpenWorkOrders: new Set(['3N1CN7AD5KL123456']) },
  );
  const codes = r.issues.map((i) => i.code);
  assert.ok(codes.includes('VIN_IN_OPEN_WO') && codes.includes('CATEGORY_INCONSISTENT'));
  assert.equal(r.validRows.length, 0);
});


test('detects accented NAO when it contradicts the RETIRA CHAVE sheet', () => {
  const r = validateImportRows([row({ keyRemovalRaw: 'N\u00c3O' })], opts);
  assert.ok(r.issues.some((i) => i.code === 'CATEGORY_INCONSISTENT'));
  assert.equal(r.invalidRows.length, 1);
});
