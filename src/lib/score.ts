import { SUBSTATS } from './defs';
import { computeHits, resolveTarget } from './hits';
import type {
  DiskState,
  EvaluationProfile,
  HitAnalysis,
  Preset,
  ScoreComponent,
  ScoreResult,
  StatVector,
} from './types';

const cos = (a: StatVector, b: StatVector): number => {
  const keys: (keyof StatVector)[] = ['atk', 'crit', 'anomaly', 'survival', 'composite'];
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const k of keys) {
    dot += a[k] * b[k];
    na += a[k] * a[k];
    nb += b[k] * b[k];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
};

export interface ScoreOptions {
  hits?: number;
  pSuccess?: number;
}

/**
 * 복합 점수: C1 유효 명중, C2 부옵션 가중 품질, C3 목표 능력치 적합도,
 * C4 목표 달성 가능성(추정 확률), C5 사용자 지정 점수.
 */
export function computeScore(
  disk: DiskState,
  preset: Preset,
  profile: EvaluationProfile,
  analysis: HitAnalysis,
  options: ScoreOptions = {},
): ScoreResult {
  const target = Math.max(1, analysis.target || resolveTarget(preset, disk.slot));
  const hits = options.hits != null ? options.hits : analysis.hits;
  const weights = Object.values(profile.weights).some((v) => v > 0) ? profile.weights : preset.weights;

  const c1 = Math.min(1, hits / target);

  let weighted = 0;
  let weightedValid = 0;
  const shares: StatVector = { atk: 0, crit: 0, anomaly: 0, survival: 0, composite: 0 };
  for (const entry of disk.substats) {
    const w = weights[entry.id] ?? 0;
    const value = w * (1 + entry.rolls);
    weighted += value;
    if (preset.valid.includes(entry.id)) weightedValid += value;
    const meta = SUBSTATS.find((s) => s.id === entry.id);
    if (meta) shares[meta.axis] += 1 + entry.rolls;
  }
  const c2 = weighted > 0 ? weightedValid / weighted : analysis.lines > 0 ? analysis.validLines / analysis.lines : 0;

  const shareTotal = Object.values(shares).reduce((a, b) => a + b, 0);
  const g: StatVector =
    shareTotal > 0
      ? {
          atk: shares.atk / shareTotal,
          crit: shares.crit / shareTotal,
          anomaly: shares.anomaly / shareTotal,
          survival: shares.survival / shareTotal,
          composite: shares.composite / shareTotal,
        }
      : { atk: 0, crit: 0, anomaly: 0, survival: 0, composite: 0 };
  const targetVector = profile.statVector;
  const hasTargetVector = Object.values(targetVector).some((v) => v > 0);
  const c3 = hasTargetVector ? Math.max(0, cos(g, targetVector)) : 0;

  const pSuccess = options.pSuccess != null ? options.pSuccess : analysis.successProb;
  const c4 = analysis.eventsLeft === 0 || hits >= target ? (hits >= target ? 1 : 0) : pSuccess;
  const c5 = profile.customScore > 0 ? Math.min(1, profile.customScore / 100) : 0;

  const raw: { key: string; label: string; value: number; ratio: number; detail: string; confidence: 'confirmed' | 'estimated' }[] = [
    {
      key: 'hits',
      label: '유효 명중',
      value: c1,
      ratio: profile.components.hits,
      detail: `${hits} / 목표 ${target}`,
      confidence: 'confirmed',
    },
    {
      key: 'weightQuality',
      label: '부옵션 가중 품질',
      value: c2,
      ratio: profile.components.weightQuality,
      detail: weighted > 0 ? '가중치 기준 유효 비율' : '가중치 0 → 줄 수 비율로 대체',
      confidence: 'confirmed',
    },
    {
      key: 'statFit',
      label: '목표 능력치 적합도',
      value: c3,
      ratio: profile.components.statFit,
      detail: hasTargetVector ? '디스크 능력치 축 배분 vs 프로필 목표 벡터' : '프로필 목표 벡터가 비어 있음',
      confidence: 'estimated',
    },
    {
      key: 'goalProbability',
      label: '달성 가능성',
      value: c4,
      ratio: profile.components.goalProbability,
      detail: '확정 진행률이 아닌 추정 확률(진행 중일 때)',
      confidence: 'estimated',
    },
    {
      key: 'custom',
      label: '사용자 지정 점수',
      value: c5,
      ratio: profile.components.custom,
      detail: profile.customScore > 0 ? `${profile.customScore} / 100` : '미설정 → 반영 제외',
      confidence: 'confirmed',
    },
  ];

  const active = raw.filter((c) => c.ratio > 0 && !(c.key === 'custom' && profile.customScore <= 0));
  const ratioSum = active.reduce((a, c) => a + c.ratio, 0);
  const total = ratioSum > 0 ? Math.min(100, Math.max(0, (100 * active.reduce((a, c) => a + c.ratio * c.value, 0)) / ratioSum)) : 0;
  const components: ScoreComponent[] = raw.map((c) => ({
    key: c.key,
    label: c.label,
    value: Math.round(c.value * 1000) / 10,
    ratio: c.ratio,
    detail: c.detail,
    confidence: c.confidence,
  }));

  const bands = [...profile.gradeBands].sort((a, b) => b.min - a.min);
  const grade = bands.length ? bands.find((b) => total >= b.min)?.label ?? bands[bands.length - 1].label : '—';

  const notes: string[] = [];
  if (ratioSum <= 0) notes.push('반영 비율이 모두 0입니다 — 점수를 계산할 수 없습니다.');
  if (hits < target && analysis.eventsLeft > 0) notes.push('목표 달성 가능성(C4)은 추정 확률이며 확정 진행률이 아닙니다.');

  return { total: Math.round(total * 10) / 10, grade, components, notes };
}

export function hitProgress(disk: DiskState, preset: Preset, target?: number) {
  const t = target ?? resolveTarget(preset, disk.slot);
  const c = computeHits(disk.substats, preset.valid);
  return { ...c, target: t, ratio: Math.min(1, t > 0 ? c.hits / t : 0) };
}
