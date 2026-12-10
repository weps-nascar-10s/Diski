import { BADGE_LABEL } from './badge';
import type { BadgeId, RecordOutcome, UpgradeRecord } from './types';

export const OUTCOME_LABEL: Record<RecordOutcome, string> = {
  keep: '유지',
  discard: '폐기',
};

export const BADGE_ORDER: BadgeId[] = ['achieved', 'strong', 'possible', 'discouraged', 'discard'];

export function outcomeLabel(outcome: RecordOutcome | undefined): string {
  return outcome ? OUTCOME_LABEL[outcome] : '미기록';
}

/**
 * 추천 판정이 실제 결과와 맞았는지.
 * - achieved/strong = 유지 추천
 * - discouraged/discard = 폐기 추천
 * - possible = 방향성 없는 보류 판정이므로 정확도에서 제외(null)
 * - actualOutcome이 없으면 비교하지 않는다(null)
 */
export function recommendationCorrect(record: UpgradeRecord): boolean | null {
  if (!record.actualOutcome) return null;
  if (record.badge === 'achieved' || record.badge === 'strong') return record.actualOutcome === 'keep';
  if (record.badge === 'discouraged' || record.badge === 'discard') return record.actualOutcome === 'discard';
  return null;
}

export interface OutcomeCounts {
  recorded: number;
  keep: number;
  discard: number;
  unrecorded: number;
}

export function outcomeCounts(records: UpgradeRecord[]): OutcomeCounts {
  let keep = 0;
  let discard = 0;
  for (const r of records) {
    if (r.actualOutcome === 'keep') keep += 1;
    else if (r.actualOutcome === 'discard') discard += 1;
  }
  return { recorded: keep + discard, keep, discard, unrecorded: records.length - keep - discard };
}

export interface AccuracySummary {
  /** 실제 결과가 기록된 건수 */
  recorded: number;
  /** 방향성 판정(유지/폐기 추천)이 있는 건수 */
  directional: number;
  correct: number;
  wrong: number;
  /** possible 보류 판정으로 정확도에서 제외된 실제 결과 기록 수 */
  neutral: number;
  /** 방향성 판정이 없으면 null — 0%로 표시하지 않는다. */
  accuracy: number | null;
  unrecorded: number;
}

export function recommendationAccuracy(records: UpgradeRecord[]): AccuracySummary {
  let recorded = 0;
  let directional = 0;
  let correct = 0;
  let neutral = 0;
  for (const r of records) {
    if (!r.actualOutcome) continue;
    recorded += 1;
    const hit = recommendationCorrect(r);
    if (hit == null) {
      neutral += 1;
      continue;
    }
    directional += 1;
    if (hit) correct += 1;
  }
  return {
    recorded,
    directional,
    correct,
    wrong: directional - correct,
    neutral,
    accuracy: directional > 0 ? correct / directional : null,
    unrecorded: records.length - recorded,
  };
}

export interface StrongSuccessSummary {
  /** 강력 추천 전체 건수 */
  total: number;
  /** 실제 결과가 기록된 강력 추천 건수 */
  recorded: number;
  kept: number;
  discarded: number;
  /** 기록이 없으면 null — 임의의 성공률을 만들지 않는다. */
  successRate: number | null;
  unrecorded: number;
}

export function strongRecommendationSuccess(records: UpgradeRecord[]): StrongSuccessSummary {
  const strong = records.filter((r) => r.badge === 'strong');
  const recorded = strong.filter((r) => !!r.actualOutcome);
  const kept = recorded.filter((r) => r.actualOutcome === 'keep').length;
  return {
    total: strong.length,
    recorded: recorded.length,
    kept,
    discarded: recorded.length - kept,
    successRate: recorded.length > 0 ? kept / recorded.length : null,
    unrecorded: strong.length - recorded.length,
  };
}

export interface RecommendationRow {
  badge: BadgeId;
  label: string;
  total: number;
  recorded: number;
  kept: number;
  discarded: number;
  /** 실제 유지 비율. 기록이 없으면 null. */
  keepRate: number | null;
  /** 방향성 판정 정확도. possible 또는 기록 없음이면 null. */
  accuracy: number | null;
}

export function recommendationRows(records: UpgradeRecord[]): RecommendationRow[] {
  return BADGE_ORDER.map((badge) => {
    const list = records.filter((r) => r.badge === badge);
    const recorded = list.filter((r) => !!r.actualOutcome);
    const kept = recorded.filter((r) => r.actualOutcome === 'keep').length;
    const directional = badge !== 'possible';
    const correct = directional ? recorded.filter((r) => recommendationCorrect(r)).length : 0;
    return {
      badge,
      label: BADGE_LABEL[badge] ?? badge,
      total: list.length,
      recorded: recorded.length,
      kept,
      discarded: recorded.length - kept,
      keepRate: recorded.length > 0 ? kept / recorded.length : null,
      accuracy: directional && recorded.length > 0 ? correct / recorded.length : null,
    };
  });
}
