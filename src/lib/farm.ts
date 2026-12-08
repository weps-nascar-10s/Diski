import { SUBSTAT_IDS, SLOT_MAIN_STATS } from './defs';
import { analyze } from './prob';
import { computeScore } from './score';
import { resolveEvent, mulberry32 } from './sim';
import { mean, percentile } from './util';
import type { DiskState, EvaluationProfile, MainStatId, Preset, SubstatId } from './types';

export const FARM_MODEL_VERSION = 'farm-mc@1.0';
export const FARM_CAP_DEFAULT = 200;

export interface FarmConfig {
  slot: number;
  /** 목표 주옵션. 실제 드랍에서는 이 슬롯의 허용 주옵션 중 하나가 균등하게 나온다고 가정한다. */
  mainStat: MainStatId;
  initialLines: 3 | 4;
  valid: SubstatId[];
  targetHits: number;
  /** 활성 평가 프로필의 등급 라벨. null이면 등급 조건 없음. */
  minGrade: string | null;
}

export interface FarmBucket {
  label: string;
  min: number;
  max: number;
  count: number;
  /** trials 대비 비율 */
  rate: number;
}

export interface FarmCdfPoint {
  runs: number;
  /** 해당 횟수 이내에 성공한 trial 비율 */
  probability: number;
}

export interface FarmSummary {
  trials: number;
  cap: number;
  successes: number;
  failures: number;
  successRate: number;
  averageRuns: number | null;
  medianRuns: number | null;
  p90Runs: number | null;
  minRuns: number | null;
  maxRuns: number | null;
  /** 1회 파밍(디스크 1개 강화 완료)당 성공률 */
  oneRunSuccessRate: number | null;
  /** 1회 성공률의 역수. 성공 trial 평균과 별도로 표시한다. */
  expectedRuns: number | null;
  totalDisks: number;
  distribution: FarmBucket[];
  cdf: FarmCdfPoint[];
  seed: number;
  modelVersion: string;
  durationMs: number;
  assumptions: string[];
}

export interface FarmArgs {
  config: FarmConfig;
  preset: Preset;
  profile: EvaluationProfile;
  trials: number;
  seed: number;
  cap?: number;
  onProgress?: (done: number, total: number) => void;
}

const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export function farmMaxHits(initialLines: 3 | 4): number {
  return initialLines === 4 ? 9 : 8;
}

/** 슬롯에서 가능한 주옵션 목록. */
export function farmMainStatOptions(slot: number): MainStatId[] {
  return SLOT_MAIN_STATS[slot] ?? SLOT_MAIN_STATS[1];
}

/**
 * 파밍 1회 = 디스크 1개 드랍 + +15까지 강화.
 * 주옵션과 초기 부옵션은 프로젝트에 정의된 슬롯/부옵션 목록에서 균등 추출한다고 가정한다.
 */
export function generateFarmDisk(config: FarmConfig, rng: () => number): DiskState {
  const mains = farmMainStatOptions(config.slot);
  const mainStat = mains[Math.min(mains.length - 1, Math.floor(rng() * mains.length))];
  const pool = SUBSTAT_IDS.filter((id) => id !== (mainStat as SubstatId));
  const picked: SubstatId[] = [];
  const lines = config.initialLines;
  while (picked.length < lines && pool.length > 0) {
    const idx = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
    picked.push(pool.splice(idx, 1)[0]);
  }
  return {
    slot: config.slot,
    mainStat,
    level: 0,
    initialLines: config.initialLines,
    setId: null,
    substats: picked.map((id) => ({ id, rolls: 0 })),
  };
}

/** 기존 시뮬레이션과 같은 resolveEvent 규칙으로 +15까지 강화한다. */
export function enhanceFarmDisk(disk: DiskState, rng: () => number): DiskState {
  let current = disk;
  let guard = 0;
  while (current.level < 15 && guard < 10) {
    current = resolveEvent(current, rng).disk;
    guard += 1;
  }
  return current;
}

export function gradeThreshold(profile: EvaluationProfile, label: string | null): number | null {
  if (!label) return null;
  return profile.gradeBands.find((b) => b.label === label)?.min ?? null;
}

export interface FarmMatch {
  success: boolean;
  hits: number;
  grade: string | null;
  score: number | null;
}

export function evaluateFarmDisk(
  disk: DiskState,
  config: FarmConfig,
  preset: Preset,
  profile: EvaluationProfile,
): FarmMatch {
  if (disk.mainStat !== config.mainStat) return { success: false, hits: 0, grade: null, score: null };
  const analysis = analyze({ disk, valid: config.valid, target: config.targetHits });
  let grade: string | null = null;
  let score: number | null = null;
  if (config.minGrade) {
    const result = computeScore(disk, preset, profile, analysis);
    grade = result.grade;
    score = result.total;
  }
  const threshold = gradeThreshold(profile, config.minGrade);
  const gradeOk = threshold == null || (score != null && score >= threshold);
  return {
    success: analysis.hits >= config.targetHits && gradeOk,
    hits: analysis.hits,
    grade,
    score,
  };
}

const BUCKETS: { label: string; min: number; max: number }[] = [
  { label: '1', min: 1, max: 1 },
  { label: '2–3', min: 2, max: 3 },
  { label: '4–5', min: 4, max: 5 },
  { label: '6–10', min: 6, max: 10 },
  { label: '11–20', min: 11, max: 20 },
  { label: '21–50', min: 21, max: 50 },
  { label: '51–100', min: 51, max: 100 },
  { label: '101+', min: 101, max: 200 },
];

export function farmAssumptions(config: FarmConfig, profile: EvaluationProfile): string[] {
  return [
    '파밍 1회 = 디스크 1개 드랍 후 +15까지 강화로 정의했습니다.',
    `주옵션은 ${config.slot}번 슬롯의 허용 주옵션 ${farmMainStatOptions(config.slot).length}종에서 균등 추출한다고 가정했습니다(인게임 드랍 가중치 미확인).`,
    `초기 부옵션은 주옵션과 겹치지 않는 후보에서 중복 없이 균등 추출하며, ${config.initialLines}줄로 시작한다고 가정했습니다.`,
    '강화는 기존 시뮬레이션과 동일하게 4번째 옵션 해금과 롤 배정을 균등 가정하는 확률 모델을 사용합니다.',
    `등급 조건은 활성 평가 프로필(${profile.name})의 점수·등급 구간을 사용합니다.`,
    '세트별 드랍 풀·확률 데이터가 없어 세트 일치 조건은 계산에 넣지 않았습니다.',
    '인게임 공식 드랍 확률이 아니라 프로젝트의 부옵션·강화 가정을 이용한 몬테카를로 추정입니다.',
  ];
}

/**
 * 여러 trial을 실행해 “성공까지 걸린 파밍 횟수”의 분포와 요약을 만든다.
 * 성공하지 못한 trial은 cap에서 실패로 보존하며, 성공률을 임의로 100%로 만들지 않는다.
 */
export async function runFarmSimulation(args: FarmArgs): Promise<FarmSummary> {
  const started = Date.now();
  const cap = Math.max(1, Math.floor(args.cap ?? FARM_CAP_DEFAULT));
  const trials = Math.max(1, Math.floor(args.trials));
  const rng = mulberry32(args.seed >>> 0);
  const successfulRuns: number[] = [];
  let totalDisks = 0;
  let successes = 0;

  for (let t = 0; t < trials; t += 1) {
    let hit = false;
    for (let run = 1; run <= cap; run += 1) {
      const disk = enhanceFarmDisk(generateFarmDisk(args.config, rng), rng);
      totalDisks += 1;
      if (evaluateFarmDisk(disk, args.config, args.preset, args.profile).success) {
        successfulRuns.push(run);
        successes += 1;
        hit = true;
        break;
      }
    }
    if (!hit) {
      // cap 안에 성공하지 못한 trial은 실패로 남긴다.
    }
    if (t % 25 === 24) {
      args.onProgress?.(t + 1, trials);
      await yieldToUi();
    }
  }

  const sorted = [...successfulRuns].sort((a, b) => a - b);
  const distribution = BUCKETS.filter((b) => b.min <= cap).map((b) => {
    const count = successfulRuns.filter((r) => r >= b.min && r <= Math.min(b.max, cap)).length;
    return { ...b, max: Math.min(b.max, cap), count, rate: count / trials };
  });
  const cdfPoints = Array.from(new Set([1, 2, 3, 5, 10, 20, 50, 100, cap].filter((n) => n <= cap))).sort(
    (a, b) => a - b,
  );
  const cdf = cdfPoints.map((runs) => ({
    runs,
    probability: successfulRuns.filter((r) => r <= runs).length / trials,
  }));
  const oneRunSuccessRate = totalDisks > 0 ? successes / totalDisks : null;

  return {
    trials,
    cap,
    successes,
    failures: trials - successes,
    successRate: successes / trials,
    averageRuns: successfulRuns.length ? mean(successfulRuns) : null,
    medianRuns: successfulRuns.length ? percentile(sorted, 50) : null,
    p90Runs: successfulRuns.length ? percentile(sorted, 90) : null,
    minRuns: successfulRuns.length ? sorted[0] : null,
    maxRuns: successfulRuns.length ? sorted[sorted.length - 1] : null,
    oneRunSuccessRate,
    expectedRuns: oneRunSuccessRate != null && oneRunSuccessRate > 0 ? 1 / oneRunSuccessRate : null,
    totalDisks,
    distribution,
    cdf,
    seed: args.seed,
    modelVersion: FARM_MODEL_VERSION,
    durationMs: Date.now() - started,
    assumptions: farmAssumptions(args.config, args.profile),
  };
}
