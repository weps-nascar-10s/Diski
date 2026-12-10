import { MAIN_STAT_LABEL, SCHEMA_VERSION, SLOT_MAIN_STATS, SUBSTAT_IDS } from './defs';
import type { AppData, DiscSet, MainStatId, Preset, SubstatEntry, SubstatId, UpgradeRecord } from './types';
import { uid } from './util';

export const PRESET_FORMAT = 'diski.net/preset';
export const BACKUP_FORMAT = 'diski.net/backup';

export interface PresetPayload {
  format: string;
  version: number;
  exportedAt: string;
  app: { modelVersion: string; note: string };
  presets: Omit<Preset, 'id' | 'createdAt' | 'updatedAt'>[];
  sets: Omit<DiscSet, 'createdAt'>[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function buildPresetPayload(presets: Preset[], sets: DiscSet[]): string {
  const payload: PresetPayload = {
    format: PRESET_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    app: { modelVersion: 'prob-dp@1.0', note: '일부 확률·효율은 추정 모델입니다.' },
    presets: presets.map(({ id: _id, createdAt: _c, updatedAt: _u, ...rest }) => rest),
    // 세트 id를 유지해 프리셋의 setIds 참조를 가져오기 시 재매핑할 수 있게 한다.
    sets: sets.map(({ createdAt: _c, ...rest }) => rest),
  };
  return JSON.stringify(payload, null, 2);
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function validatePresetShape(raw: unknown, index: number): { preset?: Preset; warnings: string[]; error?: string } {
  const warnings: string[] = [];
  if (!isObj(raw)) return { warnings, error: `프리셋 ${index + 1}: 객체가 아닙니다.` };
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return { warnings, error: `프리셋 ${index + 1}: name이 없습니다.` };
  const baseRaw = isObj(raw.base) ? raw.base : {};
  const base = {
    hp: num(baseRaw.hp, 0),
    atk: num(baseRaw.atk, 0),
    def: num(baseRaw.def, 0),
    impact: num(baseRaw.impact, 0),
    critRate: num(baseRaw.critRate, 0),
    critDmg: num(baseRaw.critDmg, 0),
    anomalyProficiency: num(baseRaw.anomalyProficiency, 0),
    anomalyMastery: num(baseRaw.anomalyMastery, 0),
    penRate: num(baseRaw.penRate, 0),
    energyRegen: num(baseRaw.energyRegen, 0),
    penFlat: num(baseRaw.penFlat, 0),
    enemyDef: num(baseRaw.enemyDef, 0),
    sheerDmg: num(baseRaw.sheerDmg, 0),
    impulsePower: num(baseRaw.impulsePower, 0),
  };
  const negative = Object.entries(base).filter(([, v]) => v < 0);
  if (negative.length) {
    for (const k of Object.keys(base) as (keyof typeof base)[]) if (base[k] < 0) base[k] = 0;
    warnings.push(`${name}: 음수 기초 수치(${negative.map(([k]) => k).join(', ')})를 0으로 보정했습니다.`);
  }
  if (base.critRate > 100 || base.penRate > 100) warnings.push(`${name}: 치명타 확률·관통률은 0~100(%) 범위를 확인하세요.`);
  const validRaw = Array.isArray(raw.valid) ? raw.valid : [];
  const valid = validRaw.filter((v): v is SubstatId => typeof v === 'string') as SubstatId[];
  if (valid.length === 0) warnings.push(`${name}: 유효 옵션이 비어 있습니다.`);
  if (valid.length !== validRaw.length) warnings.push(`${name}: 알 수 없는 유효 옵션이 제거되었습니다.`);

  const targetRaw = isObj(raw.targetHits) ? raw.targetHits : null;
  let targetMode: 'uniform' | 'perSlot' = 'uniform';
  let uniformTarget = 4;
  let slotTargets = [3, 3, 3, 3, 3, 3];
  if (targetRaw) {
    targetMode = targetRaw.mode === 'perSlot' ? 'perSlot' : 'uniform';
    uniformTarget = Math.min(9, Math.max(1, Math.round(num(targetRaw.uniform, 4))));
    const ps = Array.isArray(targetRaw.perSlot) ? targetRaw.perSlot : [];
    slotTargets = Array.from({ length: 6 }, (_, i) => Math.min(9, Math.max(1, Math.round(num(ps[i], uniformTarget)))));
  } else if (raw.targetMode === 'uniform' || raw.targetMode === 'perSlot') {
    targetMode = raw.targetMode;
    uniformTarget = Math.min(9, Math.max(1, Math.round(num(raw.uniformTarget, 4))));
    const ps = Array.isArray(raw.slotTargets) ? raw.slotTargets : [];
    slotTargets = Array.from({ length: 6 }, (_, i) => Math.min(9, Math.max(1, Math.round(num(ps[i], uniformTarget)))));
    warnings.push(`${name}: 구버전 목표 명중 형식을 변환했습니다.`);
  }

  const weights: Record<string, number> = {};
  if (isObj(raw.weights)) {
    for (const [k, v] of Object.entries(raw.weights)) weights[k] = Math.min(10, Math.max(0, num(v, 0)));
  }

  const slotMainGoals: Record<number, MainStatId[]> = {};
  for (let slot = 1; slot <= 6; slot += 1) {
    const arr = isObj(raw.slotMainGoals) ? raw.slotMainGoals[slot] : undefined;
    const list = Array.isArray(arr) ? arr.filter((x): x is MainStatId => typeof x === 'string') : [];
    slotMainGoals[slot] = list.filter((m) => SLOT_MAIN_STATS[slot].includes(m));
    if (list.length !== slotMainGoals[slot].length) warnings.push(`${name}: ${slot}번 주옵션 중 이 슬롯에 없는 항목이 제거되었습니다.`);
  }

  const now = Date.now();
  const preset: Preset = {
    id: uid('pre'),
    name,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    base,
    weights: weights as Preset['weights'],
    valid,
    targetMode,
    uniformTarget,
    slotTargets,
    setIds: Array.isArray(raw.setIds) ? raw.setIds.filter((x): x is string => typeof x === 'string') : [],
    slotMainGoals,
    createdAt: now,
    updatedAt: now,
  };
  return { preset, warnings };
}

export function parsePresetPayload(text: string): {
  ok: boolean;
  presets: Preset[];
  sets: DiscSet[];
  warnings: string[];
  error?: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    return { ok: false, presets: [], sets: [], warnings: [], error: `JSON 문법 오류: ${(e as Error).message}` };
  }
  if (!isObj(parsed)) return { ok: false, presets: [], sets: [], warnings: [], error: 'JSON 최상위가 객체가 아닙니다.' };
  if (parsed.format !== PRESET_FORMAT) {
    return { ok: false, presets: [], sets: [], warnings: [], error: '지원하지 않는 파일 형식입니다(diski.net/preset 필요).' };
  }
  const version = num(parsed.version, 0);
  if (version > 1) {
    return { ok: false, presets: [], sets: [], warnings: [], error: `지원하지 않는 버전 ${version} 입니다.` };
  }
  const rawPresets = Array.isArray(parsed.presets) ? parsed.presets : [];
  if (rawPresets.length === 0) return { ok: false, presets: [], sets: [], warnings: [], error: '프리셋이 비어 있습니다.' };

  const warnings: string[] = [];
  const presets: Preset[] = [];
  rawPresets.forEach((raw, i) => {
    const res = validatePresetShape(raw, i);
    warnings.push(...res.warnings);
    if (res.error) warnings.push(res.error);
    if (res.preset) presets.push(res.preset);
  });
  if (presets.length === 0) return { ok: false, presets: [], sets: [], warnings, error: '가져올 수 있는 프리셋이 없습니다.' };

  const rawSets = Array.isArray(parsed.sets) ? parsed.sets : [];
  const sets: DiscSet[] = [];
  for (const rs of rawSets) {
    if (!isObj(rs) || typeof rs.name !== 'string' || !rs.name.trim()) continue;
    sets.push({
      id: typeof rs.id === 'string' && rs.id ? rs.id : uid('set'),
      name: rs.name.trim(),
      tags: Array.isArray(rs.tags) ? rs.tags.filter((t): t is string => typeof t === 'string') : [],
      note: typeof rs.note === 'string' ? rs.note : '',
      createdAt: Date.now(),
    });
  }
  return { ok: true, presets, sets, warnings };
}

export function buildBackup(data: AppData): string {
  return JSON.stringify(
    {
      format: BACKUP_FORMAT,
      version: 1,
      exportedAt: new Date().toISOString(),
      schemaVersion: data.version,
      data,
    },
    null,
    2,
  );
}

export function parseBackup(text: string): { ok: boolean; data?: AppData; warnings: string[]; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    return { ok: false, warnings: [], error: `JSON 문법 오류: ${(e as Error).message}` };
  }
  if (!isObj(parsed) || parsed.format !== BACKUP_FORMAT) {
    return { ok: false, warnings: [], error: '지원하지 않는 백업 파일입니다(diski.net/backup 필요).' };
  }
  const schemaVersion = num(parsed.schemaVersion, num((isObj(parsed.data) ? parsed.data.version : 0), 0));
  if (schemaVersion > SCHEMA_VERSION) {
    return {
      ok: false,
      warnings: [],
      error: `백업 스키마 버전 ${schemaVersion}은(는) 이 앱(버전 ${SCHEMA_VERSION})에서 복원할 수 없습니다.`,
    };
  }
  if (!isObj(parsed.data)) return { ok: false, warnings: [], error: '백업 데이터가 비어 있습니다.' };
  const d = parsed.data;
  const warnings: string[] = [];
  const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : (warnings.push('일부 목록이 없어 빈 배열로 복원됩니다.'), []));
  const data: AppData = {
    version: SCHEMA_VERSION,
    presets: arr<Preset>(d.presets),
    sets: arr<DiscSet>(d.sets),
    profiles: arr<AppData['profiles'][number]>(d.profiles),
    records: arr<UpgradeRecord>(d.records),
    settings: (isObj(d.settings) ? d.settings : {}) as unknown as AppData['settings'],
    meta: (isObj(d.meta) ? d.meta : {}) as unknown as AppData['meta'],
    disk: (isObj(d.disk) ? d.disk : {}) as unknown as AppData['disk'],
    activePresetId: typeof d.activePresetId === 'string' ? d.activePresetId : null,
    activeProfileId: typeof d.activeProfileId === 'string' ? d.activeProfileId : null,
    stopRules: (isObj(d.stopRules) ? d.stopRules : {}) as unknown as AppData['stopRules'],
  };
  return { ok: true, data, warnings };
}

const csvCell = (v: string): string => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
