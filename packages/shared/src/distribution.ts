export interface DistributionResult<T> {
  operatorId: string;
  items: T[];
}

/**
 * Divide `items` (já em ordem de rota) em blocos CONTÍGUOS entre os operadores,
 * com diferença máxima de 1 veículo. 40 / 3 => 14, 13, 13.
 * Blocos contíguos preservam a rota (cada operador cobre uma faixa de vagas).
 * Determinístico: operadores são ordenados por id.
 */
export function distributeBalanced<T>(items: T[], operatorIds: string[]): DistributionResult<T>[] {
  const ops = [...new Set(operatorIds)].sort();
  if (ops.length === 0) throw new Error('Nenhum operador selecionado');
  const base = Math.floor(items.length / ops.length);
  const extra = items.length % ops.length;
  const out: DistributionResult<T>[] = [];
  let cursor = 0;
  ops.forEach((operatorId, i) => {
    const size = base + (i < extra ? 1 : 0);
    out.push({ operatorId, items: items.slice(cursor, cursor + size) });
    cursor += size;
  });
  return out;
}
