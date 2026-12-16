import { CHARACTER_BASE_STATS } from './data/characterBaseStats';
import { ENGINE_BASE_STATS } from './data/engineBaseStats';
import { DISC_SET_EFFECTS } from './data/discSetEffects';
import { MAIN_STAT_MAX } from './damageImport';
import { SUBSTATS, emptyBase } from './defs';
import { characterEffects, engineEffects, type EffectStats } from './data/characterEffects';
import { buildForPreset, findSetEffect, normalizeDisks } from './build';
import { findCharacterByName } from './catalog';
import type { BaseStats, BuildStatId, DiskState, MainStatId, Preset, PresetBuild } from './types';

export interface TotalStatLine {
  label: string;
  value: number;
  unit?: string;
  note?: string;
}

export interface TotalStats {
  characterId: string;
  characterName: string;
  engineName: string;
  set4Name: string;
  set2Name: string;
  /** 디스크 6개를 포함한 최종 표시값 (전투 기준). */
  base: BaseStats;
  /** 마을(비전투) 기준 최종 표시값. 조건부 전투 버프를 제외한다. */
  townBase: BaseStats;
  /** 반올림 전 값. */
  raw: BaseStats;
  /** 디스크를 제외한 값. 기존 계산기의 기준값으로 쓴다. */
  preDiskBase: BaseStats;
  initialCritRate: number;
  offense: {
    dmgPct: number;
    normalDmgPct: number;
    dazePct: number;
    shieldPct: number;
    elementDmg: number;
    energyPct: number;
  };
  notes: string[];
  lines: TotalStatLine[];
  legacy: boolean;
}

interface Collector {
  hpPct: number;
  hpFlat: number;
  atkPct: number;
  atkFlat: number;
  defPct: number;
  defFlat: number;
  impactPct: number;
  impactFlat: number;
  critRate: number;
  critDmg: number;
  penRate: number;
  penFlat: number;
  anomalyMasteryFlat: number;
  anomalyMasteryPct: number;
  anomalyProficiencyFlat: number;
  energyPct: number;
  energyFlat: number;
  dmgPct: number;
  normalDmgPct: number;
  dazePct: number;
  shieldPct: number;
  elementDmg: number;
  sheerDmg: number;
  impulsePower: number;
}

const emptyCollector = (): Collector => ({
  hpPct: 0,
  hpFlat: 0,
  atkPct: 0,
  atkFlat: 0,
  defPct: 0,
  defFlat: 0,
  impactPct: 0,
  impactFlat: 0,
  critRate: 0,
  critDmg: 0,
  penRate: 0,
  penFlat: 0,
  anomalyMasteryFlat: 0,
  anomalyMasteryPct: 0,
  anomalyProficiencyFlat: 0,
  energyPct: 0,
  energyFlat: 0,
  dmgPct: 0,
  normalDmgPct: 0,
  dazePct: 0,
  shieldPct: 0,
  elementDmg: 0,
  sheerDmg: 0,
  impulsePower: 0,
});

const add = (target: Collector, stats: EffectStats): void => {
  for (const [key, value] of Object.entries(stats)) {
    if (!Number.isFinite(value)) continue;
    switch (key as BuildStatId) {
      case 'hpPct': target.hpPct += value as number; break;
      case 'hpFlat': target.hpFlat += value as number; break;
      case 'atkPct': target.atkPct += value as number; break;
      case 'atkFlat': target.atkFlat += value as number; break;
      case 'defPct': target.defPct += value as number; break;
      case 'defFlat': target.defFlat += value as number; break;
      case 'impactPct': target.impactPct += value as number; break;
      case 'impactFlat': target.impactFlat += value as number; break;
      case 'critRate': target.critRate += value as number; break;
      case 'critDmg': target.critDmg += value as number; break;
      case 'penRate': target.penRate += value as number; break;
      case 'anomalyMastery': target.anomalyMasteryFlat += value as number; break;
      case 'anomalyProficiency': target.anomalyProficiencyFlat += value as number; break;
      case 'energyPct': target.energyPct += value as number; break;
      case 'energyFlat': target.energyFlat += value as number; break;
      case 'dmgPct': target.dmgPct += value as number; break;
      case 'normalDmgPct': target.normalDmgPct += value as number; break;
      case 'dazePct': target.dazePct += value as number; break;
      case 'elementDmg': target.elementDmg += value as number; break;
      default: break;
    }
  }
};

const ELEMENT_BY_MAIN: Partial<Record<MainStatId, string>> = {
  dmgPhysical: '물리',
  dmgFire: '불',
  dmgIce: '얼음',
  dmgElectric: '전기',
  dmgEther: '에테르',
  dmgWind: '바람',
};

const ELEMENT_KEY_BY_NAME: Record<string, string> = {
  '물리': 'physical',
  '불': 'fire',
  '얼음': 'ice',
  '전기': 'electric',
  '에테르': 'ether',
  '바람': 'wind',
  '루멘': 'lumen',
};

const addMain = (target: Collector, disk: DiskState, element: string): void => {
  const max = MAIN_STAT_MAX[disk.mainStat] ?? 0;
  const value = (max * Math.max(0, Math.min(15, disk.level))) / 15;
  switch (disk.mainStat) {
    case 'hpFlat': target.hpFlat += value; break;
    case 'atkFlat': target.atkFlat += value; break;
    case 'defFlat': target.defFlat += value; break;
    case 'hpPct': target.hpPct += value; break;
    case 'atkPct': target.atkPct += value; break;
    case 'defPct': target.defPct += value; break;
    case 'critRate': target.critRate += value; break;
    case 'critDmg': target.critDmg += value; break;
    case 'penRate': target.penRate += value; break;
    case 'impactPct': target.impactPct += value; break;
    case 'energyRegenPct': target.energyPct += value; break;
    case 'anomalyProficiencyPct': target.anomalyMasteryPct += value; break;
    // 4번 주옵션의 '이상 마스터리'는 이상 피해를 올리는 고정 수치다.
    case 'anomalyMastery': target.anomalyProficiencyFlat += value; break;
    case 'dmgPhysical':
    case 'dmgFire':
    case 'dmgIce':
    case 'dmgElectric':
    case 'dmgEther':
    case 'dmgWind':
      // 착용자 속성과 다른 속성 피해 보너스는 총스탯에 넣지 않는다.
      if (element && ELEMENT_BY_MAIN[disk.mainStat] === element) target.elementDmg += value;
      break;
    default: break;
  }
};

const addDiscs = (target: Collector, disks: DiskState[], element: string): void => {
  for (const disk of disks) {
    addMain(target, disk, element);
    for (const sub of disk.substats) {
      const meta = SUBSTATS.find((s) => s.id === sub.id);
      if (!meta) continue;
      const value = meta.roll * (Math.max(0, sub.rolls) + 1);
      switch (sub.id) {
        case 'hpPct': target.hpPct += value; break;
        case 'hpFlat': target.hpFlat += value; break;
        case 'atkPct': target.atkPct += value; break;
        case 'atkFlat': target.atkFlat += value; break;
        case 'defPct': target.defPct += value; break;
        case 'defFlat': target.defFlat += value; break;
        case 'critRate': target.critRate += value; break;
        case 'critDmg': target.critDmg += value; break;
        case 'penFlat': target.penFlat += value; break;
        // 저장 호환 id. 실제 표시는 이상 마스터리(이상 피해)다.
        case 'anomalyMastery': target.anomalyProficiencyFlat += value; break;
        default: break;
      }
    }
  }
};

const addSet = (
  target: Collector,
  id: string | null | undefined,
  kind: 'two' | 'four',
  element: string,
  role: string,
  includeConditional: boolean,
): void => {
  const set = findSetEffect(id ?? undefined);
  if (!set) return;
  if (kind === 'four' && !includeConditional && set.fourPieceConditional) return;
  const s = kind === 'two' ? set.twoPieceStats : set.fourPieceStats;
  add(target, s);
  // add()가 이미 dmgPct/normalDmgPct/dazePct를 더한다. 여기서는 나머지만 처리한다.
  if (s.energyRegenPct) target.energyPct += s.energyRegenPct;
  if (s.anomalyMasteryPct) target.anomalyMasteryPct += s.anomalyMasteryPct;
  if (s.shieldPct) target.shieldPct += s.shieldPct;
  const elementKey = ELEMENT_KEY_BY_NAME[element];
  if (elementKey && s.elementalDmg?.[elementKey as keyof typeof s.elementalDmg]) {
    target.elementDmg += s.elementalDmg[elementKey as keyof typeof s.elementalDmg] ?? 0;
  }

  if (kind === 'two') return;
  if (!includeConditional) return;
  // 역할·속성이 맞을 때만 발동하는 4세트 추가분.
  switch (set.id) {
    case '33200': // 산림의 왕: 격파 캐릭터
      if (role === '격파') target.critDmg += 30;
      break;
    case '33300': // 여명의 꽃: 강공 캐릭터의 추가 일반 공격 피해
      if (role === '강공') target.normalDmgPct += 20;
      break;
    case '33500': // 물빛 노랫소리: 강공 캐릭터의 추가 치확·공격력
      if (role === '강공') {
        target.critRate += 10;
        target.atkPct += 10;
      }
      break;
    case '33700': // 이상한 나라의 눈토끼: 방어 캐릭터
      if (role === '방어') target.dmgPct += 18;
      break;
    case '34000': // 새벽녘 여행기: 에테르 캐릭터
      if (element === '에테르') target.critDmg += 30;
      break;
    case '34400': // 붉은 날개의 야상곡: 격파 + 치확 50% 이상 가정
      if (role === '격파') target.dmgPct += 8;
      break;
    default:
      break;
  }
};

function characterBase(preset: Preset, characterId: string): BaseStats {
  const data = CHARACTER_BASE_STATS[characterId];
  if (data) return { ...emptyBase(), ...data };
  return { ...emptyBase(), ...preset.base };
}

function engineBaseAtk(engineId: string | null | undefined): number {
  const engine = ENGINE_BASE_STATS.find((e) => e.id === engineId);
  if (!engine) return 0;
  // Nanoka/인게임은 엔진 기본 공격력을 버림한다. 현재 데이터는 반올림된 값이라 1을 보정한다.
  return Math.max(0, Math.floor(engine.baseAtk - 1));
}

function addEngineSecondary(target: Collector, build: PresetBuild): void {
  const engine = ENGINE_BASE_STATS.find((e) => e.id === build.engineId);
  if (!engine) return;
  // 보조 스탯은 엔진 레벨·등급으로 정해지고 중첩(재련)으로 오르지 않는다.
  const value = engine.secondary.value * (1 + engine.randRate / 10000);
  const isPct = engine.secondary.format.includes('%');
  switch (engine.secondary.name) {
    case 'ATK':
      if (isPct) target.atkPct += value / 100;
      else target.atkFlat += value;
      break;
    case 'HP':
      if (isPct) target.hpPct += value / 100;
      else target.hpFlat += value;
      break;
    case 'DEF':
      if (isPct) target.defPct += value / 100;
      else target.defFlat += value;
      break;
    case 'Impact':
      target.impactPct += value / 100;
      break;
    case 'CRIT Rate': target.critRate += value / 100; break;
    case 'CRIT DMG': target.critDmg += value / 100; break;
    case 'PEN Ratio': target.penRate += value / 100; break;
    case 'Energy Regen': target.energyPct += value / 100; break;
    case 'Anomaly Mastery': target.anomalyMasteryPct += value / 100; break;
    case 'Anomaly Proficiency': target.anomalyProficiencyFlat += value; break;
    default: break;
  }
}

const floorInt = (n: number) => Math.floor(Number.isFinite(n) ? n : 0);
const one = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 10) / 10;
const two = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;

function finish(base: BaseStats, c: Collector, engineAtk: number): BaseStats {
  const masteryBase = base.anomalyMastery ?? 0;
  return {
    ...base,
    hp: floorInt((base.hp ?? 0) * (1 + c.hpPct / 100) + c.hpFlat),
    atk: floorInt(((base.atk ?? 0) + engineAtk) * (1 + c.atkPct / 100) + c.atkFlat),
    def: floorInt((base.def ?? 0) * (1 + c.defPct / 100) + c.defFlat),
    impact: floorInt((base.impact ?? 0) * (1 + c.impactPct / 100) + c.impactFlat),
    critRate: one((base.critRate ?? 0) + c.critRate),
    critDmg: one((base.critDmg ?? 0) + c.critDmg),
    penRate: one((base.penRate ?? 0) + c.penRate),
    penFlat: floorInt((base.penFlat ?? 0) + c.penFlat),
    anomalyMastery: floorInt(masteryBase * (1 + c.anomalyMasteryPct / 100) + c.anomalyMasteryFlat),
    anomalyProficiency: floorInt((base.anomalyProficiency ?? 0) + c.anomalyProficiencyFlat),
    energyRegen: two((base.energyRegen ?? 0) * (1 + c.energyPct / 100) + c.energyFlat),
    sheerDmg: base.sheerDmg,
    impulsePower: base.impulsePower,
  };
}

function collectorFor(
  build: PresetBuild,
  disks: DiskState[],
  charId: string,
  finalCrit: number,
  element: string,
  role: string,
  includeConditional: boolean,
  baseEnergyRegen: number,
  baseCritRate: number,
  baseCritDmg: number,
): Collector {
  const c = emptyCollector();
  addEngineSecondary(c, build);
  addSet(c, build.set4Id, 'two', element, role, includeConditional);
  if (build.conditional !== false) addSet(c, build.set4Id, 'four', element, role, includeConditional);
  const twoIds = build.set2Ids && build.set2Ids.length ? build.set2Ids : build.set2Id ? [build.set2Id] : [];
  for (const sid of twoIds) {
    if (sid && sid !== build.set4Id) addSet(c, sid, 'two', element, role, includeConditional);
  }
  addDiscs(c, disks, element);
  if (includeConditional && build.elementDmgBonus) c.elementDmg += build.elementDmgBonus;
  if (includeConditional) for (const buff of build.buffs ?? []) add(c, { [buff.stat]: buff.value });
  const effects = characterEffects({
    characterId: charId,
    mindscape: build.mindscape ?? 0,
    coreLevel: build.coreLevel ?? 6,
    potential: build.potential ?? 0,
    energyRegen: baseEnergyRegen * (1 + c.energyPct / 100),
    additionalAbility: build.additionalAbility !== false,
    critRate: finalCrit,
    includeConditional,
    element,
    critDmg: baseCritDmg + c.critDmg,
  });
  add(c, effects.stats);
  if (includeConditional) {
    const engine = engineEffects(
      build.engineId,
      build.engineRank ?? 1,
      charId,
      includeConditional,
      element,
      baseCritRate + c.critRate,
    );
    add(c, engine.stats);
  }
  return c;
}

function engineName(id: string | null | undefined): string {
  return ENGINE_BASE_STATS.find((e) => e.id === id)?.name ?? '엔진 없음';
}

function statLines(base: BaseStats, c: Collector): TotalStatLine[] {
  return [
    { label: 'HP', value: base.hp, unit: '' },
    { label: '공격력', value: base.atk, unit: '' },
    { label: '방어력', value: base.def, unit: '' },
    { label: '충격력', value: base.impact, unit: '' },
    { label: '치명타 확률', value: base.critRate, unit: '%' },
    { label: '치명타 피해', value: base.critDmg, unit: '%' },
    { label: '관통률', value: base.penRate, unit: '%' },
    { label: '관통 수치', value: base.penFlat, unit: '' },
    { label: '이상 장악력', value: base.anomalyMastery, unit: '' },
    { label: '이상 마스터리', value: base.anomalyProficiency, unit: '' },
    { label: '에너지 자동 회복', value: base.energyRegen, unit: '' },
    { label: '속성 피해 보너스', value: c.elementDmg, unit: '%' },
    { label: '피해 증가', value: c.dmgPct, unit: '%' },
    { label: '일반 공격 피해', value: c.normalDmgPct, unit: '%' },
    { label: '그로기 수치', value: c.dazePct, unit: '%' },
  ];
}

export function computeTotalStats(preset: Preset): TotalStats {
  const build = buildForPreset(preset);
  if (!build) {
    const base = { ...emptyBase(), ...preset.base };
    return {
      characterId: '',
      characterName: preset.name,
      engineName: '엔진 없음',
      set4Name: '없음',
      set2Name: '없음',
      base,
      townBase: base,
      raw: base,
      preDiskBase: base,
      initialCritRate: base.critRate,
      offense: { dmgPct: 0, normalDmgPct: 0, dazePct: 0, shieldPct: 0, elementDmg: 0, energyPct: 0 },
      notes: ['구버전 프리셋입니다. 빌드 정보를 추가하면 엔진·세트·디스크를 자동 계산합니다.'],
      lines: statLines(base, emptyCollector()),
      legacy: true,
    };
  }

  const catalog = findCharacterByName(preset.name);
  const characterId = build.characterId ?? catalog?.id ?? '';
  const element = preset.element ?? catalog?.element ?? '';
  const role = preset.role ?? catalog?.role ?? '';
  const base = characterBase(preset, characterId);
  const disks = normalizeDisks(build.disks);
  const engineAtk = engineBaseAtk(build.engineId);

  // 효과 전 치명타 확률. 코어·추가 능력의 조건 판정에 쓴다.
  const partial = emptyCollector();
  addEngineSecondary(partial, build);
  addSet(partial, build.set4Id, 'two', element, role, true);
  if (build.conditional !== false) addSet(partial, build.set4Id, 'four', element, role, true);
  const partialTwoIds = build.set2Ids && build.set2Ids.length ? build.set2Ids : build.set2Id ? [build.set2Id] : [];
  for (const sid of partialTwoIds) {
    if (sid && sid !== build.set4Id) addSet(partial, sid, 'two', element, role, true);
  }
  addDiscs(partial, disks, element);
  if (build.elementDmgBonus) partial.elementDmg += build.elementDmgBonus;
  for (const buff of build.buffs ?? []) add(partial, { [buff.stat]: buff.value });
  // 중간 계산은 자르지 않는다. 표시용 one()은 반환값에만 쓴다.
  const initialCritRaw = (base.critRate ?? 0) + partial.critRate;
  const initialCritRate = one(initialCritRaw);

  const baseEnergyRegen = base.energyRegen ?? 1.2;
  const c = collectorFor(
    build,
    disks,
    characterId,
    initialCritRaw,
    element,
    role,
    true,
    baseEnergyRegen,
    base.critRate ?? 0,
    base.critDmg ?? 0,
  );
  const raw = finish(base, c, engineAtk);

  // 귤복복 잠재력 1단계: 초기 공격력 2800 초과 100당 충격력 +3.4(최대 +20).
  let fufuImpactBonus = 0;
  if (characterId === 'jufufu' && (build.potential ?? 0) >= 1 && raw.atk > 2800) {
    fufuImpactBonus = Math.min(20, Math.floor((raw.atk - 2800) / 100) * 3.4);
    if (fufuImpactBonus > 0) raw.impact = Math.floor(raw.impact + fufuImpactBonus);
  }

  const cTown = collectorFor(
    build,
    disks,
    characterId,
    initialCritRaw,
    element,
    role,
    false,
    baseEnergyRegen,
    base.critRate ?? 0,
    base.critDmg ?? 0,
  );
  const townRaw = finish(base, cTown, engineAtk);

  // 디스크를 뺀 기준값. 코어 조건은 최종 치명타 기준으로 유지한다.
  const pre = collectorFor(
    build,
    [],
    characterId,
    initialCritRaw,
    element,
    role,
    true,
    baseEnergyRegen,
    base.critRate ?? 0,
    base.critDmg ?? 0,
  );
  const preDiskBase = finish(base, pre, engineAtk);

  // 벤 핵심 패시브: 초기 방어력의 46~80%를 공격력에 더한다(최종 방어력 기준 근사).
  let benCoreAtk = 0;
  if (characterId === 'ben' && (build.coreLevel ?? 6) > 0) {
    const idx = Math.max(1, Math.min(6, Math.round(build.coreLevel ?? 6))) - 1;
    const ratio = [0.46, 0.52, 0.6, 0.66, 0.72, 0.8][idx];
    benCoreAtk = Math.floor(raw.def * ratio);
    raw.atk += benCoreAtk;
    townRaw.atk += Math.floor(townRaw.def * ratio);
    preDiskBase.atk += Math.floor(preDiskBase.def * ratio);
  }

  const charFx = characterEffects({
    characterId,
    mindscape: build.mindscape ?? 0,
    coreLevel: build.coreLevel ?? 6,
    potential: build.potential ?? 0,
    energyRegen: raw.energyRegen,
    additionalAbility: build.additionalAbility !== false,
    critRate: initialCritRaw,
    element,
    critDmg: raw.critDmg,
  });
  const engFx = engineEffects(
    build.engineId,
    build.engineRank ?? 1,
    characterId,
    true,
    element,
    raw.critRate,
  );

  const set4 = findSetEffect(build.set4Id);
  const set2 = findSetEffect(build.set2Id);
  const notes = [
    ...charFx.notes,
    ...(benCoreAtk > 0 ? [`벤 핵심 패시브: 방어력 비례 공격력 +${benCoreAtk} (근사)`] : []),
    ...(fufuImpactBonus > 0
      ? [`귤복복 잠재력 1단계: 공격력 2800 초과분으로 충격력 +${fufuImpactBonus.toFixed(1)}`]
      : []),
    ...engFx.notes,
    '조건부 세트·엔진 효과는 최대 중첩 발동으로 계산합니다.',
    'HP·공격력·방어력·충격력은 최종 표시에서 버림합니다.',
  ];
  if (set4?.fourPieceConditional) notes.push(`4세트 조건: ${set4.fourPieceCondition ?? '발동 가정'}`);
  if (set4 && build.conditional === false) notes.push('4세트 조건부 효과는 꺼져 있습니다.');

  return {
    characterId,
    characterName: preset.name,
    engineName: engineName(build.engineId),
    set4Name: set4?.name ?? '없음',
    set2Name: set2?.name ?? '없음',
    base: raw,
    townBase: townRaw,
    raw,
    preDiskBase,
    initialCritRate,
    offense: {
      dmgPct: c.dmgPct,
      normalDmgPct: c.normalDmgPct,
      dazePct: c.dazePct,
      shieldPct: c.shieldPct,
      elementDmg: c.elementDmg,
      energyPct: c.energyPct,
    },
    notes,
    lines: statLines(raw, c),
    legacy: false,
  };
}

export interface CompareRow {
  label: string;
  a: number;
  b: number;
  diff: number;
  unit: string;
  /** 차이 열에만 쓰는 단위. 퍼센트 포인트(%p)처럼 값과 다를 때 지정한다. */
  diffUnit?: string;
}

export function compareTotalStats(a: TotalStats, b: TotalStats): CompareRow[] {
  const rows: CompareRow[] = [
    { label: 'HP', a: a.base.hp, b: b.base.hp, diff: b.base.hp - a.base.hp, unit: '' },
    { label: '공격력', a: a.base.atk, b: b.base.atk, diff: b.base.atk - a.base.atk, unit: '' },
    { label: '방어력', a: a.base.def, b: b.base.def, diff: b.base.def - a.base.def, unit: '' },
    { label: '충격력', a: a.base.impact, b: b.base.impact, diff: b.base.impact - a.base.impact, unit: '' },
    { label: '치명타 확률', a: a.base.critRate, b: b.base.critRate, diff: one(b.base.critRate - a.base.critRate), unit: '%', diffUnit: '%p' },
    { label: '치명타 피해', a: a.base.critDmg, b: b.base.critDmg, diff: one(b.base.critDmg - a.base.critDmg), unit: '%', diffUnit: '%p' },
    { label: '관통률', a: a.base.penRate, b: b.base.penRate, diff: one(b.base.penRate - a.base.penRate), unit: '%', diffUnit: '%p' },
    { label: '관통 수치', a: a.base.penFlat, b: b.base.penFlat, diff: b.base.penFlat - a.base.penFlat, unit: '' },
    { label: '속성 피해 보너스', a: a.offense.elementDmg, b: b.offense.elementDmg, diff: one(b.offense.elementDmg - a.offense.elementDmg), unit: '%', diffUnit: '%p' },
    { label: '피해 증가', a: a.offense.dmgPct, b: b.offense.dmgPct, diff: one(b.offense.dmgPct - a.offense.dmgPct), unit: '%', diffUnit: '%p' },
    { label: '이상 장악력', a: a.base.anomalyMastery, b: b.base.anomalyMastery, diff: b.base.anomalyMastery - a.base.anomalyMastery, unit: '' },
    { label: '이상 마스터리', a: a.base.anomalyProficiency, b: b.base.anomalyProficiency, diff: b.base.anomalyProficiency - a.base.anomalyProficiency, unit: '' },
    { label: '에너지 자동 회복', a: a.base.energyRegen, b: b.base.energyRegen, diff: two(b.base.energyRegen - a.base.energyRegen), unit: '' },
  ];
  return rows;
}
