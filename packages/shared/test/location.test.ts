import { test } from 'node:test';
import assert from 'node:assert/strict';
import { naturalCompare, sortByRoute, classifyLocation, type LocationRuleLike } from '../src/index';

const rules: LocationRuleLike[] = [
  { pattern: '^BL\\d+$', zone: 'EXTERNAL', priority: 10 },
  { pattern: '^[A-Z]\\d+$', zone: 'INTERNAL', priority: 20 },
];

test('ordenação natural: BL20 antes de BL100', () => {
  assert.ok(naturalCompare('BL20', 'BL100') < 0);
  assert.ok(naturalCompare('A2', 'A10') < 0);
  assert.equal(naturalCompare('BL10', 'BL10'), 0);
});

test('rota: pátio interno primeiro, depois externas, naturalmente ordenadas', () => {
  const locs = ['BL127', 'BL10', 'C127', 'A02', 'BL01', 'B01', 'A01', 'BL02'];
  const out = sortByRoute(locs, (l) => l, rules);
  assert.deepEqual(out, ['A01', 'A02', 'B01', 'C127', 'BL01', 'BL02', 'BL10', 'BL127']);
});

test('sem regra => UNCLASSIFIED e vai para o fim', () => {
  assert.equal(classifyLocation('ZZ-9', rules), 'UNCLASSIFIED');
  const out = sortByRoute(['ZZ-9', 'BL01', 'A01'], (l) => l, rules);
  assert.deepEqual(out, ['A01', 'BL01', 'ZZ-9']);
});

test('prioridade das regras: BL10 casa EXTERNAL antes de INTERNAL', () => {
  assert.equal(classifyLocation('BL10', rules), 'EXTERNAL');
});
