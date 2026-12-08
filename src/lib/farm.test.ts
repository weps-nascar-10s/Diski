import { describe, expect, it } from 'vitest';
import { makeProfile, makePreset } from './defs';
import {
  enhanceFarmDisk,
  evaluateFarmDisk,
  farmMaxHits,
  generateFarmDisk,
  runFarmSimulation,
} from './farm';
import { mulberry32 } from './sim';
import { SUBSTAT_IDS } from './defs';
import type { FarmConfig } from './farm';

const preset = makePreset('p1', '파밍 테스트');
preset.valid = [...SUBSTAT_IDS];
preset.targetMode = 'uniform';
preset.uniformTarget = 5;
const profile = makeProfile('prof1');

function config(overrides: Partial<FarmConfig> = {}): FarmConfig {
  return {
    slot: 1,
    mainStat: 'hpFlat',
    initialLines: 4,
    valid: [...SUBSTAT_IDS],
    targetHits: 1,
    minGrade: null,
    ...overrides,
  };
}

describe('파밍 시뮬레이션', () => {
  it('드랍 디스크는 슬롯 주옵션과 중복 없는 초기 부옵션을 가진다', () => {
    const c = config();
    const disk = generateFarmDisk(c, mulberry32(1));
    expect(disk.slot).toBe(1);
    expect(disk.mainStat).toBe('hpFlat');
    expect(disk.level).toBe(0);
    expect(disk.initialLines).toBe(4);
    expect(disk.substats).toHaveLength(4);
    expect(new Set(disk.substats.map((s) => s.id)).size).toBe(4);
    expect(disk.substats.some((s) => s.id === disk.mainStat)).toBe(false);
  });

  it('강화는 기존 규칙으로 +15까지 진행된다', () => {
    const c = config();
    const disk = enhanceFarmDisk(generateFarmDisk(c, mulberry32(2)), mulberry32(3));
    expect(disk.level).toBe(15);
  });

  it('목표 명중과 주옵션을 모두 만족해야 성공한다', () => {
    const c = config({ targetHits: 1 });
    const disk = enhanceFarmDisk(generateFarmDisk(c, mulberry32(4)), mulberry32(5));
    expect(evaluateFarmDisk(disk, c, preset, profile).success).toBe(true);
    const wrongMain = evaluateFarmDisk({ ...disk, mainStat: 'atkFlat' }, c, preset, profile);
    expect(wrongMain.success).toBe(false);
    expect(farmMaxHits(4)).toBe(9);
    expect(farmMaxHits(3)).toBe(8);
  });

  it('반복 trial 결과의 성공률·분포·CDF가 일관된다', async () => {
    const result = await runFarmSimulation({
      config: config(),
      preset,
      profile,
      trials: 40,
      seed: 123,
      cap: 20,
    });
    expect(result.trials).toBe(40);
    expect(result.successes).toBe(40);
    expect(result.failures).toBe(0);
    expect(result.successRate).toBe(1);
    expect(result.averageRuns).toBe(1);
    expect(result.distribution.reduce((a, b) => a + b.count, 0)).toBe(40);
    expect(result.cdf.every((p, i) => i === 0 || p.probability >= result.cdf[i - 1].probability)).toBe(true);
    expect(result.cdf.at(-1)?.probability).toBe(1);
    expect(result.assumptions.join(' ')).toContain('공식 드랍 확률이 아니라');
  });

  it('도달 불가능한 목표는 성공률을 0으로 두고 실패를 보존한다', async () => {
    const result = await runFarmSimulation({
      config: config({ targetHits: 9, valid: ['critRate'] }),
      preset,
      profile,
      trials: 10,
      seed: 7,
      cap: 2,
    });
    expect(result.successes).toBe(0);
    expect(result.failures).toBe(10);
    expect(result.successRate).toBe(0);
    expect(result.averageRuns).toBeNull();
    expect(result.cdf.at(-1)?.probability).toBe(0);
  });
});
