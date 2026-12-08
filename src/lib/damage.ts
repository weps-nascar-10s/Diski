// 데미지·강습 계산 엔진.
// 기준: 사용자가 공유한 '데미지/강습 계산기(10-15 수정)' 스프레드시트의 강공/명파/단조/이상/노말/절망 시트.
// 모든 % 입력은 UI에서 퍼센트 숫자(예: 3850, 233.4)로 받고, 계산 시 /100 한다.

export type DamageFormat = 'num' | 'x' | 'pct';

export interface DamageLine {
  label: string;
  value: number;
  format: DamageFormat;
  note?: string;
}

export interface DamageResult {
  /** Math.ceil 처리한 표기 데미지 */
  damage: number;
  /** 올림 전 최종 데미지 */
  raw: number;
  /** 계산의 기준이 되는 대표 수치(강공=컴뱃공격력, 명파=관입력, 단조=컴뱃방어력, 이상=이상마) */
  mainLabel: string;
  mainValue: number;
  breakdown: DamageLine[];
  notes: string[];
  /** 치명타가 터졌을 때의 올림 전/표기 데미지(강공 등 치명타 기대치 계산용) */
  critRaw?: number;
  critDamage?: number;
  /** 치명타가 터지지 않았을 때의 올림 전/표기 데미지 */
  nonCritRaw?: number;
  nonCritDamage?: number;
  critRatePct?: number;
  critDmgPct?: number;
}

export const pct = (v: number): number => v / 100;

/** 시트의 FLOOR(x,1)은 1의 자리 내림, CEILING(x,1)은 1의 자리 올림이다. */
export const floor1 = (v: number): number => Math.floor(v);
export const ceil1 = (v: number): number => Math.ceil(v);

/** 최종 표기 데미지: 소수점이 있으면 올림. 부동소수 오차는 6자리에서 정리한다. */
export const ceilDamage = (raw: number): number => Math.ceil(Number(raw.toFixed(6)));

export function defenseMultiplier({
  enemyDef,
  defIncreasePct = 0,
  defDecreasePct = 0,
  penRatePct = 0,
  penFlat = 0,
}: {
  enemyDef: number;
  defIncreasePct?: number;
  defDecreasePct?: number;
  penRatePct?: number;
  penFlat?: number;
}): { effectiveDef: number; multiplier: number } {
  const effectiveDef = Math.max(
    0,
    enemyDef * (1 + pct(defIncreasePct) - pct(defDecreasePct)) * (1 - pct(penRatePct)) - penFlat,
  );
  return { effectiveDef, multiplier: 794 / (794 + effectiveDef) };
}

/** baseResPct: 약점 -20 / 일반 0 / 저항 +20. resDown·resIgnore는 양수 % 입력. */
export function resistanceMultiplier(baseResPct: number, resDownPct = 0, resIgnorePct = 0): number {
  const effectiveRes = pct(baseResPct) - pct(resDownPct) - pct(resIgnorePct);
  return 1 - effectiveRes;
}

/** 치명타 기대 계수: 1 + (치확/100) * (치피/100). 치확 100%면 1 + 치피/100. */
export function critMultiplier(critRatePct: number, critDmgPct: number): number {
  return 1 + pct(critRatePct) * pct(critDmgPct);
}

/** 기본 그약배+추가 그약배는 각각 % 숫자(150, 60)로 받는다. */
export function grompyMultiplier(basePct = 150, addPct = 0): number {
  return pct(basePct + addPct);
}

export function receivedMultiplier(receivedIncreasePct = 0, receivedDecreasePct = 0): number {
  return 1 + pct(receivedIncreasePct) - pct(receivedDecreasePct);
}

function baseResult(lines: DamageLine[], notes: string[], mainLabel: string, mainValue: number, raw: number): DamageResult {
  return { damage: ceilDamage(raw), raw, mainLabel, mainValue, breakdown: lines, notes };
}

// ============================================================
// 1. 강공
// ============================================================

export interface AssaultInput {
  charAtk: number;
  engineAtk: number;
  engineAtkPct: number;
  diskAtkPct: number;
  diskFlatAtkLines: number;
  atkPctBuff: number;
  flatAtkBuff: number;
  skillPct: number;
  critRatePct: number;
  selfCritDmgPct: number;
  support1CritDmgPct: number;
  support2CritDmgPct: number;
  critDmgReductionPct: number;
  assaultCritDmgPct: number;
  gimmickCritDmgPct: number;
  enemyDef: number;
  defIncreasePct: number;
  defDecreasePct: number;
  penRatePct: number;
  penFlat: number;
  selfDmgPct: number;
  support1DmgPct: number;
  support2DmgPct: number;
  assaultDmgPct: number;
  otherDmgPct: number;
  baseResPct: number;
  resDownPct: number;
  resIgnorePct: number;
  baseGrompyPct: number;
  addGrompyPct: number;
  receivedIncreasePct: number;
  receivedDecreasePct: number;
}

export const ASSAULT_SAMPLE: AssaultInput = {
  charAtk: 938,
  engineAtk: 743,
  engineAtkPct: 0,
  diskAtkPct: 78,
  diskFlatAtkLines: 2,
  atkPctBuff: 30,
  flatAtkBuff: 1100,
  skillPct: 3850,
  critRatePct: 100,
  selfCritDmgPct: 233.4,
  support1CritDmgPct: 60,
  support2CritDmgPct: 0,
  critDmgReductionPct: 0,
  assaultCritDmgPct: 0,
  gimmickCritDmgPct: 0,
  enemyDef: 952.8,
  defIncreasePct: 0,
  defDecreasePct: 41,
  penRatePct: 0,
  penFlat: 36,
  selfDmgPct: 100,
  support1DmgPct: 55,
  support2DmgPct: 43,
  assaultDmgPct: 0,
  otherDmgPct: 0,
  baseResPct: 0,
  resDownPct: 35,
  resIgnorePct: 0,
  baseGrompyPct: 150,
  addGrompyPct: 60,
  receivedIncreasePct: 0,
  receivedDecreasePct: 0,
};

export function calcAssault(i: AssaultInput): DamageResult {
  const baseAtk = i.charAtk + i.engineAtk;
  const townAtk = floor1(baseAtk * (1 + pct(i.engineAtkPct) + pct(i.diskAtkPct)) + 19 * i.diskFlatAtkLines + 316);
  const combatAtk = townAtk * (1 + pct(i.atkPctBuff)) + i.flatAtkBuff;
  const critDmgPct =
    i.selfCritDmgPct +
    i.support1CritDmgPct +
    i.support2CritDmgPct +
    i.assaultCritDmgPct +
    i.gimmickCritDmgPct -
    i.critDmgReductionPct;
  const crit = critMultiplier(i.critRatePct, critDmgPct);
  const dmgIncrease = 1 + pct(i.selfDmgPct + i.support1DmgPct + i.support2DmgPct + i.assaultDmgPct + i.otherDmgPct);
  const def = defenseMultiplier(i);
  const res = resistanceMultiplier(i.baseResPct, i.resDownPct, i.resIgnorePct);
  const grompy = grompyMultiplier(i.baseGrompyPct, i.addGrompyPct);
  const received = receivedMultiplier(i.receivedIncreasePct, i.receivedDecreasePct);
  const raw = combatAtk * pct(i.skillPct) * def.multiplier * dmgIncrease * crit * res * grompy * received;
  const nonCritRaw = crit > 0 ? raw / crit : raw;
  const critRaw = nonCritRaw * (1 + pct(critDmgPct));

  return {
    ...baseResult(
    [
      { label: '기본공격력', value: baseAtk, format: 'num' },
      { label: '마을공격력', value: townAtk, format: 'num' },
      { label: '컴뱃공격력', value: combatAtk, format: 'num' },
      { label: '스킬계수', value: pct(i.skillPct), format: 'x' },
      { label: '방어계수', value: def.multiplier, format: 'x', note: `유효 방어력 ${def.effectiveDef.toFixed(1)}` },
      { label: '피해증가', value: dmgIncrease, format: 'x' },
      { label: '치명타계수', value: crit, format: 'x', note: `치피 ${critDmgPct.toFixed(1)}%` },
      { label: '저항계수', value: res, format: 'x' },
      { label: '그약배', value: grompy, format: 'x' },
      { label: '받는피해', value: received, format: 'x' },
    ],
    ['공격력은 시트의 마을공격력 공식(기초공×(1+공%)+19×깡공 줄+316)을 사용합니다.', '표기 데미지는 최종값을 올림합니다.'],
    '컴뱃공격력',
    combatAtk,
    raw,
    ),
    critRaw,
    critDamage: ceilDamage(critRaw),
    nonCritRaw,
    nonCritDamage: ceilDamage(nonCritRaw),
    critRatePct: i.critRatePct,
    critDmgPct,
  };
}

// ============================================================
// 2. 명파
// ============================================================

export interface MyeongpaInput {
  charAtk: number;
  engineAtk: number;
  engineAtkPct: number;
  diskAtkPct: number;
  diskFlatAtkLines: number;
  atkPctBuff: number;
  flatAtkBuff: number;
  charHp: number;
  engineHpPct: number;
  diskHpPct: number;
  diskFlatHpLines: number;
  hpPctBuff: number;
  penBuff: number;
  skillPct: number;
  critRatePct: number;
  selfCritDmgPct: number;
  support1CritDmgPct: number;
  support2CritDmgPct: number;
  critDmgReductionPct: number;
  assaultCritDmgPct: number;
  gimmickCritDmgPct: number;
  selfDmgPct: number;
  support1DmgPct: number;
  support2DmgPct: number;
  assaultDmgPct: number;
  otherDmgPct: number;
  penDmgIncreasePct: number;
  baseResPct: number;
  resDownPct: number;
  resIgnorePct: number;
  baseGrompyPct: number;
  addGrompyPct: number;
  receivedIncreasePct: number;
  receivedDecreasePct: number;
}

export const MYEONGPA_SAMPLE: MyeongpaInput = {
  charAtk: 872,
  engineAtk: 743,
  engineAtkPct: 0,
  diskAtkPct: 3,
  diskFlatAtkLines: 3,
  atkPctBuff: 0,
  flatAtkBuff: 0,
  charHp: 8373,
  engineHpPct: 30,
  diskHpPct: 76,
  diskFlatHpLines: 1,
  hpPctBuff: 20,
  penBuff: 900,
  skillPct: 2932.5,
  critRatePct: 100,
  selfCritDmgPct: 221.2,
  support1CritDmgPct: 60,
  support2CritDmgPct: 30,
  critDmgReductionPct: 0,
  assaultCritDmgPct: 0,
  gimmickCritDmgPct: 0,
  selfDmgPct: 106,
  support1DmgPct: 55,
  support2DmgPct: 63,
  assaultDmgPct: 0,
  otherDmgPct: 0,
  penDmgIncreasePct: 45,
  baseResPct: -20,
  resDownPct: 33,
  resIgnorePct: 0,
  baseGrompyPct: 150,
  addGrompyPct: 50,
  receivedIncreasePct: 0,
  receivedDecreasePct: 0,
};

export function calcMyeongpa(i: MyeongpaInput): DamageResult {
  const baseAtk = i.charAtk + i.engineAtk;
  const townAtk = floor1(baseAtk * (1 + pct(i.engineAtkPct) + pct(i.diskAtkPct)) + 19 * i.diskFlatAtkLines + 316);
  const combatAtk = townAtk * (1 + pct(i.atkPctBuff)) + i.flatAtkBuff;
  const maxHp = ceil1(i.charHp * (1 + pct(i.engineHpPct) + pct(i.diskHpPct)) + 112 * i.diskFlatHpLines + 2200);
  const basePen = floor1(townAtk * 0.3 + maxHp * 0.1);
  const penetration =
    basePen +
    (townAtk * pct(i.atkPctBuff) + i.flatAtkBuff) * 0.3 +
    maxHp * pct(i.hpPctBuff) * 0.1 +
    i.penBuff;
  const critDmgPct =
    i.selfCritDmgPct +
    i.support1CritDmgPct +
    i.support2CritDmgPct +
    i.assaultCritDmgPct +
    i.gimmickCritDmgPct -
    i.critDmgReductionPct;
  const crit = critMultiplier(i.critRatePct, critDmgPct);
  const dmgIncrease = 1 + pct(i.selfDmgPct + i.support1DmgPct + i.support2DmgPct + i.assaultDmgPct + i.otherDmgPct);
  const penIncrease = 1 + pct(i.penDmgIncreasePct);
  const res = resistanceMultiplier(i.baseResPct, i.resDownPct, i.resIgnorePct);
  const grompy = grompyMultiplier(i.baseGrompyPct, i.addGrompyPct);
  const received = receivedMultiplier(i.receivedIncreasePct, i.receivedDecreasePct);
  const raw = penetration * pct(i.skillPct) * penIncrease * dmgIncrease * crit * res * grompy * received;

  return baseResult(
    [
      { label: '기본공격력', value: baseAtk, format: 'num' },
      { label: '마을공격력', value: townAtk, format: 'num' },
      { label: '컴뱃공격력', value: combatAtk, format: 'num' },
      { label: '컴뱃체력', value: maxHp * (1 + pct(i.hpPctBuff)), format: 'num', note: `마을체력 ${maxHp.toLocaleString()}` },
      { label: '관입력', value: penetration, format: 'num', note: `기본 관입력 ${basePen.toLocaleString()}` },
      { label: '관입피해증가', value: penIncrease, format: 'x' },
      { label: '피해증가', value: dmgIncrease, format: 'x' },
      { label: '치명타계수', value: crit, format: 'x', note: `치피 ${critDmgPct.toFixed(1)}%` },
      { label: '저항계수', value: res, format: 'x' },
      { label: '그약배', value: grompy, format: 'x' },
      { label: '받는피해', value: received, format: 'x' },
    ],
    ['명파는 시트 구조대로 적 방어력 대신 관입력·관입피해증가를 사용합니다.', '표기 데미지는 최종값을 올림합니다.'],
    '관입력',
    penetration,
    raw,
  );
}

// ============================================================
// 3. 단조
// ============================================================

export interface DanjoInput {
  charDef: number;
  engineDef: number;
  engineDefPct: number;
  diskDefPct: number;
  diskFlatDefLines: number;
  defPctBuff: number;
  flatDefBuff: number;
  townCritPct: number;
  selfCritBuffPct: number;
  partyCritBuffPct: number;
  assaultCritBuffPct: number;
  townCritDmgPct: number;
  baseBreakPct: number;
  partyBreakPct: number;
  otherBreakPct: number;
  sharpPct: number;
  skillPct: number;
  enemyDef: number;
  defIncreasePct: number;
  defDecreasePct: number;
  penRatePct: number;
  penFlat: number;
  selfDmgPct: number;
  support1DmgPct: number;
  support2DmgPct: number;
  assaultDmgPct: number;
  otherDmgPct: number;
  baseResPct: number;
  resDownPct: number;
  resIgnorePct: number;
  baseGrompyPct: number;
  addGrompyPct: number;
  receivedIncreasePct: number;
  receivedDecreasePct: number;
}

export const DANJO_SAMPLE: DanjoInput = {
  charDef: 441,
  engineDef: 431,
  engineDefPct: 48,
  diskDefPct: 102.4,
  diskFlatDefLines: 0,
  defPctBuff: 0,
  flatDefBuff: 468,
  townCritPct: 65.8,
  selfCritBuffPct: 71,
  partyCritBuffPct: 0,
  assaultCritBuffPct: 19.2,
  townCritDmgPct: 88.4,
  baseBreakPct: 175,
  partyBreakPct: 20,
  otherBreakPct: 0,
  sharpPct: 12,
  skillPct: 4707.6,
  enemyDef: 952.8,
  defIncreasePct: 0,
  defDecreasePct: 0,
  penRatePct: 54,
  penFlat: 0,
  selfDmgPct: 45,
  support1DmgPct: 20,
  support2DmgPct: 38.2,
  assaultDmgPct: 0,
  otherDmgPct: 0,
  baseResPct: -20,
  resDownPct: 0,
  resIgnorePct: 0,
  baseGrompyPct: 150,
  addGrompyPct: 30,
  receivedIncreasePct: 18,
  receivedDecreasePct: 0,
};

export function calcDanjo(i: DanjoInput): DamageResult {
  const baseDef = i.charDef + i.engineDef;
  const townDef = floor1(184 + baseDef * (1 + pct(i.engineDefPct) + pct(i.diskDefPct)) + 15 * i.diskFlatDefLines);
  const combatDef = townDef * (1 + pct(i.defPctBuff)) + i.flatDefBuff;
  const combatCrit = Math.min(
    i.townCritPct + i.selfCritBuffPct + i.partyCritBuffPct + i.assaultCritBuffPct + 0.35 * i.townCritDmgPct,
    200,
  );
  const breakDmg = i.baseBreakPct + i.partyBreakPct + i.otherBreakPct;
  const rupture1 = combatCrit > 100 ? 1 + pct(breakDmg) : 1 + pct(combatCrit) * pct(breakDmg);
  const rupture2 = combatCrit > 100 ? 1 + pct(combatCrit - 100) * pct(breakDmg) : 1;
  const sharp = 1 + pct(i.sharpPct);
  const def = defenseMultiplier(i);
  const dmgIncrease = 1 + pct(i.selfDmgPct + i.support1DmgPct + i.support2DmgPct + i.assaultDmgPct + i.otherDmgPct);
  const res = resistanceMultiplier(i.baseResPct, i.resDownPct, i.resIgnorePct);
  const grompy = grompyMultiplier(i.baseGrompyPct, i.addGrompyPct);
  const received = receivedMultiplier(i.receivedIncreasePct, i.receivedDecreasePct);
  const raw = combatDef * pct(i.skillPct) * def.multiplier * rupture1 * rupture2 * sharp * dmgIncrease * res * grompy * received;

  return baseResult(
    [
      { label: '기본방어력', value: baseDef, format: 'num' },
      { label: '마을방어력', value: townDef, format: 'num' },
      { label: '컴뱃방어력', value: combatDef, format: 'num' },
      {
        label: '컴뱃치확',
        value: combatCrit,
        format: 'pct',
        note: `마을치피의 35%를 치확으로 환산: +${(0.35 * i.townCritDmgPct).toFixed(1)}%`,
      },
      { label: '컴뱃절단피해', value: breakDmg, format: 'pct' },
      { label: '1차절단', value: rupture1, format: 'x', note: combatCrit > 100 ? '치확 100% 초과 → 1+절단피해%' : '치확×절단피해' },
      { label: '2차절단', value: rupture2, format: 'x', note: combatCrit > 100 ? '100% 초과분×절단피해' : '1' },
      { label: '예리피해증가', value: sharp, format: 'x' },
      { label: '방어계수', value: def.multiplier, format: 'x', note: `유효 방어력 ${def.effectiveDef.toFixed(1)}` },
      { label: '피해증가', value: dmgIncrease, format: 'x' },
      { label: '저항계수', value: res, format: 'x' },
      { label: '그약배', value: grompy, format: 'x' },
      { label: '받는피해', value: received, format: 'x' },
    ],
    ['단조는 마을치피의 35%가 컴뱃치확에 더해지고, 100% 초과 치확은 2차절단으로 환산됩니다.', '표기 데미지는 최종값을 올림합니다.'],
    '컴뱃방어력',
    combatDef,
    raw,
  );
}

// ============================================================
// 4. 이상
// ============================================================

export interface AnomalyInput {
  charAtk: number;
  engineAtk: number;
  engineAtkPct: number;
  diskAtkPct: number;
  diskFlatAtkLines: number;
  atkPctBuff: number;
  flatAtkBuff: number;
  enemyDef: number;
  defIncreasePct: number;
  defDecreasePct: number;
  penRatePct: number;
  penFlat: number;
  selfDmgPct: number;
  support1DmgPct: number;
  support2DmgPct: number;
  assaultDmgPct: number;
  otherDmgPct: number;
  /** 시트의 이상피증 배율(예: 풍화난개 2.443). %가 아닌 배율이다. */
  anomalyDmgMult: number;
  baseResPct: number;
  resDownPct: number;
  resIgnorePct: number;
  /** 강습 전용 속저깎. 일반 속저깎과 합산한다. */
  assaultResDownPct: number;
  baseMastery: number;
  selfMastery: number;
  partyMastery: number;
  assaultMastery: number;
  anomalyCoefPct: number;
  additionalMultiplier: number;
  level: number;
  lumenEnabled: boolean;
  lumenMastery: number;
  masteryPerPoint: number;
  extraVariationPct: number;
  groggy: boolean;
  baseGrompyPct: number;
  addGrompyPct: number;
  receivedIncreasePct: number;
  receivedDecreasePct: number;
}

export const ANOMALY_SAMPLE_A: AnomalyInput = {
  charAtk: 872,
  engineAtk: 713,
  engineAtkPct: 0,
  diskAtkPct: 54,
  diskFlatAtkLines: 1,
  atkPctBuff: 0,
  flatAtkBuff: 1600,
  enemyDef: 952.8,
  defIncreasePct: 0,
  defDecreasePct: 0,
  penRatePct: 24,
  penFlat: 27,
  selfDmgPct: 63,
  support1DmgPct: 0,
  support2DmgPct: 48,
  assaultDmgPct: 0,
  otherDmgPct: 0,
  anomalyDmgMult: 2.443,
  baseResPct: 0,
  resDownPct: 0,
  resIgnorePct: 0,
  assaultResDownPct: 0,
  baseMastery: 365,
  selfMastery: 180,
  partyMastery: 0,
  assaultMastery: 70,
  anomalyCoefPct: 635,
  additionalMultiplier: 1,
  level: 60,
  lumenEnabled: true,
  lumenMastery: 703,
  masteryPerPoint: 0.02,
  extraVariationPct: 10,
  groggy: true,
  baseGrompyPct: 150,
  addGrompyPct: 0,
  receivedIncreasePct: 0,
  receivedDecreasePct: 15,
};

export const ANOMALY_SAMPLE_B: AnomalyInput = {
  ...ANOMALY_SAMPLE_A,
  diskAtkPct: 48,
  diskFlatAtkLines: 5,
  penRatePct: 0,
  penFlat: 18,
  selfDmgPct: 80,
  support2DmgPct: 48,
  anomalyDmgMult: 1.99,
  baseResPct: -20,
  baseMastery: 350,
  selfMastery: 195,
  partyMastery: 60,
  assaultMastery: 70,
  anomalyCoefPct: 1397.5,
};

export function calcAnomaly(i: AnomalyInput): DamageResult {
  const baseAtk = i.charAtk + i.engineAtk;
  const townAtk = floor1(baseAtk * (1 + pct(i.engineAtkPct) + pct(i.diskAtkPct)) + 19 * i.diskFlatAtkLines + 316);
  const combatAtk = townAtk * (1 + pct(i.atkPctBuff)) + i.flatAtkBuff;
  const def = defenseMultiplier(i);
  const dmgIncrease = 1 + pct(i.selfDmgPct + i.support1DmgPct + i.support2DmgPct + i.assaultDmgPct + i.otherDmgPct);
  const mastery = Math.max(0, i.baseMastery + i.selfMastery + i.partyMastery + i.assaultMastery);
  const masteryMult = pct(mastery);
  const levelCoeff = 1 + (i.level - 1) / 59;
  const res = resistanceMultiplier(i.baseResPct, i.resDownPct + (i.assaultResDownPct ?? 0), i.resIgnorePct);
  const variation = i.lumenEnabled ? 1 + pct(i.lumenMastery * i.masteryPerPoint + i.extraVariationPct) : 1;
  const grompy = i.groggy ? grompyMultiplier(i.baseGrompyPct, i.addGrompyPct) : 1;
  const received = receivedMultiplier(i.receivedIncreasePct, i.receivedDecreasePct);
  const coefficient = pct(i.anomalyCoefPct);
  const raw =
    combatAtk *
    def.multiplier *
    dmgIncrease *
    masteryMult *
    levelCoeff *
    i.anomalyDmgMult *
    res *
    variation *
    grompy *
    received *
    coefficient *
    i.additionalMultiplier;

  return baseResult(
    [
      { label: '마을공격력', value: townAtk, format: 'num' },
      { label: '컴뱃공격력', value: combatAtk, format: 'num' },
      { label: '방어계수', value: def.multiplier, format: 'x', note: `유효 방어력 ${def.effectiveDef.toFixed(1)}` },
      { label: '피해증가', value: dmgIncrease, format: 'x' },
      { label: '이상마', value: mastery, format: 'num', note: `배율 ${masteryMult.toFixed(4)}` },
      { label: '레벨계수', value: levelCoeff, format: 'x', note: `공격자 레벨 ${i.level}` },
      { label: '이상피증 배율', value: i.anomalyDmgMult, format: 'x' },
      { label: '저항계수', value: res, format: 'x' },
      { label: '변이계수', value: variation, format: 'x' },
      { label: '그약배', value: grompy, format: 'x' },
      { label: '받는피해', value: received, format: 'x' },
      { label: '이상계수', value: coefficient, format: 'x', note: `입력 ${i.anomalyCoefPct}%` },
      { label: '추가배율', value: i.additionalMultiplier, format: 'x' },
    ],
    [
      '이상피증 배율은 시트의 유형별 배율(예: 풍화난개 2.443)을 그대로 사용합니다.',
      '이상계수%는 100으로 나눈 배율로 적용합니다(635% → 6.35).',
      '표기 데미지는 최종값을 올림합니다.',
    ],
    '이상마',
    mastery,
    raw,
  );
}

// ============================================================
// 5. 강습전 점수
// ============================================================

const NORMAL_THRESHOLDS = [
  12, 24, 36, 48, 65, 82, 99, 116, 138, 160, 182, 204, 229, 254, 279, 304, 334, 364, 394, 424, 474, 524, 574, 624, 674, 724,
  774, 824, 874,
];
const NORMAL_SCORES = [
  1000, 2000, 3000, 4000, 5200, 6400, 7600, 8800, 10600, 12400, 14200, 16000, 18400, 20800, 23200, 25600, 28200, 30800,
  33400, 36000, 38600, 41200, 43800, 46500, 49200, 51900, 54600, 57300, 60000,
];
const DESPAIR_THRESHOLDS = [
  36, 72, 108, 144, 180, 216, 252, 288, 324, 360, 420, 480, 540, 600, 680, 780, 880, 980, 1080, 1180, 1280, 1380, 1480,
  1580,
];
const DESPAIR_SCORES = [
  750, 1500, 2250, 3000, 4000, 5000, 6000, 7000, 8500, 10000, 13500, 17000, 20500, 24000, 27500, 31000, 34500, 38000,
  41500, 45000, 48500, 52000, 56000, 60000,
];

export type AssaultMode = 'normal' | 'despair';

export interface AssaultBand {
  thresholdPct: number;
  score: number;
}

export function assaultBands(mode: AssaultMode): AssaultBand[] {
  const thresholds = mode === 'normal' ? NORMAL_THRESHOLDS : DESPAIR_THRESHOLDS;
  const scores = mode === 'normal' ? NORMAL_SCORES : DESPAIR_SCORES;
  const total = mode === 'normal' ? 874 : 1580;
  return thresholds.map((t, idx) => ({ thresholdPct: t / total, score: scores[idx] }));
}

/** 시트의 누적 체력% 구간별 점수표를 선형 보간한다. */
export function assaultDamageScore(damagePct: number, mode: AssaultMode = 'normal'): number {
  if (!Number.isFinite(damagePct) || damagePct <= 0) return 0;
  const bands = assaultBands(mode);
  if (damagePct >= 1) return 60000;
  if (damagePct <= bands[0].thresholdPct) return 0;
  for (let idx = 0; idx < bands.length - 1; idx += 1) {
    const a = bands[idx];
    const b = bands[idx + 1];
    if (damagePct > a.thresholdPct && damagePct <= b.thresholdPct) {
      return a.score + ((damagePct - a.thresholdPct) / (b.thresholdPct - a.thresholdPct)) * (b.score - a.score);
    }
  }
  return 60000;
}

export interface AssaultScoreResult {
  damagePct: number;
  damageScore: number;
  totalScore: number;
}

export function calcAssaultScore({
  bossHp,
  currentDamage,
  operationScore,
  mode,
}: {
  bossHp: number;
  currentDamage: number;
  operationScore: number;
  mode: AssaultMode;
}): AssaultScoreResult {
  const damagePct = bossHp > 0 ? currentDamage / bossHp : 0;
  const damageScore = assaultDamageScore(damagePct, mode);
  // 피해 점수는 표시·합산 단계에서 정수로 반올림한다. 구간 보간값이 39,999.99999처럼
  // 내려가도 시트의 40,000점 표기와 총점이 어긋나지 않게 한다.
  return { damagePct, damageScore, totalScore: Math.round(damageScore) + Math.round(Math.max(0, operationScore)) };
}

export interface SeasonBoss {
  name: string;
  hp: number;
}

export const ASSAULT_SEASONS: { season: number; bosses: SeasonBoss[] }[] = [
  {
    season: 1,
    bosses: [
      { name: '브랑그', hp: 76362803 },
      { name: '흰페이', hp: 58395085 },
      { name: '마리오', hp: 58049652 },
    ],
  },
  {
    season: 2,
    bosses: [
      { name: '브랑그', hp: 76362803 },
      { name: '티폰', hp: 58889396 },
      { name: '도살자', hp: 59700536 },
    ],
  },
  {
    season: 3,
    bosses: [
      { name: '매살자', hp: 85970436 },
      { name: '침식체', hp: 75669077 },
      { name: '흰페이', hp: 70074102 },
    ],
  },
  {
    season: 4,
    bosses: [
      { name: '매살자', hp: 85970436 },
      { name: '티폰', hp: 64522295 },
      { name: '마리오', hp: 69659582 },
    ],
  },
  {
    season: 5,
    bosses: [
      { name: '빨페이', hp: 70074102 },
      { name: '브랑그', hp: 89838592 },
      { name: '도살자', hp: 71640643 },
    ],
  },
  {
    season: 6,
    bosses: [
      { name: '침식체', hp: 75669077 },
      { name: '브랑그', hp: 89838592 },
      { name: '빨페이', hp: 77261189 },
    ],
  },
  {
    season: 7,
    bosses: [
      { name: '침식체', hp: 75669077 },
      { name: '흰페이', hp: 78608768 },
      { name: '티폰', hp: 79372665 },
    ],
  },
  {
    season: 8,
    bosses: [
      { name: '마리오', hp: 78367030 },
      { name: '티폰', hp: 79372665 },
      { name: '빨페이', hp: 78608768 },
    ],
  },
  {
    season: 9,
    bosses: [
      { name: '도살자', hp: 65297461 },
      { name: '브랑그', hp: 103314381 },
      { name: '침식체', hp: 75669077 },
    ],
  },
  {
    season: 10,
    bosses: [
      { name: '브랑그', hp: 110501469 },
      { name: '침식체', hp: 84885182 },
      { name: '흰페이', hp: 78608768 },
    ],
  },
  {
    season: 11,
    bosses: [
      { name: '마리오', hp: 84171995 },
      { name: '매살자', hp: 102985418 },
      { name: '티폰', hp: 82445155 },
    ],
  },
  {
    season: 12,
    bosses: [
      { name: '마리오', hp: 84171995 },
      { name: '브랑그', hp: 110501469 },
      { name: '빨페이', hp: 84672873 },
    ],
  },
];

// ============================================================
// 6. 이상계수/추가배율 도우미
// ============================================================

export type AnomalyHelperMode = '속성이상' | '혼돈' | '서리' | '난류' | '난개';

export const ANOMALY_ATTRIBUTES = ['연소', '침식', '감전', '쇄빙', '강타', '풍화'] as const;
export type AnomalyAttribute = (typeof ANOMALY_ATTRIBUTES)[number];

export const ANOMALY_ATTRIBUTE_BASE: Record<AnomalyAttribute, number> = {
  연소: 50,
  침식: 62.5,
  감전: 125,
  쇄빙: 500,
  강타: 713,
  풍화: 1250,
};

export const CHAOS_TIME_COEFF: Record<AnomalyAttribute, number> = {
  연소: 100,
  침식: 125,
  감전: 125,
  쇄빙: 7.5,
  강타: 7.5,
  풍화: 0,
};

export const TURBULENCE_BASE: Record<AnomalyAttribute | '서리', number> = {
  연소: 900,
  침식: 650,
  감전: 650,
  쇄빙: 1300,
  강타: 800,
  풍화: 0,
  서리: 0,
};

export const TURBULENCE_TIME_COEFF: Record<AnomalyAttribute | '서리', number> = {
  연소: 100,
  침식: 125,
  감전: 125,
  쇄빙: 7.5,
  강타: 7.5,
  풍화: 0,
  서리: 75,
};

export const NANGAE_PRESETS: { name: string; coefficientPct: number }[] = [
  { name: '벨리나 광역', coefficientPct: 255 },
  { name: '프로미아', coefficientPct: 635 },
  { name: '남궁우', coefficientPct: 450 },
  { name: '아리아', coefficientPct: 17.1875 },
  { name: '비비안', coefficientPct: 5.3475 },
];

export interface AnomalyHelperInput {
  mode: AnomalyHelperMode;
  attribute: AnomalyAttribute;
  /** 잔여시간(초). 내부에서 Math.floor 한다. */
  seconds: number;
  extraPct: number;
  fourSet: boolean;
  /** 난개 모드에서 직접 입력하는 최종 이상계수% */
  nanGaeCoefPct: number;
}

export const ANOMALY_HELPER_SAMPLE: AnomalyHelperInput = {
  mode: '서리',
  attribute: '침식',
  seconds: 17,
  extraPct: 0,
  fourSet: false,
  nanGaeCoefPct: 255,
};

export interface AnomalyHelperResult {
  seconds: number;
  basePct: number;
  coefficientPct: number;
  fourSetBonusPct: number;
  note: string;
}

export function calcAnomalyHelper(i: AnomalyHelperInput): AnomalyHelperResult {
  const seconds = Math.max(0, Math.floor(i.seconds));
  let basePct = 0;
  let note = '';
  if (i.mode === '속성이상') {
    basePct = ANOMALY_ATTRIBUTE_BASE[i.attribute];
    note = `${i.attribute} 1틱 기본 이상계수`;
  } else if (i.mode === '혼돈') {
    basePct = 450 + CHAOS_TIME_COEFF[i.attribute] * seconds;
    note = `혼돈 450 + ${i.attribute} 시간계수 ${CHAOS_TIME_COEFF[i.attribute]}×${seconds}초`;
  } else if (i.mode === '서리') {
    basePct = 600 + 75 * Math.min(20, seconds);
    note = `서리 600 + 75×${Math.min(20, seconds)}초(최대 20초)`;
  } else if (i.mode === '난류') {
    basePct = TURBULENCE_BASE[i.attribute] + TURBULENCE_TIME_COEFF[i.attribute] * seconds;
    note = `난류 ${i.attribute} ${TURBULENCE_BASE[i.attribute]} + ${TURBULENCE_TIME_COEFF[i.attribute]}×${seconds}초`;
  } else {
    basePct = i.nanGaeCoefPct;
    note = '난개 최종계수 직접 입력';
  }
  const fourSetBonusPct = i.fourSet ? 12 : 0;
  const coefficientPct = (basePct + i.extraPct) * (1 + fourSetBonusPct / 100);
  return { seconds, basePct, coefficientPct, fourSetBonusPct, note };
}

// ============================================================
// 7. 비교기
// ============================================================

export type CompareSlot = 'A' | 'B' | 'C' | 'D';
export const COMPARE_SLOTS: CompareSlot[] = ['A', 'B', 'C', 'D'];

export function comparePercent(damage: number, a: number): number | null {
  return a > 0 ? (damage / a) * 100 : null;
}
