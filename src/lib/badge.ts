import type { Badge, DiskState, HitAnalysis, Preset } from './types';

export interface FilterContext {
  /** null = 판단 불가(필터 정보 없음), true/false = 일치/불일치 */
  setMatch: boolean | null;
  mainMatch: boolean | null;
}

export function filterContext(disk: DiskState, preset: Preset): FilterContext {
  const setMatch =
    preset.setIds.length > 0 && disk.setId ? preset.setIds.includes(disk.setId) : null;
  const goals = preset.slotMainGoals[disk.slot] ?? [];
  const mainMatch = goals.length > 0 ? goals.includes(disk.mainStat) : null;
  return { setMatch, mainMatch };
}

const round4 = (v: number) => Math.round(v * 10000) / 10000;

export function assess(disk: DiskState, preset: Preset, analysis: HitAnalysis, filter?: FilterContext): Badge {
  const f = filter ?? filterContext(disk, preset);
  const reasons: string[] = [];
  const failedSet = f.setMatch === false;
  const failedMain = f.mainMatch === false;
  const filterFailed = failedSet && failedMain ? 'both' : failedSet ? 'set' : failedMain ? 'main' : null;

  if (failedSet) reasons.push('권장 세트와 일치하지 않습니다(1차 필터 불일치).');
  if (failedMain) reasons.push('슬롯 권장 주옵션과 일치하지 않습니다(1차 필터 불일치).');

  const p = round4(analysis.successProb);
  const probabilityText = `${(p * 100).toFixed(1)}% (추정)`;

  if (filterFailed) {
    return {
      id: 'discard',
      title: '즉시 폐기 (갈갈이)',
      tone: 'dead',
      probabilityText: '필터 불일치',
      verdictText: '즉시 폐기 (갈갈이)',
      reasons,
      filterFailed,
    };
  }

  if (analysis.hits >= analysis.target) {
    return {
      id: 'achieved',
      title: '목표 달성 완료 (실전 투입 OK)',
      tone: 'ok',
      probabilityText: '— (달성)',
      verdictText: '목표 달성 완료 (실전 투입 OK)',
      reasons: [`현재 ${analysis.hits}명중 / 목표 ${analysis.target}명중을 이미 달성했습니다.`, ...reasons],
      filterFailed: null,
    };
  }

  if (analysis.eventsLeft === 0) {
    reasons.push('남은 강화 기회가 없고 목표에 미달했습니다.');
    return {
      id: 'discard',
      title: '즉시 폐기 (갈갈이)',
      tone: 'dead',
      probabilityText: '남은 기회 없음',
      verdictText: '즉시 폐기 (갈갈이)',
      reasons,
      filterFailed: null,
    };
  }

  if (p >= 0.4) {
    reasons.push(`목표 달성 확률 ${probabilityText} — 40% 이상 구간(추정).`);
    return {
      id: 'strong',
      title: '강화 강력 추천',
      tone: 'good',
      probabilityText,
      verdictText: '강화 강력 추천',
      reasons,
      filterFailed: null,
    };
  }
  if (p >= 0.15) {
    reasons.push(`목표 달성 확률 ${probabilityText} — 15% 이상 40% 미만 구간(추정).`);
    return {
      id: 'possible',
      title: '도전 가능 (기댓값 보통)',
      tone: 'warn',
      probabilityText,
      verdictText: '도전 가능 (기댓값 보통)',
      reasons,
      filterFailed: null,
    };
  }
  if (p > 0) {
    reasons.push(`목표 달성 확률 ${probabilityText} — 15% 미만 구간(추정).`);
    return {
      id: 'discouraged',
      title: '강화 비추천 / 임시 착용용',
      tone: 'bad',
      probabilityText,
      verdictText: '강화 비추천 / 임시 착용용',
      reasons,
      filterFailed: null,
    };
  }

  reasons.push('목표 달성 확률이 0%입니다(구조적으로 도달 불가).');
  return {
    id: 'discard',
    title: '즉시 폐기 (갈갈이)',
    tone: 'dead',
    probabilityText,
    verdictText: '즉시 폐기 (갈갈이)',
    reasons,
    filterFailed: null,
  };
}

export const BADGE_LABEL: Record<string, string> = {
  achieved: '목표 달성 완료',
  strong: '강화 강력 추천',
  possible: '도전 가능',
  discouraged: '강화 비추천',
  discard: '즉시 폐기',
};
