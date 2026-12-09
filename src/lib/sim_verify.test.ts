import { describe, it, expect } from 'vitest';
import { analyze } from './prob';
import { computeHits, isLocked, eventsDone, candidates } from './hits';
import { makeDisk } from './defs';
import type { DiskState, SubstatId } from './types';

const VALID: SubstatId[] = ['atkPct', 'critRate', 'critDmg', 'atkFlat'];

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

describe('probability calculator Monte Carlo (1000 trials per disk)', () => {
  it('Disk A (4 valid lines, level 0) vs Disk B (2 valid lines, level 0)', () => {
    const diskA: DiskState = {
      slot: 4, mainStat: 'critRate', level: 0, initialLines: 4, setId: null,
      substats: [
        { id: 'atkPct', rolls: 0 },
        { id: 'critRate', rolls: 0 },
        { id: 'critDmg', rolls: 0 },
        { id: 'atkFlat', rolls: 0 },
      ],
    };
    const diskB: DiskState = {
      slot: 4, mainStat: 'critRate', level: 0, initialLines: 4, setId: null,
      substats: [
        { id: 'atkPct', rolls: 0 },
        { id: 'critRate', rolls: 0 },
        { id: 'hpPct', rolls: 0 },
        { id: 'defPct', rolls: 0 },
      ],
    };
    const target = 5;

    const a = analyze({ disk: diskA, valid: VALID, target });
    const b = analyze({ disk: diskB, valid: VALID, target });

    const simA = simulate(diskA, VALID, target, 1000);
    const simB = simulate(diskB, VALID, target, 1000);

    console.log('=== Disk A (4 valid) ===');
    console.log('predicted successProb:', a.successProb.toFixed(4), '| empirical:', simA.toFixed(4), '| hits:', a.hits, '| eventsLeft:', a.eventsLeft);
    console.log('=== Disk B (2 valid) ===');
    console.log('predicted successProb:', b.successProb.toFixed(4), '| empirical:', simB.toFixed(4), '| hits:', b.hits, '| eventsLeft:', b.eventsLeft);
    console.log('=== Compare ===');
    console.log('A predicted better than B?', a.successProb > b.successProb, '| A empirical better?', simA > simB);

    // tolerance: within 6% (sampling noise for 1000 trials ~3%)
    expect(Math.abs(simA - a.successProb)).toBeLessThan(0.06);
    expect(Math.abs(simB - b.successProb)).toBeLessThan(0.06);
    // Disk A should be strictly better
    expect(a.successProb).toBeGreaterThan(b.successProb);
    expect(simA).toBeGreaterThan(simB);
  });

  it('Single disk evaluation (3-line locked, level 0)', () => {
    const disk: DiskState = {
      slot: 4, mainStat: 'critRate', level: 0, initialLines: 3, setId: null,
      substats: [
        { id: 'atkPct', rolls: 0 },
        { id: 'critRate', rolls: 0 },
        { id: 'hpPct', rolls: 0 },
      ],
    };
    const target = 4;
    const an = analyze({ disk, valid: VALID, target });
    const sim = simulate(disk, VALID, target, 1000);
    console.log('=== Single disk (3-line locked) ===');
    console.log('predicted:', an.successProb.toFixed(4), '| empirical:', sim.toFixed(4), '| hits:', an.hits, '| eventsLeft:', an.eventsLeft, '| unlockPending:', an.unlockPending);
    expect(Math.abs(sim - an.successProb)).toBeLessThan(0.06);
  });
});
