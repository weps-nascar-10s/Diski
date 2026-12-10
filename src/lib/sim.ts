import { assess, filterContext } from './badge';
import { candidates, computeHits, eventsLeft, isLocked, maxRolls, totalRolls } from './hits';
import { analyze } from './prob';
import { computeScore } from './score';
import { percentile } from './util';
import type {
  BadgeId,
  BatchSummary,
  DiskState,
  EvaluationProfile,
  Preset,
  RunSummary,
  SimStep,
  StopRules,
  SubstatId,
} from './types';

export const MODEL_VERSION = 'sim-1.0';
export const PRNG_VERSION = 'mulberry32-1';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function splitmix32(x: number): number {
  let v = x | 0;
  v = (v + 0x9e3779b9) | 0;
  let t = v ^ (v >>> 16);
  t = Math.imul(t, 0x21f0aaad);
  t = t ^ (t >>> 15);
  t = Math.imul(t, 0x735a2d97);
  return (t ^ (t >>> 15)) >>> 0;
}

export const randomSeed = (): number => (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;

const cloneSubstats = (d: DiskState) => d.substats.map((s) => ({ ...s }));

export function resolveEvent(
  disk: DiskState,
  rng: () => number,
): { disk: DiskState; action: 'unlock' | 'roll'; substatId: SubstatId | null } {
  if (isLocked(disk)) {
    const pool = candidates(disk);
    if (pool.length === 0) return { disk, action: 'unlock', substatId: null };
    const pick = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
    return {
      disk: { ...disk, level: 3, substats: [...cloneSubstats(disk), { id: pick, rolls: 0 }] },
      action: 'unlock',
      substatId: pick,
    };
  }
  const list = cloneSubstats(disk);
  if (list.length === 0) return { disk, action: 'roll', substatId: null };
  const idx = Math.min(list.length - 1, Math.floor(rng() * list.length));
  list[idx].rolls += 1;
  return {
    disk: { ...disk, level: Math.min(15, disk.level + 3), substats: list },
    action: 'roll',
    substatId: list[idx].id,
  };
}

export interface StopEvalInput {
  hits: number;
  target: number;
  needMore: number;
  events: number;
  level: number;
  score: number;
  expectedHits: number;
  successProb: number;
  failStreak: number;
  prevScore: number;
}

export function evaluateStop(rules: StopRules, s: StopEvalInput): string | null {
  if (!rules.enabled) return null;
  if (rules.impossible && s.needMore > s.events) return 'impossible';
  if (rules.goalReached && s.hits >= s.target) return 'goalReached';
  if (rules.levelAtLeastOn && s.level >= rules.levelAtLeast) return 'levelAtLeast';
  if (rules.failStreakOn && s.failStreak >= rules.failStreak) return 'failStreak';
  if (rules.successBelowOn && s.successProb * 100 < rules.successBelow) return 'successBelow';
  if (rules.scoreDrop && s.expectedHits < s.target) return 'expectedBelowTarget';
  return null;
}

export interface RunArgs {
  disk: DiskState;
  preset: Preset;
  profile: EvaluationProfile;
  target: number;
  seed: number;
  rules: StopRules;
  trackSteps: boolean;
}

export interface RunOutcome {
  run: RunSummary;
  finalDisk: DiskState;
}

export function runOne(args: RunArgs): RunOutcome {
  const rng = mulberry32(args.seed);
  let disk: DiskState = { ...args.disk, substats: cloneSubstats(args.disk) };
  const steps: SimStep[] = [];
  let failStreak = 0;
  let stopRule: string | null = null;
  let prevScore = 0;

  const before = analyze({ disk, valid: args.preset.valid, target: args.target });
  let prev = computeScore(disk, args.preset, args.profile, before).total;
  prevScore = prev;

  let guard = 0;
  while (disk.level < 15 && guard < 10) {
    guard += 1;
    const b = analyze({ disk, valid: args.preset.valid, target: args.target });
    const scoreBefore = computeScore(disk, args.preset, args.profile, b).total;
    const hitsBefore = b.hits;
    const probBefore = b.successProb;

    const ev = resolveEvent(disk, rng);
    disk = ev.disk;

    const a = analyze({ disk, valid: args.preset.valid, target: args.target });
    const scoreAfter = computeScore(disk, args.preset, args.profile, a).total;
    const gained = a.hits > hitsBefore;
    failStreak = gained ? 0 : failStreak + 1;

    if (args.trackSteps) {
      steps.push({
        index: steps.length,
        level: disk.level,
        action: ev.action,
        substatId: ev.substatId,
        rollValue: ev.substatId ? (ev.action === 'unlock' ? 0 : null) : null,
        hitsBefore,
        hitsAfter: a.hits,
        scoreBefore,
        scoreAfter,
        probBefore,
        probAfter: a.successProb,
        stopRule: null,
      });
    }

    const rule = evaluateStop(args.rules, {
      hits: a.hits,
      target: args.target,
      needMore: a.needMore,
      events: a.eventsLeft,
      level: disk.level,
      score: scoreAfter,
      expectedHits: a.expectedHits,
      successProb: a.successProb,
      failStreak,
      prevScore: scoreBefore,
    });
    if (rule) {
      stopRule = rule;
      if (args.trackSteps) {
        steps.push({
          index: steps.length,
          level: disk.level,
          action: 'stop',
          substatId: null,
          rollValue: null,
          hitsBefore: a.hits,
          hitsAfter: a.hits,
          scoreBefore: scoreAfter,
          scoreAfter,
          probBefore: a.successProb,
          probAfter: a.successProb,
          stopRule: rule,
        });
      }
      break;
    }
    prev = scoreAfter;
    prevScore = scoreAfter;
  }

  const finalAnalysis = analyze({ disk, valid: args.preset.valid, target: args.target });
  const finalScore = computeScore(disk, args.preset, args.profile, finalAnalysis);
  const badge = assess(disk, args.preset, finalAnalysis, filterContext(disk, args.preset));

  return {
    run: {
      index: 0,
      seed: args.seed,
      steps,
      finalHits: finalAnalysis.hits,
      finalScore: finalScore.total,
      goalAchieved: finalAnalysis.hits >= args.target,
      badge: badge.id as BadgeId,
      stopRule,
    },
    finalDisk: disk,
  };
}

export interface BatchArgs extends Omit<RunArgs, 'trackSteps'> {
  repeat: number;
  sampleLimit?: number;
  onProgress?: (done: number, total: number) => void;
  shouldAbort?: () => boolean;
}

const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export async function runBatch(args: BatchArgs): Promise<BatchSummary> {
  const started = Date.now();
  const sampleLimit = args.sampleLimit ?? 50;
  const samples: RunSummary[] = [];
  const histogram = Array.from({ length: 10 }, (_, hits) => ({ hits, count: 0 }));
  const stopCounts: Record<string, number> = {};
  const rollCounts: Record<string, number> = {};
  const scores: number[] = [];
  let completed = 0;
  let aborted = false;

  for (let i = 0; i < args.repeat; i += 1) {
    if (args.shouldAbort?.()) {
      aborted = true;
      break;
    }
    const seed = splitmix32((args.seed ^ (i * 0x9e3779b1)) >>> 0);
    const out = runOne({ ...args, seed, trackSteps: i < sampleLimit });
    const r = out.run;
    histogram[Math.max(0, Math.min(9, r.finalHits))].count += 1;
    scores.push(r.finalScore);
    completed += 1;
    if (r.stopRule) stopCounts[r.stopRule] = (stopCounts[r.stopRule] ?? 0) + 1;
    for (const st of r.steps) {
      if (st.action !== 'stop' && st.substatId) {
        rollCounts[st.substatId] = (rollCounts[st.substatId] ?? 0) + 1;
      }
    }
    if (i < sampleLimit) samples.push({ ...r, index: i, seed });
    if (i % 200 === 199) {
      args.onProgress?.(completed, args.repeat);
      await yieldToUi();
    }
  }
  args.onProgress?.(completed, args.repeat);

  const sorted = [...scores].sort((a, b) => a - b);
  const goalCount = histogram.filter((h) => h.hits >= args.target).reduce((a, h) => a + h.count, 0);

  return {
    repeat: args.repeat,
    completed,
    aborted,
    seed: args.seed,
    histogram,
    goalRate: completed > 0 ? goalCount / completed : 0,
    scoreMean: completed > 0 ? scores.reduce((a, b) => a + b, 0) / completed : 0,
    scoreMedian: percentile(sorted, 50),
    scoreP10: percentile(sorted, 10),
    scoreP90: percentile(sorted, 90),
    scoreMin: sorted.length ? sorted[0] : 0,
    scoreMax: sorted.length ? sorted[sorted.length - 1] : 0,
    stopCounts,
    rollCounts,
    samples,
    modelVersion: MODEL_VERSION,
    durationMs: Date.now() - started,
  };
}

/** 시뮬레이션 시작 상태가 유효한지(레벨/롤 정합) 확인 */
export function simStateIssues(disk: DiskState): string[] {
  const issues: string[] = [];
  if (totalRolls(disk.substats) > maxRolls(disk.level, disk.initialLines)) {
    issues.push('배정된 강화 횟수가 현재 레벨의 최대치를 넘습니다.');
  }
  if (disk.substats.length !== (disk.initialLines === 4 ? 4 : disk.level >= 3 ? 4 : 3)) {
    issues.push('부옵션 줄 수가 현재 상태와 맞지 않습니다.');
  }
  if (eventsLeft(disk.level) === 0) issues.push('이미 +15입니다. 더 강화할 수 없습니다.');
  const h = computeHits(disk.substats, []);
  if (h.lines === 0) issues.push('부옵션이 없습니다.');
  return issues;
}
