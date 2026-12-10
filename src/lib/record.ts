import type {
  Badge,
  DiscSet,
  DiskSnapshotStep,
  DiskState,
  EvaluationProfile,
  HitAnalysis,
  Preset,
  RecordOutcome,
  ScoreResult,
  SimStep,
  UpgradeRecord,
} from './types';
import { uid } from './util';

export interface RecordArgs {
  name: string;
  notes: string;
  tags: string[];
  origin: 'manual-calc' | 'sim';
  initialDisk: DiskState;
  finalDisk: DiskState;
  steps: SimStep[];
  history?: DiskSnapshotStep[];
  preset: Preset;
  profile: EvaluationProfile;
  set: DiscSet | undefined;
  analysis: HitAnalysis;
  score: ScoreResult;
  badge: Badge;
  seed: number;
  modelVersion: string;
  actualOutcome?: RecordOutcome;
}

/** 저장 버튼을 눌렀을 때만 호출된다. 모든 평가 기준을 스냅샷으로 동결한다. */
export function buildRecord(a: RecordArgs): UpgradeRecord {
  return {
    id: uid('rec'),
    name: a.name.trim() || '이름 없는 기록',
    createdAt: Date.now(),
    origin: a.origin,
    presetId: a.preset.id,
    presetName: a.preset.name,
    profileId: a.profile.id,
    profileName: a.profile.name,
    setId: a.finalDisk.setId,
    setName: a.set?.name ?? null,
    slot: a.finalDisk.slot,
    mainStat: a.finalDisk.mainStat,
    initialLines: a.initialDisk.initialLines,
    initialLevel: a.initialDisk.level,
    initialSubstats: a.initialDisk.substats.map((s) => ({ ...s })),
    valid: [...a.preset.valid],
    finalSubstats: a.finalDisk.substats.map((s) => ({ ...s })),
    steps: a.steps.map((s) => ({ ...s })),
    ...(a.history && a.history.length > 0
      ? {
          history: a.history.map((h) => ({
            ...h,
            changes: [...h.changes],
            disk: { ...h.disk, substats: h.disk.substats.map((x) => ({ ...x })) },
          })),
        }
      : {}),
    finalHits: a.analysis.hits,
    target: a.analysis.target,
    goalAchieved: a.analysis.hits >= a.analysis.target,
    finalScore: a.score.total,
    scoreDetail: a.score.components.map((c) => ({ key: c.key, label: c.label, value: c.value })),
    grade: a.score.grade,
    seed: a.seed,
    modelVersion: a.modelVersion,
    badge: a.badge.id,
    ...(a.actualOutcome ? { actualOutcome: a.actualOutcome } : {}),
    notes: a.notes,
    tags: a.tags,
  };
}

export const ORIGIN_LABEL: Record<UpgradeRecord['origin'], string> = {
  'manual-calc': '계산기 수동 저장',
  sim: '시뮬레이션 저장',
};

/** 저장된 단계 배열을 초기 상태에 적용해 특정 시점의 디스크를 복원한다. */
export function applySteps(start: DiskState, steps: SimStep[]): DiskState {
  let d: DiskState = { ...start, substats: start.substats.map((s) => ({ ...s })) };
  for (const st of steps) {
    if (st.action === 'stop') continue;
    if (st.action === 'unlock' && st.substatId) {
      if (!d.substats.some((s) => s.id === st.substatId)) {
        d = { ...d, level: st.level, substats: [...d.substats, { id: st.substatId, rolls: 0 }] };
      } else {
        d = { ...d, level: st.level };
      }
    } else if (st.action === 'roll' && st.substatId) {
      const idx = d.substats.findIndex((s) => s.id === st.substatId);
      d = {
        ...d,
        level: st.level,
        substats: d.substats.map((s, i) => (i === idx ? { ...s, rolls: s.rolls + 1 } : s)),
      };
    }
  }
  return d;
}

export function recordStartDisk(r: UpgradeRecord): DiskState {
  return {
    slot: r.slot,
    mainStat: r.mainStat,
    level: r.initialLevel,
    initialLines: r.initialLines,
    setId: r.setId,
    substats: r.initialSubstats.map((s) => ({ ...s })),
  };
}
