import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareOperatorVehicleOrder, comparePlatesAlphabetically } from '../src/index';

test('orders operator plates alphabetically with natural numeric comparison', () => {
  const vehicles = [
    { plate: 'DEF10G20' },
    { plate: 'ABC2D34' },
    { plate: 'ABC10D34' },
    { plate: 'ABC1D34' },
  ];

  assert.deepEqual(vehicles.sort(comparePlatesAlphabetically).map((vehicle) => vehicle.plate), [
    'ABC1D34', 'ABC2D34', 'ABC10D34', 'DEF10G20',
  ]);
});

test('groups operator vehicles by work order, then plate alphabetically', () => {
  const vehicles = [
    { workOrderCode: 'OS-10', plate: 'AAA1A23', sequence: 1 },
    { workOrderCode: 'OS-9', plate: 'ZZZ1A23', sequence: 2 },
    { workOrderCode: 'OS-9', plate: 'ABC1A23', sequence: 3 },
  ];

  assert.deepEqual(vehicles.sort(compareOperatorVehicleOrder).map(({ workOrderCode, plate }) => [workOrderCode, plate]), [
    ['OS-9', 'ABC1A23'], ['OS-9', 'ZZZ1A23'], ['OS-10', 'AAA1A23'],
  ]);
});
