import { describe, expect, it } from 'vitest';
import { defaultBuild, emptyDisk } from './build';
import { makePreset } from './defs';
import { applyEngineToBase } from './nanoka';
import { compareTotalStats, computeTotalStats } from './totalStats';
import type { DiskState, Preset } from './types';

function secilliaPreset(): Preset {
  const p = makePreset('p1', '세실리아');
  p.element = '바람';
  p.role = '지원';
  p.build = {
    ...defaultBuild('secillia'),
    engineId: null,
    engineRank: 5,
    mindscape: 0,
    coreLevel: 0,
    additionalAbility: false,
    set4Id: null,
    set2Id: null,
    disks: [1, 2, 3, 4, 5, 6].map(emptyDisk),
  };
  return p;
}

function disk(slot: number, mainStat: DiskState['mainStat'], level = 15): DiskState {
  return { ...emptyDisk(slot), mainStat, level };
}

describe('total stats engine', () => {
  it('matches the Nanoka level 60 base panel for character 1671', () => {
    const stats = computeTotalStats(secilliaPreset());
    expect(stats.base.hp).toBe(9125);
    expect(stats.base.atk).toBe(989);
    expect(stats.base.def).toBe(594);
    expect(stats.base.impact).toBe(83);
    expect(stats.base.critRate).toBe(31.4);
    expect(stats.base.critDmg).toBe(78.8);
    expect(stats.base.anomalyMastery).toBe(93);
    expect(stats.base.anomalyProficiency).toBe(92);
    expect(stats.base.energyRegen).toBe(1.2);
  });

  it('adds the signature engine base ATK and enhanced CRIT Rate', () => {
    const p = secilliaPreset();
    p.build = { ...p.build!, engineId: '14167', engineRank: 5 };
    const stats = computeTotalStats(p);
    // Nanoka: Base ATK 713, CRIT Rate 24% (secondary stat is fixed at all ranks).
    // R5 엔진 패시브 공격력 16%도 포함한다.
    expect(stats.base.atk).toBe(2066);
    expect(stats.base.critRate).toBe(55.4);
    expect(stats.engineName).toBe('바다 심장의 잃어버린 진주');
  });

  it('keeps the signature engine secondary at R1 while scaling its passive', () => {
    const p = secilliaPreset();
    p.build = { ...p.build!, engineId: '14167', engineRank: 1 };
    const stats = computeTotalStats(p);
    // R1 패시브 공격력 10%, 보조 스탯 치확 24%는 재련과 무관하다.
    expect(stats.base.atk).toBe(1977);
    expect(stats.base.critRate).toBe(55.4);
  });

  it('adds six discs, set effects, and a conditional four-piece effect', () => {
    const p = secilliaPreset();
    p.build = {
      ...p.build!,
      engineId: '14167',
      engineRank: 1,
      set4Id: '32900', // 그림자처럼 함께
      set2Id: '31000', // 딱따구리 일렉트로
      conditional: true,
      disks: [
        disk(1, 'hpFlat'),
        disk(2, 'atkFlat'),
        disk(3, 'defFlat'),
        disk(4, 'critRate'),
        disk(5, 'dmgWind'),
        disk(6, 'energyRegenPct'),
      ],
    };
    const stats = computeTotalStats(p);
    expect(stats.base.hp).toBe(11325);
    expect(stats.base.atk).toBe(2470);
    expect(stats.base.def).toBe(778);
    expect(stats.base.critRate).toBe(99.4);
    expect(stats.base.critDmg).toBe(78.8);
    expect(stats.base.energyRegen).toBe(1.92);
    expect(stats.offense.elementDmg).toBe(30);
    expect(stats.offense.dmgPct).toBe(40);
  });

  it('applies the core passive from final CRIT Rate and the additional ability', () => {
    const p = secilliaPreset();
    p.build = {
      ...p.build!,
      engineId: '14167',
      engineRank: 1,
      set4Id: '32900',
      set2Id: '31000',
      coreLevel: 6,
      additionalAbility: true,
      disks: [
        disk(1, 'hpFlat'),
        disk(2, 'atkFlat'),
        disk(3, 'defFlat'),
        disk(4, 'critRate'),
        disk(5, 'dmgWind'),
        disk(6, 'energyRegenPct'),
      ],
    };
    const stats = computeTotalStats(p);
    // 코어: 200 + (87.4-50)*20 = 948. 추가 능력: 이상 장악력 +74.8.
    expect(stats.base.atk).toBe(3658);
    expect(stats.base.anomalyMastery).toBe(191);
  });

  it('scales the core passive by core level instead of a flat ratio', () => {
    const p = secilliaPreset();
    p.build = { ...p.build!, coreLevel: 1 };
    // 코어 1단계 기본 공격력 보너스 117. 치확이 50% 미만이라 추가분은 없다.
    expect(computeTotalStats(p).base.atk).toBe(1106);
  });

  it('counts a set damage bonus once and keeps set energy regen separate', () => {
    const p = secilliaPreset();
    p.build = { ...p.build!, set4Id: '32800', set2Id: '33400', conditional: true };
    const stats = computeTotalStats(p);
    expect(stats.offense.dmgPct).toBe(24);
    expect(stats.offense.energyPct).toBe(20);
  });

  it('adds a 2-piece Anomaly Proficiency bonus to Anomaly Proficiency, not Mastery', () => {
    const p = secilliaPreset();
    p.build = { ...p.build!, set2Id: '31800' };
    const stats = computeTotalStats(p);
    expect(stats.base.anomalyProficiency).toBe(122);
    expect(stats.base.anomalyMastery).toBe(93);
  });

  it('counts only the elemental damage bonus that matches the character element', () => {
    const p = secilliaPreset();
    const disks = [1, 2, 3, 4, 5, 6].map(emptyDisk);
    disks[4] = { ...disks[4], mainStat: 'dmgPhysical', level: 15 };
    p.build = { ...p.build!, disks };
    expect(computeTotalStats(p).offense.elementDmg).toBe(0);

    disks[4] = { ...disks[4], mainStat: 'dmgWind' };
    expect(computeTotalStats(p).offense.elementDmg).toBe(30);
  });

  it('applies role-gated four-piece bonuses only to the matching role', () => {
    const p = secilliaPreset();
    p.role = '지원';
    p.build = { ...p.build!, set4Id: '33200', conditional: true };
    expect(computeTotalStats(p).base.critDmg).toBe(78.8);

    p.role = '격파';
    expect(computeTotalStats(p).base.critDmg).toBe(108.8);
  });

  it('excludes the four-piece stats when the conditional toggle is off', () => {
    const p = secilliaPreset();
    p.build = { ...p.build!, set4Id: '32900', conditional: false, disks: [1, 2, 3, 4, 5, 6].map(emptyDisk) };
    const stats = computeTotalStats(p);
    expect(stats.base.critRate).toBe(31.4);
    expect(stats.base.atk).toBe(989);
  });

  it('compares two presets with real calculated values', () => {
    const a = computeTotalStats(secilliaPreset());
    const p = secilliaPreset();
    p.build = { ...p.build!, engineId: '14167', engineRank: 5 };
    const b = computeTotalStats(p);
    const rows = compareTotalStats(a, b);
    expect(rows.find((r) => r.label === '공격력')?.diff).toBe(1077);
    expect(rows.find((r) => r.label === '치명타 확률')?.diff).toBe(24);
  });

  it('adds manual buffs and extra elemental damage', () => {
    const p = secilliaPreset();
    p.build = {
      ...p.build!,
      buffs: [{ id: 'b1', label: '공격력', stat: 'atkFlat', value: 100 }],
      elementDmgBonus: 10,
    };
    const stats = computeTotalStats(p);
    expect(stats.base.atk).toBe(1089);
    expect(stats.offense.elementDmg).toBe(10);
  });

  it('treats an Anomaly Mastery engine secondary as a percentage', () => {
    const p = secilliaPreset();
    p.build = { ...p.build!, engineId: '14164' };
    expect(computeTotalStats(p).base.anomalyMastery).toBe(120);
  });

  it('multiplies energy regen instead of adding a flat value', () => {
    const out = applyEngineToBase(
      { ...computeTotalStats(secilliaPreset()).base, energyRegen: 1.56 },
      {
        id: '14130',
        name: '소란한 총성과 화염',
        baseAtk: 713,
        secondary: { name: 'Energy Regen', format: '{0:0.#%}', value: 2400 },
        randRate: 15000,
      },
    );
    expect(out.energyRegen).toBeCloseTo(2.496, 3);
  });
});
