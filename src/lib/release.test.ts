import { describe, expect, it } from 'vitest';
import { SUBSTATS, emptyBase, makePreset, makeProfile } from './defs';
import { repairDisk } from './disk';
import { maxRolls, maxSubstats, validateDisk } from './hits';
import { analyze } from './prob';
import { computeScore } from './score';
import { ASSAULT_SAMPLE, calcAssault, defenseMultiplier } from './damage';
import type { DiskState, MainStatId, Preset } from './types';

/** 재현 가능한 난수(테스트 실패 시 같은 입력을 다시 만든다). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T,>(rand: () => number, list: readonly T[]): T => list[Math.floor(rand() * list.length)];

function randomDisk(rand: () => number, level: number, initialLines: 3 | 4): DiskState {
  const slot = 1 + Math.floor(rand() * 6);
  const mainStat = pick(rand, ['hpFlat', 'atkFlat', 'defFlat', 'critRate', 'atkPct', 'dmgFire', 'penRate', 'impactPct'] as MainStatId[]);
  const ids = [...SUBSTATS.map((s) => s.id)].sort(() => rand() - 0.5).slice(0, 4);
  return repairDisk({
    slot,
    mainStat,
    level,
    initialLines,
    setId: null,
    substats: ids.map((id) => ({ id, rolls: Math.floor(rand() * 4) })),
  });
}

function blankWeights() {
  return Object.fromEntries(SUBSTATS.map((s) => [s.id, 0])) as Preset['weights'];
}

describe('출시 검사 — 0→15강 디스크 500개 계산', () => {
  it('500개 디스크를 0,3,6,9,12,15강으로 올려도 규칙과 점수가 깨지지 않는다', () => {
    const rand = rng(20261209);
    const preset = makePreset('p-release', '검사용');
    preset.base = { ...emptyBase(), atk: 2500, critRate: 5, critDmg: 50 };
    const profile = makeProfile('pr-release', '검사용');
    profile.weights = blankWeights();

    let checked = 0;
    for (let n = 0; n < 500; n += 1) {
      const initialLines = rand() < 0.5 ? 3 : 4;
      let disk = randomDisk(rand, 0, initialLines);
      for (const level of [0, 3, 6, 9, 12, 15]) {
        disk = repairDisk({ ...disk, level });
        checked += 1;

        // 1) 부옵션은 4개 이하, 중복 없음, 주옵션과 겹치지 않음
        const ids = disk.substats.map((s) => s.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids).not.toContain(disk.mainStat);
        // 2) 레벨별 줄 수와 롤 상한을 지킨다
        expect(disk.substats.length).toBe(maxSubstats(level, initialLines));
        const rolls = disk.substats.reduce((a, s) => a + s.rolls, 0);
        expect(rolls).toBeLessThanOrEqual(maxRolls(level, initialLines));
        // 3) 검증 오류 0건, 정리 결과는 다시 정리해도 같다(멱등)
        expect(validateDisk(disk)).toEqual([]);
        expect(repairDisk(disk)).toEqual(disk);
        // 4) 확률·점수는 항상 유한한 범위 안에 있다
        const target = 4;
        const analysis = analyze({ disk, valid: preset.valid, target });
        expect(analysis.successProb).toBeGreaterThanOrEqual(0);
        expect(analysis.successProb).toBeLessThanOrEqual(1);
        expect(Number.isFinite(analysis.expectedHits)).toBe(true);
        const score = computeScore(disk, preset, profile, analysis);
        expect(Number.isFinite(score.total)).toBe(true);
        expect(score.total).toBeGreaterThanOrEqual(0);
        expect(score.total).toBeLessThanOrEqual(100);
      }
    }
    expect(checked).toBe(3000);
  });
});

describe('출시 검사 — 강습 피해 계산 500건', () => {
  it('표기 데미지·치명타·방어 계수가 시트 규칙과 일치한다', () => {
    const rand = rng(777001);
    for (let n = 0; n < 500; n += 1) {
      const critRatePct = Math.round(rand() * 1000) / 10;
      const input = {
        ...ASSAULT_SAMPLE,
        charAtk: 600 + Math.round(rand() * 1200),
        engineAtk: 400 + Math.round(rand() * 800),
        diskAtkPct: Math.round(rand() * 1200) / 10,
        diskFlatAtkLines: Math.floor(rand() * 5),
        skillPct: 500 + Math.round(rand() * 6000),
        critRatePct,
        selfCritDmgPct: 50 + Math.round(rand() * 3000) / 10,
        enemyDef: 300 + Math.round(rand() * 1200),
        penRatePct: Math.round(rand() * 1000) / 10,
        penFlat: Math.floor(rand() * 120),
      };
      const r = calcAssault(input);
      expect(Number.isFinite(r.raw)).toBe(true);
      expect(r.raw).toBeGreaterThan(0);
      // 시트의 CEILING(x,1) 규칙: 소수점이 있으면 1의 자리 올림
      expect(r.damage).toBe(Math.ceil(Number(r.raw.toFixed(6))));
      expect(r.damage).toBeGreaterThanOrEqual(r.raw);

      // 스킬 계수를 2배로 하면 올림 전 값도 정확히 2배다(선형식 검산)
      const doubled = calcAssault({ ...input, skillPct: input.skillPct * 2 });
      expect(doubled.raw / r.raw).toBeCloseTo(2, 6);

      const def = defenseMultiplier({ enemyDef: input.enemyDef, penRatePct: input.penRatePct, penFlat: input.penFlat });
      expect(def.multiplier).toBeGreaterThan(0);
      expect(def.multiplier).toBeLessThanOrEqual(1);
    }
  });

  it('시트 기준 샘플은 그대로 재현된다(회귀 방지)', () => {
    const r = calcAssault(ASSAULT_SAMPLE);
    expect(r.raw).toBeCloseTo(4194126.657, 2);
    expect(r.damage).toBe(4194127);
  });
});

describe('출시 검사 — 캐릭터 비교 추천', () => {
  it('같은 명중 횟수라도 캐릭터 성향에 맞는 디스크가 더 높은 점수를 받는다', () => {
    const profile = makeProfile('pr-compare', '비교');
    profile.weights = blankWeights();

    const crit = makePreset('p-crit', '치명 캐릭터');
    crit.valid = ['critRate', 'critDmg'];
    crit.weights = { ...blankWeights(), critRate: 5, critDmg: 5 };
    crit.uniformTarget = 4;

    const anomaly = makePreset('p-anomaly', '이상 캐릭터');
    anomaly.valid = ['anomalyMastery'];
    anomaly.weights = { ...blankWeights(), anomalyMastery: 5 };
    anomaly.uniformTarget = 4;

    const critDisk: DiskState = {
      slot: 4,
      mainStat: 'critRate',
      level: 6,
      initialLines: 4,
      setId: null,
      substats: [
        { id: 'critRate', rolls: 2 },
        { id: 'critDmg', rolls: 2 },
        { id: 'atkPct', rolls: 0 },
        { id: 'atkFlat', rolls: 0 },
      ],
    };
    const anomDisk: DiskState = {
      slot: 4,
      mainStat: 'anomalyMastery',
      level: 6,
      initialLines: 4,
      setId: null,
      substats: [
        { id: 'anomalyMastery', rolls: 3 },
        { id: 'atkPct', rolls: 1 },
        { id: 'hpPct', rolls: 0 },
        { id: 'defPct', rolls: 0 },
      ],
    };

    const score = (disk: DiskState, p: Preset) =>
      computeScore(disk, p, profile, analyze({ disk, valid: p.valid, target: 4 })).total;

    expect(score(critDisk, crit)).toBeGreaterThan(score(anomDisk, crit));
    expect(score(anomDisk, anomaly)).toBeGreaterThan(score(critDisk, anomaly));
  });
});
