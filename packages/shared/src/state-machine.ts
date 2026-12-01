import type { VehicleStatus } from './constants';

export const TRANSITIONS: Record<VehicleStatus, VehicleStatus[]> = {
  IMPORTED: ['PENDING', 'CANCELLED', 'BLOCKED'],
  PENDING: ['ASSIGNED', 'CANCELLED', 'BLOCKED'],
  ASSIGNED: ['IN_PROGRESS', 'OUT_OF_SLOT', 'PENDING', 'CANCELLED', 'BLOCKED'],
  IN_PROGRESS: ['COMPLETED', 'BLOCKED'],
  OUT_OF_SLOT: ['ASSIGNED', 'CANCELLED', 'BLOCKED'],
  COMPLETED: [],
  CANCELLED: [],
  BLOCKED: ['PENDING', 'ASSIGNED', 'CANCELLED'],
};

export class InvalidTransitionError extends Error {
  constructor(public from: VehicleStatus, public to: VehicleStatus) {
    super(`Transição inválida: ${from} -> ${to}`);
  }
}

export function canTransition(from: VehicleStatus, to: VehicleStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertTransition(from: VehicleStatus, to: VehicleStatus): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
}
