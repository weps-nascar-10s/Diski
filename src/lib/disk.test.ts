import { describe, expect, it } from 'vitest';
import { makeDisk, makePreset } from './defs';
import { describeDiskChange, repairDisk, slotChange } from './disk';
import { normalizeSlotTargets, withSlotTarget, withTargetForSlot } from './preset';
import type { DiskState } from './types';

const baseDisk = (): DiskState => ({
  ...makeDisk(null),
  slot: 4,
  mainStat: 'critRate',
  level: 3,
  initialLines: 4,
  substats: [
    { id: 'critRate', rolls: 1 },
    { id: 'atkPct', rolls: 2 },
  ],
});

describe('디스크 자동 보정 피드백', () => {
  it('주옵션과 중복되는 부옵션을 제거하고 이유를 알려준다', () => {
    const before = baseDisk();
    const after = repairDisk({ ...before, mainStat: 'atkPct' });
    expect(after.substats.some((s) => s.id === 'atkPct')).toBe(false);
    const notes = describeDiskChange(before, after).join(' · ');
    expect(notes).toContain('주옵션');
    expect(notes).toContain('부옵션');
    expect(notes).toContain('제거');
  });

  it('슬롯 변경 시 새 주옵션과 중복되지 않게 정리한다', () => {
    const before = baseDisk();
    const after = slotChange(before, 5);
    expect(after.slot).toBe(5);
    expect(after.substats.some((s) => s.id === after.mainStat)).toBe(false);
    expect(after.substats.length).toBe(4); // +3 상태의 4줄을 유지하기 위해 빈 줄을 자동 보충
    expect(describeDiskChange(before, after).length).toBeGreaterThan(0);
  });

  it('변경이 없으면 빈 알림을 반환한다', () => {
    const d = baseDisk();
    expect(describeDiskChange(d, d)).toEqual([]);
  });
});

describe('공통 목표 명중 편집', () => {
  it('공통 모드에서는 전체 목표를 바꾼다', () => {
    const p = makePreset('p1', '테스트');
    const next = withTargetForSlot({ ...p, targetMode: 'uniform', uniformTarget: 3 }, 2, 6);
    expect(next.uniformTarget).toBe(6);
    expect(next.slotTargets[1]).toBe(p.slotTargets[1]);
  });

  it('슬롯별 모드에서는 해당 슬롯만 바꾼다', () => {
    const p = makePreset('p1', '테스트');
    const next = withTargetForSlot({ ...p, targetMode: 'perSlot' }, 2, 7);
    expect(next.slotTargets[1]).toBe(7);
    expect(next.slotTargets[0]).toBe(p.slotTargets[0]);
    expect(next.uniformTarget).toBe(p.uniformTarget);
  });

  it('저장된 슬롯 목표가 짧아도 1~6번 6개로 보정한다', () => {
    expect(normalizeSlotTargets([5], 4)).toEqual([5, 4, 4, 4, 4, 4]);
    expect(normalizeSlotTargets(undefined, 2)).toEqual([2, 2, 2, 2, 2, 2]);
    const p = makePreset('p1', '테스트');
    const next = withSlotTarget({ ...p, slotTargets: [] }, 6, 8);
    expect(next.slotTargets).toHaveLength(6);
    expect(next.slotTargets[5]).toBe(8);
  });
});
