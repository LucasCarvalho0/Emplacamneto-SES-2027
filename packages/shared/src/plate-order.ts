export interface PlateLike { plate: string }
export interface OperatorVehicleOrder extends PlateLike { workOrderCode: string; sequence: number }

/** Natural alphabetical order for the plate lists shown to operators. */
export function comparePlatesAlphabetically(a: PlateLike, b: PlateLike): number {
  return a.plate.localeCompare(b.plate, 'pt-BR', { numeric: true, sensitivity: 'base' });
}

export function compareOperatorVehicleOrder(a: OperatorVehicleOrder, b: OperatorVehicleOrder): number {
  return a.workOrderCode.localeCompare(b.workOrderCode, 'pt-BR', { numeric: true, sensitivity: 'base' })
    || comparePlatesAlphabetically(a, b)
    || a.sequence - b.sequence;
}
