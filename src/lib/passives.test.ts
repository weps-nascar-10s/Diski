import { describe, expect, it } from 'vitest';
import { defaultBuild, emptyDisk } from './build';
import { makePreset } from './defs';
import { characterEffects, engineEffects } from './data/characterEffects';
import { damageForBuild } from './diskCompare';
import { computeTotalStats } from './totalStats';

function presetFor(characterId: string, element: string, role: string, overrides: Record<string, unknown> = {}) {
  const preset = makePreset('p', characterId);
  preset.element = element;
  preset.role = role;
  preset.build = {
    ...defaultBuild(characterId),
    engineId: null,
    set4Id: null,
    set2Id: null,
    set2Ids: null,
    disks: [1, 2, 3, 4, 5, 6].map(emptyDisk),
    ...overrides,
  };
  return preset;
}

describe('character and engine passives', () => {
  it('uses only the selected core passive level', () => {
    const lv1 = characterEffects({
      characterId: 'idhari',
      mindscape: 0,
      coreLevel: 1,
      additionalAbility: false,
      critRate: 5,
    });
    const lv6 = characterEffects({
      characterId: 'idhari',
      mindscape: 0,
      coreLevel: 6,
      additionalAbility: false,
      critRate: 5,
    });
    expect(lv1.stats.dmgPct).toBe(58);
    expect(lv6.stats.dmgPct).toBe(100);
  });

  it('applies cumulative mindscape self stats and mods', () => {
    const fx = characterEffects({
      characterId: 'jane',
      mindscape: 6,
      coreLevel: 6,
      additionalAbility: true,
      critRate: 5,
      element: '물리',
    });
    expect(fx.stats.dmgPct).toBe(30);
    expect(fx.stats.critRate).toBe(20);
    expect(fx.stats.critDmg).toBe(40);
    expect(fx.mods.defShredPct).toBe(15);
    expect(fx.mods.anomalyDmgMultPct).toBe(18);
  });

  it('does not double count Ellen additional ability with potential 1', () => {
    const base = characterEffects({
      characterId: 'ellen',
      mindscape: 0,
      coreLevel: 6,
      potential: 0,
      additionalAbility: true,
      critRate: 19,
      element: '얼음',
    });
    const p1 = characterEffects({
      characterId: 'ellen',
      mindscape: 0,
      coreLevel: 6,
      potential: 1,
      additionalAbility: true,
      critRate: 19,
      element: '얼음',
    });
    expect(base.stats.elementDmg).toBe(30);
    expect(p1.stats.elementDmg).toBe(30);
  });

  it('converts Sunbringer initial CRIT DMG into CRIT Rate', () => {
    const fx = characterEffects({
      characterId: 'sunbringer',
      mindscape: 0,
      coreLevel: 6,
      additionalAbility: true,
      critRate: 5,
      critDmg: 100,
    });
    expect(fx.stats.critRate).toBe(75);
    expect(fx.stats.dmgPct).toBe(20);
    expect(fx.mods.defShredPct).toBe(20);
  });

  it('parses hotfix engine passives and filters element-specific stats', () => {
    const fire = engineEffects('14116', 1, 'soldier-11', true, '불');
    expect(fire.stats.impactPct).toBe(25);
    expect(fire.stats.critDmg).toBe(30);
    const physical = engineEffects('14116', 1, 'nekomata', true, '물리');
    expect(physical.stats.impactPct).toBe(25);
    expect(physical.stats.critDmg ?? 0).toBe(0);

    const chief = engineEffects('14157', 1, 'soldier-11', true, '불');
    expect(chief.stats.impactFlat).toBe(30);
    expect(chief.stats.energyFlat).toBe(0.4);
    expect(chief.stats.dmgPct).toBe(25);
    expect(chief.mods.resIgnorePct).toBe(15);
  });

  it('keeps legacy engine 14130 values and adds its DEF ignore mod', () => {
    const fx = engineEffects('14130', 1, 'soldier-11', true, '불');
    expect(fx.stats.critRate).toBe(20);
    expect(fx.mods.defShredPct).toBe(30);
  });

  it('calculates Bloodmarrow Coffer overcap CRIT Rate dynamically', () => {
    expect(engineEffects('13021', 3, 'zhu-yuan', true, '에테르', 110).stats.dmgPct).toBeCloseTo(6.4, 5);
    expect(engineEffects('13021', 3, 'zhu-yuan', true, '에테르', 200).stats.dmgPct).toBe(32);
  });

  it('adds flat energy regen and impact in total stats', () => {
    const rina0 = computeTotalStats(presetFor('rina', '전기', '지원', { mindscape: 0, coreLevel: 0 }));
    const rina4 = computeTotalStats(presetFor('rina', '전기', '지원', { mindscape: 4, coreLevel: 0 }));
    expect(rina4.base.energyRegen - rina0.base.energyRegen).toBeCloseTo(0.5, 5);

    const fufu0 = computeTotalStats(presetFor('jufufu', '불', '격파', { mindscape: 0, coreLevel: 0 }));
    const fufu6 = computeTotalStats(presetFor('jufufu', '불', '격파', { mindscape: 0, coreLevel: 6 }));
    expect(fufu6.base.impact - fufu0.base.impact).toBe(50);
  });

  it('feeds character self mods into damage comparison', () => {
    const build = (mindscape: number) => ({
      ...defaultBuild('jane'),
      engineId: null,
      set4Id: null,
      set2Id: null,
      set2Ids: null,
      mindscape,
      coreLevel: 6,
      additionalAbility: true,
      disks: [1, 2, 3, 4, 5, 6].map(emptyDisk),
    });
    const base = damageForBuild(build(0), '이상');
    const m2 = damageForBuild(build(2), '이상');
    expect(base).not.toBeNull();
    expect(m2).not.toBeNull();
    expect(m2!.raw).toBeGreaterThan(base!.raw);
  });
});
