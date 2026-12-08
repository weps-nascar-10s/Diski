import type {
  Axis,
  DiscSet,
  DiskState,
  EvaluationProfile,
  MainStatId,
  Preset,
  Settings,
  StopRules,
  SubstatId,
} from './types';

export const SCHEMA_VERSION = 1;
export const MODEL_VERSION = 'sim-1.0';
export const PROB_MODEL = { id: 'prob-dp', version: '1.0' };
export const PEN_MODEL = 'penModel@1.0';

export interface SubstatMeta {
  id: SubstatId;
  label: string;
  short: string;
  kind: 'percent' | 'flat';
  /** 추정 기본값: 1롤 기준 표시/환산용. 인게임 확정 수치가 아니며 설정에서 조정 가능. */
  roll: number;
  axis: Axis;
}

export const SUBSTATS: SubstatMeta[] = [
  { id: 'critRate', label: '치명타 확률', short: '치확', kind: 'percent', roll: 2.4, axis: 'crit' },
  { id: 'critDmg', label: '치명타 피해', short: '치피', kind: 'percent', roll: 4.8, axis: 'crit' },
  { id: 'atkPct', label: '공격력%', short: '공%', kind: 'percent', roll: 3, axis: 'atk' },
  { id: 'atkFlat', label: '공격력', short: '공격', kind: 'flat', roll: 19, axis: 'atk' },
  { id: 'hpPct', label: 'HP%', short: 'HP%', kind: 'percent', roll: 3, axis: 'survival' },
  { id: 'hpFlat', label: 'HP', short: 'HP', kind: 'flat', roll: 112, axis: 'survival' },
  { id: 'defPct', label: '방어력%', short: '방%', kind: 'percent', roll: 4.8, axis: 'survival' },
  { id: 'defFlat', label: '방어력', short: '방어', kind: 'flat', roll: 23, axis: 'survival' },
  { id: 'anomalyMastery', label: '이상 마스터리', short: '이상마', kind: 'flat', roll: 9, axis: 'anomaly' },
  { id: 'penFlat', label: '관통', short: '관통', kind: 'flat', roll: 9, axis: 'composite' },
];

export const SUBSTAT_IDS: SubstatId[] = SUBSTATS.map((s) => s.id);
export const substatMeta = (id: SubstatId): SubstatMeta =>
  SUBSTATS.find((s) => s.id === id) ?? SUBSTATS[0];
export const substatLabel = (id: SubstatId): string => substatMeta(id).label;

export const MAIN_STAT_LABEL: Record<MainStatId, string> = {
  critRate: '치명타 확률',
  critDmg: '치명타 피해',
  atkPct: '공격력%',
  atkFlat: '공격력',
  hpPct: 'HP%',
  hpFlat: 'HP',
  defPct: '방어력%',
  defFlat: '방어력',
  anomalyMastery: '이상 마스터리',
  penFlat: '관통',
  dmgPhysical: '물리 속성 피해 보너스',
  dmgFire: '불 속성 피해 보너스',
  dmgIce: '얼음 속성 피해 보너스',
  dmgElectric: '전기 속성 피해 보너스',
  dmgEther: '에테르 속성 피해 보너스',
  dmgWind: '바람 속성 피해 보너스',
  penRate: '관통률',
  impactPct: '충격력%',
  anomalyProficiencyPct: '이상 장악력%',
  energyRegenPct: '에너지 자동 회복%',
};

export const mainStatLabel = (id: MainStatId): string => MAIN_STAT_LABEL[id] ?? id;

export const SLOT_MAIN_STATS: Record<number, MainStatId[]> = {
  1: ['hpFlat'],
  2: ['atkFlat'],
  3: ['defFlat'],
  4: ['critRate', 'critDmg', 'atkPct', 'hpPct', 'defPct', 'anomalyMastery'],
  5: [
    'dmgPhysical',
    'dmgFire',
    'dmgIce',
    'dmgElectric',
    'dmgEther',
    'dmgWind',
    'penRate',
    'atkPct',
    'hpPct',
    'defPct',
  ],
  6: ['impactPct', 'anomalyProficiencyPct', 'energyRegenPct', 'atkPct', 'hpPct', 'defPct'],
};

export const SLOT_LABEL: Record<number, string> = {
  1: '1번 · HP 정수 고정',
  2: '2번 · 공격력 정수 고정',
  3: '3번 · 방어력 정수 고정',
  4: '4번 · 치확/치피/공%/HP%/방%/이상마',
  5: '5번 · 속성 피해/관통률/공%/HP%/방%',
  6: '6번 · 충격력/이상 장악력/에너지/공%/HP%/방%',
};

export const SLOT_SHORT: Record<number, string> = { 1: '1번', 2: '2번', 3: '3번', 4: '4번', 5: '5번', 6: '6번' };

export const SET_TAGS = ['공격', '치명', '이상', '생존', '관통', '에너지', '기타'];

export const UPGRADE_LEVELS = [0, 3, 6, 9, 12, 15];

export const DEFAULT_GRADE_BANDS = [
  { label: 'S', min: 85 },
  { label: 'A', min: 70 },
  { label: 'B', min: 55 },
  { label: 'C', min: 40 },
  { label: 'D', min: 0 },
];

export const zeroWeights = (): Record<SubstatId, number> => {
  const o = {} as Record<SubstatId, number>;
  for (const s of SUBSTAT_IDS) o[s] = 0;
  return o;
};

export const defaultWeights = (): Record<SubstatId, number> => ({
  critRate: 5,
  critDmg: 5,
  atkPct: 4,
  atkFlat: 2,
  hpPct: 1,
  hpFlat: 0,
  defPct: 1,
  defFlat: 0,
  anomalyMastery: 3,
  penFlat: 2,
});

export const defaultSlotMainGoals = (): Record<number, MainStatId[]> => ({
  1: ['hpFlat'],
  2: ['atkFlat'],
  3: ['defFlat'],
  4: ['critRate', 'critDmg'],
  5: ['dmgPhysical', 'penRate'],
  6: ['impactPct', 'energyRegenPct'],
});

export function makePreset(id: string, name = '새 캐릭터'): Preset {
  const now = Date.now();
  return {
    id,
    name,
    notes: '',
    base: { atk: 800, hp: 8000, def: 700, penFlat: 0, penRate: 0, critRate: 5, critDmg: 50, enemyDef: 0 },
    weights: defaultWeights(),
    valid: ['critRate', 'critDmg', 'atkPct', 'atkFlat'],
    targetMode: 'uniform',
    uniformTarget: 4,
    slotTargets: [3, 4, 3, 5, 4, 3],
    setIds: [],
    slotMainGoals: defaultSlotMainGoals(),
    createdAt: now,
    updatedAt: now,
  };
}

export function makeProfile(id: string, name = '기본 프로필'): EvaluationProfile {
  const now = Date.now();
  return {
    id,
    name,
    weights: defaultWeights(),
    components: { hits: 0.45, weightQuality: 0.2, statFit: 0.15, goalProbability: 0.15, custom: 0.05 },
    statVector: { atk: 3, crit: 4, anomaly: 1, survival: 1, composite: 1 },
    gradeBands: DEFAULT_GRADE_BANDS.map((b) => ({ ...b })),
    customScore: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function makeSettings(): Settings {
  return {
    theme: 'ropenet',
    decimals: 1,
    defaultRepeat: 1000,
    recordSaveMode: 'confirm',
    defaultSort: 'recent',
    chartAnimate: true,
    ocrLanguage: 'ko',
    ocrInterval: 1000,
    ocrPreprocess: true,
    ocrAutoApply: false,
    showEstChips: true,
    reducedMotion: false,
  };
}

export function makeStopRules(): StopRules {
  return {
    enabled: true,
    goalReached: true,
    successBelowOn: false,
    successBelow: 10,
    failStreakOn: false,
    failStreak: 2,
    levelAtLeastOn: false,
    levelAtLeast: 12,
    impossible: true,
    scoreDrop: false,
  };
}

export function makeDisk(preset?: Preset | null): DiskState {
  const slot = 4;
  return {
    slot,
    mainStat: 'critRate',
    level: 0,
    initialLines: 4,
    setId: preset?.setIds[0] ?? null,
    substats: [
      { id: 'atkPct', rolls: 0 },
      { id: 'critDmg', rolls: 0 },
      { id: 'atkFlat', rolls: 0 },
      { id: 'hpPct', rolls: 0 },
    ],
  };
}

export function makeSet(id: string, name: string, tags: string[] = []): DiscSet {
  return { id, name, tags, note: '', createdAt: Date.now() };
}

/** 슬롯별 목표 주옵션 후보(읽기전용 슬롯 포함) */
export const isFixedSlot = (slot: number) => slot === 1 || slot === 2 || slot === 3;
