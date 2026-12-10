import { SLOT_MAIN_STATS, SUBSTAT_IDS, mainStatLabel, substatLabel } from './defs';
import { candidates, maxRolls, maxSubstats } from './hits';
import type { DiskState, SubstatEntry, SubstatId } from './types';

/** 슬롯/주옵션/레벨/줄수 변경 시 중복·불가능 조합을 자동 정리한다(사용자가 만든 값은 최대한 보존). */
export function repairDisk(input: DiskState): DiskState {
  const allowedMain = SLOT_MAIN_STATS[input.slot] ?? SLOT_MAIN_STATS[1];
  const mainStat = allowedMain.includes(input.mainStat) ? input.mainStat : allowedMain[0];
  const seen = new Set<SubstatId>();
  const kept: SubstatEntry[] = [];
  for (const s of input.substats) {
    if (kept.length >= 4) break;
    if (s.id === (mainStat as SubstatId)) continue;
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    kept.push({ id: s.id, rolls: Math.min(5, Math.max(0, Math.round(s.rolls))) });
  }
  const need = maxSubstats(input.level, input.initialLines);
  const base: DiskState = { ...input, mainStat, substats: kept };
  if (kept.length < need) {
    const pool = candidates({ ...base, substats: kept });
    for (const id of pool) {
      if (kept.length >= need) break;
      kept.push({ id, rolls: 0 });
    }
  }
  const subs = kept.slice(0, need);
  const cap = maxRolls(input.level, input.initialLines);
  let total = subs.reduce((a, s) => a + s.rolls, 0);
  for (let i = subs.length - 1; i >= 0 && total > cap; i -= 1) {
    const reduce = Math.min(subs[i].rolls, total - cap);
    subs[i].rolls -= reduce;
    total -= reduce;
  }
  return { ...input, mainStat, substats: subs.map((s) => ({ ...s })) };
}

export function slotChange(disk: DiskState, slot: number): DiskState {
  const mainStat = (SLOT_MAIN_STATS[slot] ?? SLOT_MAIN_STATS[1])[0];
  return repairDisk({ ...disk, slot, mainStat });
}

/**
 * 슬롯·주옵션 변경 시 repairDisk가 조용히 제거/추가/조정한 내용을 사용자에게 보여줄 문장으로 만든다.
 * (자동 보정을 숨기지 않고 토스트로 알리기 위한 단일 설명 경로)
 */
export function describeDiskChange(before: DiskState, after: DiskState): string[] {
  const notes: string[] = [];
  if (before.slot !== after.slot) notes.push(`${after.slot}번 슬롯으로 변경`);
  if (before.mainStat !== after.mainStat) {
    notes.push(`주옵션 ${mainStatLabel(before.mainStat)} → ${mainStatLabel(after.mainStat)}`);
  }
  const afterIds = new Set(after.substats.map((s) => s.id));
  const beforeIds = new Set(before.substats.map((s) => s.id));
  for (const s of before.substats) {
    if (!afterIds.has(s.id)) {
      const reason = s.id === (after.mainStat as SubstatId) ? '주옵션과 중복' : '중복/불가 조합';
      notes.push(`부옵션 ${substatLabel(s.id)} 제거(${reason})`);
    }
  }
  for (const s of after.substats) {
    if (!beforeIds.has(s.id)) notes.push(`부옵션 ${substatLabel(s.id)} 자동 추가`);
  }
  for (const s of after.substats) {
    const prev = before.substats.find((x) => x.id === s.id);
    if (prev && prev.rolls !== s.rolls) notes.push(`${substatLabel(s.id)} 강화 ${prev.rolls}→${s.rolls}회 조정`);
  }
  return notes;
}

export function setLevel(disk: DiskState, level: number): DiskState {
  return repairDisk({ ...disk, level });
}

export function setSubstat(disk: DiskState, index: number, id: SubstatId): DiskState {
  const subs = disk.substats.map((s) => ({ ...s }));
  if (!subs[index]) return disk;
  subs[index].id = id;
  return repairDisk({ ...disk, substats: subs });
}

export function setRolls(disk: DiskState, index: number, rolls: number): DiskState {
  const subs = disk.substats.map((s) => ({ ...s }));
  if (!subs[index]) return disk;
  const cap = maxRolls(disk.level, disk.initialLines);
  const others = subs.reduce((a, s, i) => (i === index ? a : a + s.rolls), 0);
  subs[index].rolls = Math.min(5, Math.max(0, Math.min(rolls, cap - others)));
  return { ...disk, substats: subs };
}

export function optionsFor(disk: DiskState, index: number): SubstatId[] {
  const usedByOthers = new Set(disk.substats.filter((_, i) => i !== index).map((s) => s.id));
  return SUBSTAT_IDS.filter((id) => id !== disk.mainStat && !usedByOthers.has(id));
}
