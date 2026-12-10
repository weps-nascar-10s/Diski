import { describe, expect, it } from 'vitest';
import {
  outcomeCounts,
  recommendationAccuracy,
  recommendationCorrect,
  recommendationRows,
  strongRecommendationSuccess,
} from './recordStats';
import type { BadgeId, RecordOutcome, UpgradeRecord } from './types';

function rec(badge: BadgeId, actualOutcome?: RecordOutcome): UpgradeRecord {
  return {
    id: `${badge}-${actualOutcome ?? 'none'}`,
    name: '테스트',
    createdAt: 1,
    origin: 'manual-calc',
    presetId: 'p',
    presetName: '프리셋',
    profileId: 'prof',
    profileName: '프로필',
    setId: null,
    setName: null,
    slot: 4,
    mainStat: 'critRate',
    initialLines: 4,
    initialLevel: 0,
    initialSubstats: [],
    finalSubstats: [],
    steps: [],
    finalHits: 3,
    target: 5,
    goalAchieved: false,
    finalScore: 70,
    scoreDetail: [],
    grade: 'A',
    seed: 1,
    modelVersion: 'test',
    badge,
    actualOutcome,
    notes: '',
    tags: [],
  };
}

describe('기록 실제 결과 · 추천 정확도', () => {
  it('실제 결과가 없으면 정확도와 강력 추천 성공률을 만들지 않는다', () => {
    const records = [rec('strong'), rec('discard')];
    expect(recommendationAccuracy(records).accuracy).toBeNull();
    expect(strongRecommendationSuccess(records).successRate).toBeNull();
    expect(outcomeCounts(records)).toEqual({ recorded: 0, keep: 0, discard: 0, unrecorded: 2 });
  });

  it('유지/폐기 추천과 실제 결과를 비교하고 보류 판정은 정확도에서 제외한다', () => {
    const records = [
      rec('strong', 'keep'), // 적중
      rec('strong', 'discard'), // 빗나감
      rec('discard', 'discard'), // 적중
      rec('possible', 'keep'), // 보류 — 정확도 제외
      rec('possible'), // 미기록 — 전체 제외
    ];
    expect(recommendationCorrect(records[0])).toBe(true);
    expect(recommendationCorrect(records[1])).toBe(false);
    expect(recommendationCorrect(records[3])).toBeNull();
    const accuracy = recommendationAccuracy(records);
    expect(accuracy.recorded).toBe(4);
    expect(accuracy.directional).toBe(3);
    expect(accuracy.correct).toBe(2);
    expect(accuracy.wrong).toBe(1);
    expect(accuracy.neutral).toBe(1);
    expect(accuracy.unrecorded).toBe(1);
    expect(accuracy.accuracy).toBeCloseTo(2 / 3);
  });

  it('강력 추천의 실제 성공률은 유지 결과만 성공으로 센다', () => {
    const summary = strongRecommendationSuccess([
      rec('strong', 'keep'),
      rec('strong', 'keep'),
      rec('strong', 'discard'),
      rec('strong'),
    ]);
    expect(summary.total).toBe(4);
    expect(summary.recorded).toBe(3);
    expect(summary.kept).toBe(2);
    expect(summary.discarded).toBe(1);
    expect(summary.successRate).toBeCloseTo(2 / 3);
    expect(summary.unrecorded).toBe(1);
  });

  it('판정별 표는 기록이 없는 행의 비율을 null로 둔다', () => {
    const rows = recommendationRows([rec('strong', 'keep'), rec('discard')]);
    const strong = rows.find((r) => r.badge === 'strong');
    const discard = rows.find((r) => r.badge === 'discard');
    expect(strong).toMatchObject({ total: 1, recorded: 1, kept: 1, discarded: 0, keepRate: 1, accuracy: 1 });
    expect(discard).toMatchObject({ total: 1, recorded: 0, kept: 0, discarded: 0, keepRate: null, accuracy: null });
  });
});
