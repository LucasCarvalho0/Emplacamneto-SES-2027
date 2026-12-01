import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideScan, type ScanContext } from '../src/index';

const base = (m: Partial<ScanContext['openMatches'][number]> = {}): ScanContext => ({
  operatorId: 'op1', vehicleExists: true, completedElsewhere: false,
  openMatches: [{ status: 'ASSIGNED', assignedOperatorId: 'op1', operatorHasAssignmentInWorkOrder: true, serviceOperatorId: null, secondReadDone: false, ...m }],
});

test('primeira leitura inicia o serviço', () => assert.deepEqual(decideScan(base()), { code: 'STARTED', action: 'START' }));
test('segunda leitura pede confirmação', () =>
  assert.deepEqual(decideScan(base({ status: 'IN_PROGRESS', serviceOperatorId: 'op1' })), { code: 'CONFIRM_FINISH', action: 'SECOND_READ' }));
test('segunda leitura por outro operador é bloqueada', () =>
  assert.equal(decideScan(base({ status: 'IN_PROGRESS', assignedOperatorId: 'op1', serviceOperatorId: 'op2' })).code, 'CONFLICT'));
test('veículo de outro operador', () => assert.equal(decideScan(base({ assignedOperatorId: 'op2' })).code, 'NOT_ASSIGNED_TO_YOU'));
test('veículo de outra OS', () => assert.equal(decideScan(base({ operatorHasAssignmentInWorkOrder: false })).code, 'NOT_IN_YOUR_WORK_ORDER'));
test('já concluído', () => assert.equal(decideScan(base({ status: 'COMPLETED' })).code, 'ALREADY_DONE'));
test('concluído em OS já fechada', () => {
  const c = base(); c.openMatches = []; c.completedElsewhere = true;
  assert.equal(decideScan(c).code, 'ALREADY_DONE');
});
test('não encontrado', () => {
  const c = base(); c.openMatches = []; c.vehicleExists = false;
  assert.equal(decideScan(c).code, 'NOT_FOUND');
});
test('duplicidade em OS abertas => inconsistência', () => {
  const c = base(); c.openMatches = [c.openMatches[0], c.openMatches[0]];
  assert.equal(decideScan(c).code, 'CONFLICT');
});
test('fora de vaga não permite iniciar', () => assert.equal(decideScan(base({ status: 'OUT_OF_SLOT' })).code, 'OUT_OF_SLOT'));
