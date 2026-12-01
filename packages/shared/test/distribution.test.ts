import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distributeBalanced } from '../src/index';

test('40 veículos / 3 operadores => 14, 13, 13', () => {
  const items = Array.from({ length: 40 }, (_, i) => i);
  const r = distributeBalanced(items, ['c', 'a', 'b']);
  assert.deepEqual(r.map((x) => x.items.length), [14, 13, 13]);
  assert.equal(r[0].operatorId, 'a');
});

test('blocos contíguos, sem duplicar nem perder itens', () => {
  const items = Array.from({ length: 11 }, (_, i) => i);
  const r = distributeBalanced(items, ['a', 'b', 'c', 'd']);
  assert.deepEqual(r.flatMap((x) => x.items), items);
  const sizes = r.map((x) => x.items.length);
  assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
});

test('menos veículos que operadores', () => {
  const r = distributeBalanced([1, 2], ['a', 'b', 'c']);
  assert.deepEqual(r.map((x) => x.items.length), [1, 1, 0]);
});

test('sem operadores => erro', () => {
  assert.throws(() => distributeBalanced([1], []));
});
