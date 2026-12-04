import type { Zone } from './constants';

export interface LocationRuleLike {
  pattern: string; // regex (sem flags; aplicada em maiúsculas)
  zone: 'INTERNAL' | 'EXTERNAL';
  priority: number; // menor = avaliada primeiro
}

export function normalizeLocation(v: string | null | undefined): string {
  return (v ?? '').toString().trim().toUpperCase().replace(/\s+/g, '');
}

/** Ordenação natural: BL20 < BL100; A2 < A10. Compara blocos de texto e de número. */
export function naturalCompare(a: string, b: string): number {
  const ta = a.match(/\d+|\D+/g) ?? [];
  const tb = b.match(/\d+|\D+/g) ?? [];
  const n = Math.min(ta.length, tb.length);
  for (let i = 0; i < n; i++) {
    const x = ta[i], y = tb[i];
    const xn = /^\d/.test(x), yn = /^\d/.test(y);
    if (xn && yn) {
      const d = parseInt(x, 10) - parseInt(y, 10);
      if (d !== 0) return d;
      if (x.length !== y.length) return x.length - y.length; // 01 antes de 1
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return ta.length - tb.length;
}

/** Classifica a vaga usando SOMENTE as regras cadastradas. Sem regra => UNCLASSIFIED. */
export function classifyLocation(location: string, rules: LocationRuleLike[]): Zone {
  const loc = normalizeLocation(location);
  if (!loc) return 'UNCLASSIFIED';
  const sorted = [...rules].sort((a, b) => a.priority - b.priority);
  for (const r of sorted) {
    try {
      if (new RegExp(r.pattern).test(loc)) return r.zone;
    } catch {
      /* regra inválida é ignorada (validada no cadastro) */
    }
  }
  return 'UNCLASSIFIED';
}

const ZONE_ORDER: Record<Zone, number> = { INTERNAL: 0, EXTERNAL: 1, UNCLASSIFIED: 2 };
const YARD_PREFIX_ORDER = ['A', 'B', 'C', 'H', 'D', 'E', 'F', 'BL', 'IR', 'RA', 'RB', 'RC'] as const;
const YARD_PREFIX_RANK = new Map<string, number>(YARD_PREFIX_ORDER.map((prefix, index) => [prefix, index]));

function locationPrefix(location: string): string {
  return normalizeLocation(location).match(/^[A-Z]+/)?.[0] ?? '';
}

/** Physical yard sequence, then natural order inside each prefix. */
export function compareYardLocations(a: string, b: string): number {
  const na = normalizeLocation(a), nb = normalizeLocation(b);
  const ra = YARD_PREFIX_RANK.get(locationPrefix(na));
  const rb = YARD_PREFIX_RANK.get(locationPrefix(nb));
  if (ra !== undefined && rb !== undefined && ra !== rb) return ra - rb;
  if (ra !== undefined && rb === undefined) return -1;
  if (ra === undefined && rb !== undefined) return 1;
  return naturalCompare(na, nb);
}

/** Applies the physical Nissan yard sequence, then configured zones for other locations. */
export function makeRouteComparator(rules: LocationRuleLike[]) {
  return (a: string, b: string): number => {
    const routeOrder = compareYardLocations(a, b);
    const prefixA = YARD_PREFIX_RANK.has(locationPrefix(a));
    const prefixB = YARD_PREFIX_RANK.has(locationPrefix(b));
    if (prefixA || prefixB) return routeOrder;
    const za = ZONE_ORDER[classifyLocation(a, rules)];
    const zb = ZONE_ORDER[classifyLocation(b, rules)];
    if (za !== zb) return za - zb;
    return naturalCompare(normalizeLocation(a), normalizeLocation(b));
  };
}

export function sortByRoute<T>(items: T[], getLocation: (t: T) => string, rules: LocationRuleLike[]): T[] {
  const cmp = makeRouteComparator(rules);
  return [...items].sort((x, y) => cmp(getLocation(x), getLocation(y)));
}
