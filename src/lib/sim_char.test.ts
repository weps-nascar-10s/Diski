import { describe, it, expect } from 'vitest';
import { analyze } from './prob';
import { computeHits, isLocked, eventsDone, candidates } from './hits';
import type { DiskState, SubstatId } from './types';

// 캐릭터 A: 치명 DPS형 (유효 부옵션 4종)
const VALID_A: SubstatId[] = ['critRate', 'critDmg', 'atkPct', 'atkFlat'];
// 캐릭터 B: 이상/생존 혼합형 (유효 부옵션 2종)
const VALID_B: SubstatId[] = ['atkPct', 'critRate'];

function simulate(disk: DiskState, valid: SubstatId[], target: number, trials = 1000): number {
  const { hits: h0, validLines: e0 } = computeHits(disk.substats, valid);
  const locked0 = isLocked(disk);
  const left0 = 5 - eventsDone(disk.level);
  const pool = candidates(disk);
  const validPool = pool.filter((c) => valid.includes(c)).length;
  const pv = pool.length > 0 ? validPool / pool.length : 0;

  let successes = 0;
  for (let t = 0; t < trials; t++) {
    let h = h0;
    let e = e0;
    let locked = locked0;
    let r = left0;
    while (r > 0 && h < target) {
      if (h + r < target) break;
      if (locked) {
        if (Math.random() < pv) { h += 1; e += 1; }
        locked = false;
        r -= 1;
      } else {
        const q = Math.min(1, e / 4);
        if (Math.random() < q) h += 1;
        r -= 1;
      }
    }
    if (h >= target) successes += 1;
  }
  return successes / trials;
}

describe('character comparison Monte Carlo (1000 trials per character)', () => {
  it('Character A (crit DPS) vs Character B (mixed), same disk, target 5', () => {
    const disk: DiskState = {
      slot: 4, mainStat: 'critRate', level: 0, initialLines: 4, setId: null,
      substats: [
        { id: 'critRate', rolls: 0 },
        { id: 'critDmg', rolls: 0 },
        { id: 'atkPct', rolls: 0 },
        { id: 'atkFlat', rolls: 0 },
      ],
    };
    const target = 5;

    const a = analyze({ disk, valid: VALID_A, target });
    const b = analyze({ disk, valid: VALID_B, target });

    const simA = simulate(disk, VALID_A, target, 1000);
    const simB = simulate(disk, VALID_B, target, 1000);

    console.log('=== Character A (crit DPS, 4 valid) ===');
    console.log('predicted:', a.successProb.toFixed(4), '| empirical:', simA.toFixed(4), '| hits:', a.hits, '| validLines:', a.validLines);
    console.log('=== Character B (mixed, 2 valid) ===');
    console.log('predicted:', b.successProb.toFixed(4), '| empirical:', simB.toFixed(4), '| hits:', b.hits, '| validLines:', b.validLines);
    console.log('=== Compare ===');
    console.log('A better than B (predicted)?', a.successProb > b.successProb, '| (empirical)?', simA > simB);

    expect(Math.abs(simA - a.successProb)).toBeLessThan(0.06);
    expect(Math.abs(simB - b.successProb)).toBeLessThan(0.06);
    expect(a.successProb).toBeGreaterThan(b.successProb);
    expect(simA).toBeGreaterThan(simB);
  });

  it('Character comparison at level +6 (locked=false), target 6', () => {
    const disk: DiskState = {
      slot: 4, mainStat: 'critRate', level: 6, initialLines: 4, setId: null,
      substats: [
        { id: 'critRate', rolls: 2 },
        { id: 'critDmg', rolls: 1 },
        { id: 'atkPct', rolls: 1 },
        { id: 'atkFlat', rolls: 0 },
      ],
    };
    const target = 6;
    const a = analyze({ disk, valid: VALID_A, target });
    const b = analyze({ disk, valid: VALID_B, target });
    const simA = simulate(disk, VALID_A, target, 1000);
    const simB = simulate(disk, VALID_B, target, 1000);
    console.log('=== Level +6: A predicted', a.successProb.toFixed(4), 'empirical', simA.toFixed(4));
    console.log('=== Level +6: B predicted', b.successProb.toFixed(4), 'empirical', simB.toFixed(4));
    expect(Math.abs(simA - a.successProb)).toBeLessThan(0.06);
    expect(Math.abs(simB - b.successProb)).toBeLessThan(0.06);
  });
});
