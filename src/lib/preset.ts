import type { Preset } from './types';

const clampTarget = (v: number) => Math.min(9, Math.max(1, Math.round(Number.isFinite(v) ? v : 1)));

/** 저장·가져오기 데이터가 짧거나 비어 있어도 항상 1~6번 목표 6개를 보장한다. */
export function normalizeSlotTargets(values: unknown, fallback = 3): number[] {
  const list = Array.isArray(values) ? values : [];
  const base = clampTarget(fallback);
  return Array.from({ length: 6 }, (_, i) => {
    const v = list[i];
    return typeof v === 'number' && Number.isFinite(v) ? clampTarget(v) : base;
  });
}

/**
 * 목표 모드 전환은 모드 값만 바꾸고, 전체 목표와 슬롯별 목표 배열은 그대로 보존한다.
 * (전환 후 저장해도 다른 모드에서 입력한 값이 사라지지 않게 하는 단일 경로)
 */
export function withTargetMode(preset: Preset, mode: Preset['targetMode']): Preset {
  return { ...preset, targetMode: mode, slotTargets: normalizeSlotTargets(preset.slotTargets, preset.uniformTarget) };
}

export function withUniformTarget(preset: Preset, value: number): Preset {
  return { ...preset, uniformTarget: clampTarget(value) };
}

export function withSlotTarget(preset: Preset, slot: number, value: number): Preset {
  const next = normalizeSlotTargets(preset.slotTargets, preset.uniformTarget);
  next[slot - 1] = clampTarget(value);
  return { ...preset, slotTargets: next };
}

export function withAllSlotTargets(preset: Preset, value: number): Preset {
  const v = clampTarget(value);
  return { ...preset, slotTargets: [v, v, v, v, v, v] };
}

/** 공통 목표/슬롯별 목표 중 현재 모드에 맞는 한 곳만 바꾼다(화면 상단 공통 컨텍스트 바용). */
export function withTargetForSlot(preset: Preset, slot: number, value: number): Preset {
  return preset.targetMode === 'uniform' ? withUniformTarget(preset, value) : withSlotTarget(preset, slot, value);
}
