import { substatMeta, SUBSTATS, SUBSTAT_IDS } from './defs';
import type { DiskState, EfficiencyResult, OptionValue, Preset, SubstatId } from './types';

const addRolls = (disk: DiskState) => {
  const out = {} as Record<SubstatId, number>;
  for (const id of SUBSTAT_IDS) out[id] = 0;
  for (const s of disk.substats) {
    if (out[s.id] != null) out[s.id] += s.rolls * substatMeta(s.id).roll;
  }
  return out;
};

const rel = (gain: number, total: number) => (total > 0 ? gain / total : 0);

/**
 * 스탯 효율 엔진.
 * 모든 수치는 사용자가 입력한 기초 스탯과 "추정 기본 롤 값"으로 계산하며, 인게임 공식 확정치가 아니다.
 * 메인 옵션의 실제 수치는 입력 범위 밖이므로 반영하지 않는다(카드에 명시).
 */
export function statEfficiency(preset: Preset, disk: DiskState): EfficiencyResult {
  const totals = addRolls(disk);
  const b = preset.base;
  const hasAtk = b.atk > 0;
  const hasDef = b.def > 0;
  const hasHp = b.hp > 0;
  const hasCrit = b.critDmg > 0;

  const atkPctVal = totals.atkPct;
  const atkFlatVal = totals.atkFlat;
  const atkTotal = Math.max(1, b.atk * (1 + atkPctVal / 100) + atkFlatVal);
  const pctRoll = 3;
  const flatRoll = 19;
  const pctAbs = (b.atk * pctRoll) / 100;
  const flatAbs = flatRoll;
  const atkBreakEven = (100 * flatRoll) / pctRoll;

  const hpPctVal = totals.hpPct;
  const hpTotal = Math.max(1, b.hp * (1 + hpPctVal / 100) + totals.hpFlat);
  const defPctVal = totals.defPct;
  const defTotal = Math.max(1, b.def * (1 + defPctVal / 100) + totals.defFlat);

  const defPctRoll = 4.8;
  const defFlatRoll = 23;
  const defPctAbs = (b.def * defPctRoll) / 100;
  const defBreakEven = (100 * defFlatRoll) / defPctRoll;

  const penRateRoll = 2.4;
  const penFlatRoll = 9;
  const enemyDef = b.enemyDef;
  const penBreakEven = (100 * penFlatRoll) / penRateRoll;
  const rateVal = b.penRate;
  const flatVal = b.penFlat + totals.penFlat;
  const eff0 = Math.max(0, enemyDef * (1 - rateVal / 100) - flatVal);
  const penApplicable = enemyDef > 0;
  const rateGain = penApplicable ? (enemyDef * penRateRoll) / 100 : null;
  const flatGain = penApplicable ? penFlatRoll : null;

  const cr = b.critRate + totals.critRate;
  const cd = b.critDmg + totals.critDmg;
  const critExp = 1 + (Math.min(cr, 100) / 100) * (cd / 100);
  const crGain = !hasCrit ? null : cr >= 100 ? 0 : ((cd / 10000) * 2.4) / critExp;
  const cdGain = !hasCrit ? null : ((Math.min(cr, 100) / 10000) * 4.8) / critExp;

  const options: OptionValue[] = SUBSTATS.map((meta) => {
    const roll = meta.roll;
    let gain: number | null = null;
    let note = '';
    switch (meta.id) {
      case 'atkPct':
        gain = hasAtk ? rel((b.atk * roll) / 100, atkTotal) : null;
        note = hasAtk ? `기초 공격력 ${b.atk} 기준 1롤 = +${((b.atk * roll) / 100).toFixed(1)}` : '기초 공격력 미입력 — 효율을 계산하지 않습니다';
        break;
      case 'atkFlat':
        gain = hasAtk ? rel(roll, atkTotal) : null;
        note = hasAtk ? `1롤 = +${roll}` : '기초 공격력 미입력 — 효율을 계산하지 않습니다';
        break;
      case 'critRate':
        gain = !hasCrit ? null : cr >= 100 ? 0 : ((cd / 10000) * roll) / critExp;
        note = !hasCrit
          ? '치명타 피해 미입력 — 효율을 계산하지 않습니다'
          : cr >= 100
            ? '치명타 확률 100% 이상: 초과분 효율 0'
            : `치명타 피해 ${cd.toFixed(0)}% 기준`;
        break;
      case 'critDmg':
        gain = !hasCrit ? null : ((Math.min(cr, 100) / 10000) * roll) / critExp;
        note = hasCrit ? `치명타 확률 ${Math.min(cr, 100).toFixed(0)}% 기준` : '치명타 피해 미입력 — 효율을 계산하지 않습니다';
        break;
      case 'hpPct':
        gain = hasHp ? rel((b.hp * roll) / 100, hpTotal) : null;
        note = hasHp ? '생존 지표(피해 기여 공식 미확인)' : '기초 HP 미입력 — 효율을 계산하지 않습니다';
        break;
      case 'hpFlat':
        gain = hasHp ? rel(roll, hpTotal) : null;
        note = hasHp ? '생존 지표(피해 기여 공식 미확인)' : '기초 HP 미입력 — 효율을 계산하지 않습니다';
        break;
      case 'defPct':
        gain = hasDef ? rel((b.def * roll) / 100, defTotal) : null;
        note = hasDef ? '생존 지표(피해 기여 공식 미확인)' : '기초 방어력 미입력 — 효율을 계산하지 않습니다';
        break;
      case 'defFlat':
        gain = hasDef ? rel(roll, defTotal) : null;
        note = hasDef ? '생존 지표(피해 기여 공식 미확인)' : '기초 방어력 미입력 — 효율을 계산하지 않습니다';
        break;
      case 'anomalyMastery':
        gain = null;
        note = '피해 기여 공식 미확인 — 효율 순위에서 제외';
        break;
      case 'penFlat':
        gain = penApplicable ? penFlatRoll / Math.max(1, enemyDef * (1 - rateVal / 100)) : null;
        note = penApplicable ? '적 방어력 감소분 기준(추정)' : '적 방어력 입력 필요';
        break;
      default:
        break;
    }
    return {
      id: meta.id,
      label: meta.label,
      axis: meta.axis,
      relGain: gain != null && Number.isFinite(gain) ? gain : null,
      perRollLabel: meta.kind === 'percent' ? `+${roll}%` : `+${roll}`,
      note,
    };
  });

  const ranked = options
    .filter((o) => o.relGain != null && o.axis !== 'survival' && o.axis !== 'anomaly')
    .sort((a, c) => (c.relGain ?? 0) - (a.relGain ?? 0));
  const max = ranked.length ? ranked[0].relGain ?? 0 : 0;
  const flags = ranked
    .filter((o) => !preset.valid.includes(o.id) && max > 0 && (o.relGain ?? 0) >= max * 0.6)
    .map((o, i) => ({
      id: o.id,
      label: o.label,
      relGain: o.relGain ?? 0,
      reason: `유효 체크는 안 되어 있지만 1롤당 기대 피해 증가가 ${((o.relGain ?? 0) * 100).toFixed(2)}%로 공격 계열 ${i + 1}위입니다(추정).`,
    }));

  return {
    atk: {
      base: b.atk,
      pctRoll,
      flatRoll,
      breakEvenBase: atkBreakEven,
      pctGain: pctAbs,
      flatGain: flatAbs,
      better: pctAbs >= flatAbs ? 'pct' : 'flat',
      note: hasAtk
        ? `손익분기 기초 공격력 ${atkBreakEven.toFixed(0)} — 그보다 높으면 공격력% 1롤(+${pctAbs.toFixed(1)})이 고정 공격력 1롤(+${flatAbs})보다 큽니다.`
        : '기초 공격력이 비어 있어 공격력%와 고정 공격력 비교를 계산하지 않습니다. 기본 수치를 입력하면 자동 계산됩니다.',
    },
    def: {
      base: b.def,
      pctRoll: defPctRoll,
      flatRoll: defFlatRoll,
      breakEvenBase: defBreakEven,
      better: defPctAbs >= defFlatRoll ? 'pct' : 'flat',
      note: hasDef
        ? `생존 비교용. 손익분기 기초 방어력 ${defBreakEven.toFixed(0)}(추정).`
        : '기초 방어력이 비어 있어 방어력%와 고정 방어력 비교를 계산하지 않습니다.',
    },
    pen: {
      rateRoll: penRateRoll,
      flatRoll: penFlatRoll,
      breakEvenDef: penBreakEven,
      enemyDef,
      applicable: penApplicable,
      rateGain,
      flatGain,
      note: penApplicable
        ? `적 방어력 ${enemyDef} 기준: 관통률 1롤은 방어력 -${(rateGain ?? 0).toFixed(1)}, 관통 수치 1롤은 -${flatGain}. 현재 유효 방어력 ${eff0.toFixed(1)}.`
        : `관통률 1롤 +${penRateRoll}%p · 관통 수치 1롤 +${penFlatRoll}. 적 방어력은 미확인 항목이라 피해 감소량 비교는 계산하지 않습니다.`,
    },
    crit: {
      cr,
      cd,
      expMult: critExp,
      crGain,
      cdGain,
      note: hasCrit
        ? `현재 치명타 기대 배율 ${critExp.toFixed(3)}. 가치비(치명타 피해/치명타 확률) = ${(cr > 0 ? cd / cr : 0).toFixed(2)}.`
        : '치명타 수치가 비어 있어 기대 배율을 계산하지 않습니다.',
    },
    options,
    flags,
    assumptions: [
      '롤 수치는 추정 기본값(치명타 확률 2.4 / 치명타 피해 4.8 / 공격력% 3 / 공격력 19 / HP% 3 / HP 112 / 방어력% 4.8 / 방어력 23 / 이상 마스터리 9 / 관통 수치 9)',
      '메인 옵션의 실제 수치는 반영하지 않습니다(직접 확인 필요)',
      '관통-방어 피해 공식은 미확인 — 적 방어력이 없으면 피해 감소량 비교를 계산하지 않습니다',
      '이상 마스터리·충격력·이상 장악력·에너지 자동 회복은 피해 기여 공식 미확인으로 효율 순위에서 제외합니다',
      '기본 수치는 입력한 항목만 사용하며, 미입력(0) 항목은 효율을 계산하지 않습니다',
    ],
  };
}

export function efficiencyRows(preset: Preset, disk: DiskState) {
  return statEfficiency(preset, disk).options;
}
