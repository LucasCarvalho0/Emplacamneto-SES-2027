import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canTransition, assertTransition } from '../src/index';

test('transições válidas', () => {
  assert.ok(canTransition('PENDING', 'ASSIGNED'));
  assert.ok(canTransition('ASSIGNED', 'IN_PROGRESS'));
  assert.ok(canTransition('IN_PROGRESS', 'COMPLETED'));
  assert.ok(canTransition('ASSIGNED', 'OUT_OF_SLOT'));
  assert.ok(canTransition('OUT_OF_SLOT', 'ASSIGNED'));
});

test('transições inválidas', () => {
  assert.ok(!canTransition('COMPLETED', 'ASSIGNED'));
  assert.ok(!canTransition('COMPLETED', 'IN_PROGRESS'));
  assert.ok(!canTransition('PENDING', 'COMPLETED'));
  assert.ok(!canTransition('OUT_OF_SLOT', 'COMPLETED'));
  assert.throws(() => assertTransition('ASSIGNED', 'COMPLETED'));
});
