import { compareYardLocations } from './location';

export interface PlateLike { plate: string }
export interface OperatorVehicleOrder extends PlateLike { workOrderCode: string; sequence: number; location?: string }

/** Natural alphabetical order for the plate lists shown to operators. */
export function comparePlatesAlphabetically(a: PlateLike, b: PlateLike): number {
  return a.plate.localeCompare(b.plate, 'pt-BR', { numeric: true, sensitivity: 'base' });
}

export function compareOperatorVehicleOrder(a: OperatorVehicleOrder, b: OperatorVehicleOrder): number {
  return a.workOrderCode.localeCompare(b.workOrderCode, 'pt-BR', { numeric: true, sensitivity: 'base' })
    || (a.location !== undefined && b.location !== undefined ? compareYardLocations(a.location, b.location) : 0)
    || comparePlatesAlphabetically(a, b)
    || a.sequence - b.sequence;
}
