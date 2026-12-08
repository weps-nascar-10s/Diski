export function uid(prefix = ''): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}${prefix ? '-' : ''}${rand}`;
}

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** 가져오기 이름 충돌 시 "(가져옴)", "(가져옴 2)"처럼 겹치지 않는 이름을 만든다. */
export function uniqueName(base: string, exists: (name: string) => boolean): string {
  const first = `${base} (가져옴)`;
  if (!exists(first)) return first;
  for (let i = 2; i < 100; i += 1) {
    const next = `${base} (가져옴 ${i})`;
    if (!exists(next)) return next;
  }
  return `${base} (가져옴 ${Date.now()})`;
}

export function roundTo(v: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

export function toNumber(v: string | number, fallback = 0): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  const cleaned = v.replace(/[^0-9.\-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

export function sum(list: number[]): number {
  return list.reduce((a, b) => a + b, 0);
}

export function mean(list: number[]): number {
  return list.length ? sum(list) / list.length : 0;
}

export function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = clamp((p / 100) * (sorted.length - 1), 0, sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/** 윌슨 95% 신뢰구간 (소표본 비율의 한계 안내용) */
export function wilson(successes: number, n: number): { low: number; high: number } {
  if (n <= 0) return { low: 0, high: 0 };
  const z = 1.96;
  const p = successes / n;
  const denom = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return { low: Math.max(0, center - margin), high: Math.min(1, center + margin) };
}
