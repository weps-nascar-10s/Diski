import { analyze } from './prob';
import { computeScore } from './score';
import { resolveTarget } from './hits';
import type {
  BreakEven,
  DiskState,
  EvaluationProfile,
  HitAnalysis,
  PlannerResult,
  Preset,
  StopPoint,
} from './types';

function breakEvenFor(
  disk: DiskState,
  preset: Preset,
  profile: EvaluationProfile,
  analysis: HitAnalysis,
  target: number,
): BreakEven {
  const vNow = computeScore(disk, preset, profile, analysis).total;
  const vOk = computeScore(disk, preset, profile, analysis, { hits: target, pSuccess: 1 }).total;
  const vBad = computeScore(disk, preset, profile, analysis, { hits: analysis.hits, pSuccess: 0 }).total;
  const denom = vOk - vBad;
  const pStar = denom > 0 ? Math.min(1, Math.max(0, (vNow - vBad) / denom)) : null;
  const p = analysis.successProb;
  const verdict = pStar == null ? 'stop' : p >= pStar ? 'continue' : 'stop';
  const gap = pStar == null ? 0 : p - pStar;
  const note =
    pStar == null
      ? '손익분기 산출 불가: 프로필상 목표 달성의 점수 이득이 없습니다(0으로 나누지 않음).'
      : verdict === 'continue'
        ? `현재 추정 달성 확률 ${(p * 100).toFixed(1)}% > 손익분기 ${(pStar * 100).toFixed(1)}% → 강화를 이어갈 근거가 있습니다.`
        : `현재 추정 달성 확률 ${(p * 100).toFixed(1)}% ≤ 손익분기 ${(pStar * 100).toFixed(1)}% → 중단/임시 착용을 검토하세요.`;
  return { vNow, vOk, vBad, pStar, p, verdict, gap, note };
}

/**
 * 목표 달성 및 강화 손익분기 플래너.
 * - 남은 이벤트로 목표 도달 가능성, 몇 번 더 빗나가면 불가능해지는지
 * - 강화 단계별 최소 필요 명중 / 판단
 * - 계속 강화 vs 중단 손익분기 확률
 * - 목표 명중 기준 변경 시 비교
 */
export function buildPlan(
  disk: DiskState,
  preset: Preset,
  profile: EvaluationProfile,
  analysis: HitAnalysis,
): PlannerResult {
  const target = analysis.target;
  const missBudget = analysis.hits >= target ? null : Math.max(0, analysis.eventsLeft - analysis.needMore);

  const stopPoints: StopPoint[] = [];
  for (let level = disk.level + 3; level <= 15; level += 3) {
    const left = Math.max(0, 5 - Math.round(level / 3));
    const minHitsNeeded = Math.max(0, target - left);
    const verdict: StopPoint['verdict'] =
      analysis.hits >= target ? 'achieved' : analysis.hits + left < target ? 'impossible' : 'keep';
    const advice =
      verdict === 'achieved'
        ? `이미 목표 달성 — +${level}까지 갈 필요 없이 중단 가능`
        : verdict === 'impossible'
          ? `이 단계에서는 최대 ${analysis.hits + left}명중 — 목표 ${target} 도달 불가(폐기 검토)`
          : `+${level} 시점에 최소 ${minHitsNeeded}명중이어야 목표 유지 · 남은 이벤트 ${left}회`;
    stopPoints.push({ level, eventsLeft: left, minHitsNeeded, pSuccess: analysis.successProb, verdict, advice });
  }

  const breakEven = breakEvenFor(disk, preset, profile, analysis, target);

  const targets = Array.from(new Set([Math.max(1, target - 1), target, Math.min(9, target + 1)])).sort((a, b) => a - b);
  const targetComparison = targets.map((t) => {
    const a = analyze({ disk, valid: preset.valid, target: t });
    const be = breakEvenFor(disk, preset, profile, a, t);
    return {
      target: t,
      successProb: a.successProb,
      pStar: be.pStar,
      verdict: be.verdict,
      achieved: a.hits >= t,
    };
  });

  const notes: string[] = [];
  if (analysis.unlockPending) notes.push('4번째 옵션 해금 이벤트 1회가 남아 있어 이번 이벤트는 롤이 아니라 해금입니다(해금 자체는 명중이 아님).');
  if (missBudget != null) notes.push(`남은 이벤트 ${analysis.eventsLeft}회 중 ${analysis.needMore}회를 명중해야 하므로, ${missBudget}회까지 빗나가도 목표 도달이 가능합니다.`);
  if (analysis.hits >= target) notes.push('이미 목표를 달성했습니다 — 손익분기보다 중단(보관/장착) 판단이 우선입니다.');
  if (preset.base.atk <= 0 || preset.base.critDmg <= 0) {
    notes.push('기본 수치(공격력·치명타 피해 등)가 비어 있으면 점수·손익분기 해석이 제한됩니다. 프리셋에서 입력할 수 있습니다.');
  }

  return { missBudget, maxReachable: analysis.maxReachable, stopPoints, breakEven, targetComparison, notes };
}

export function planFor(disk: DiskState, preset: Preset, profile: EvaluationProfile, targetOverride?: number | null) {
  const target = resolveTarget(preset, disk.slot, targetOverride);
  const analysis = analyze({ disk, valid: preset.valid, target });
  return { analysis, plan: buildPlan(disk, preset, profile, analysis) };
}
