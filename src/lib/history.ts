import { substatLabel, mainStatLabel } from './defs';
import { analyze } from './prob';
import { computeScore } from './score';
import type { DiskSnapshotStep, DiskState, EvaluationProfile, Preset } from './types';

/** 디스크 변경 전후의 사람이 읽을 수 있는 차이 목록을 만든다. */
export function diffDisk(prev: DiskState, next: DiskState): string[] {
  const out: string[] = [];
  const push = (s: string) => {
    if (s && !out.includes(s)) out.push(s);
  };
  if (prev.slot !== next.slot) push(`슬롯 ${prev.slot}번 → ${next.slot}번`);
  if (prev.mainStat !== next.mainStat) {
    push(`주옵션 ${mainStatLabel(prev.mainStat)} → ${mainStatLabel(next.mainStat)}`);
  }
  if (prev.level !== next.level) push(`강화 +${prev.level} → +${next.level}`);
  if (prev.initialLines !== next.initialLines) {
    push(`최초 부옵션 ${prev.initialLines}줄 → ${next.initialLines}줄`);
  }
  if (prev.setId !== next.setId) push(prev.setId ? '세트 변경' : '세트 지정');

  const len = Math.max(prev.substats.length, next.substats.length);
  for (let i = 0; i < len; i += 1) {
    const a = prev.substats[i];
    const b = next.substats[i];
    if (a && b && a.id !== b.id) {
      push(`${i + 1}번 부옵션 ${substatLabel(a.id)} → ${substatLabel(b.id)}`);
    } else if (!a && b) {
      push(`부옵션 추가: ${substatLabel(b.id)}`);
    } else if (a && !b) {
      push(`부옵션 제거: ${substatLabel(a.id)}`);
    }
    if (a && b && a.id === b.id && a.rolls !== b.rolls) {
      push(`${substatLabel(b.id)} 강화 ${a.rolls}회 → ${b.rolls}회`);
    }
  }
  return out;
}

export function makeSnapshot(
  disk: DiskState,
  preset: Preset,
  profile: EvaluationProfile,
  target: number,
  label: string,
  changes: string[],
  index: number,
): DiskSnapshotStep {
  const analysis = analyze({ disk, valid: preset.valid, target });
  const score = computeScore(disk, preset, profile, analysis);
  return {
    index,
    at: Date.now(),
    label,
    changes: [...changes],
    disk: { ...disk, substats: disk.substats.map((s) => ({ ...s })) },
    level: disk.level,
    hits: analysis.hits,
    target: analysis.target,
    validLines: analysis.validLines,
    validRolls: analysis.validRolls,
    score: score.total,
    successProb: analysis.successProb,
    expectedHits: analysis.expectedHits,
  };
}

/** 저장 시 배열이 이후 렌더에 의해 변하지 않도록 방어적 복사한다. */
export function cloneHistory(history: DiskSnapshotStep[]): DiskSnapshotStep[] {
  return history.map((s) => ({
    ...s,
    changes: [...s.changes],
    disk: { ...s.disk, substats: s.disk.substats.map((x) => ({ ...x })) },
  }));
}
