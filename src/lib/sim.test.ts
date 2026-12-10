import { describe, expect, it } from 'vitest';
import { makeDisk, makePreset, makeProfile, makeStopRules } from './defs';
import { computeHits, maxRolls, totalRolls } from './hits';
import { analyze } from './prob';
import { runBatch, runOne, simStateIssues } from './sim';
import type { DiskState, StopRules, SubstatId } from './types';

const profile = makeProfile('prof-sim');

function preset(valid: SubstatId[]) {
  const p = makePreset('p-sim', '시뮬 테스트');
  p.valid = valid;
  p.weights = { ...p.weights, critRate: 5, atkPct: 5, atkFlat: 3 };
  p.targetMode = 'uniform';
  p.uniformTarget = 5;
  p.setIds = [];
  p.slotMainGoals = {};
  return p;
}

function disk4(validLines = 4): DiskState {
  const all: SubstatId[] = ['critRate', 'atkPct', 'atkFlat', 'hpFlat', 'defFlat', 'anomalyMastery'];
  return {
    slot: 4,
    mainStat: 'critDmg',
    level: 0,
    initialLines: 4,
    setId: null,
    substats: all.slice(0, validLines).map((id) => ({ id, rolls: 0 })),
  };
}

function disk3(): DiskState {
  const d = disk4(3);
  return { ...d, initialLines: 3, substats: d.substats.slice(0, 3) };
}

const rulesOff: StopRules = { ...makeStopRules(), enabled: false };

describe('시뮬레이션 상태 불변식', () => {
  it('어떤 시드에서도 레벨/줄 수/롤 합계가 깨지지 않는다 (4줄)', () => {
    const p = preset(['critRate', 'atkPct']);
    for (let i = 1; i <= 60; i += 1) {
      const out = runOne({ disk: disk4(), preset: p, profile, target: 5, seed: i * 7919, rules: rulesOff, trackSteps: true });
      expect(out.finalDisk.level).toBe(15);
      expect(out.finalDisk.substats).toHaveLength(4);
      expect(totalRolls(out.finalDisk.substats)).toBe(maxRolls(15, 4));
      const ids = out.finalDisk.substats.map((s) => s.id);
      expect(new Set(ids).size).toBe(4);
      expect(ids).not.toContain(out.finalDisk.mainStat);
      expect(out.run.steps.filter((s) => s.action !== 'stop')).toHaveLength(5);
      expect(out.run.steps[out.run.steps.length - 1].level).toBeLessThanOrEqual(15);
    }
  });

  it('3줄 디스크는 첫 이벤트가 해금이고 롤은 4회만 배정된다', () => {
    const p = preset(['critRate', 'atkPct']);
    for (let i = 1; i <= 40; i += 1) {
      const out = runOne({ disk: disk3(), preset: p, profile, target: 5, seed: i * 104729, rules: rulesOff, trackSteps: true });
      const events = out.run.steps.filter((s) => s.action !== 'stop');
      expect(events).toHaveLength(5);
      expect(events[0].action).toBe('unlock');
      expect(out.finalDisk.substats).toHaveLength(4);
      expect(totalRolls(out.finalDisk.substats)).toBe(4);
      expect(out.finalDisk.substats[3].rolls).toBeGreaterThanOrEqual(0);
    }
  });

  it('스탑 룰(목표 달성)은 목표 도달 즉시 중단하고 추가 롤을 만들지 않는다', () => {
    const p = { ...preset(['critRate', 'atkPct']), uniformTarget: 2 };
    const rules: StopRules = { ...makeStopRules(), enabled: true, goalReached: true, impossible: false };
    const out = runOne({ disk: disk4(), preset: p, profile, target: 2, seed: 99, rules, trackSteps: true });
    expect(out.run.stopRule).toBe('goalReached');
    expect(out.finalDisk.level).toBe(3);
    expect(out.run.steps[out.run.steps.length - 1].action).toBe('stop');
    const analysis = analyze({ disk: out.finalDisk, valid: p.valid, target: 2 });
    expect(analysis.hits).toBeGreaterThanOrEqual(2);
  });

  it('시작 상태 진단은 잘못된 줄 수/롤 초과를 잡아낸다', () => {
    expect(simStateIssues(disk4())).toHaveLength(0);
    const badRolls = disk4();
    badRolls.level = 3;
    badRolls.substats[0].rolls = 3;
    expect(simStateIssues(badRolls).join(' ')).toContain('최대치');
    const badLines = disk3();
    badLines.level = 6;
    expect(simStateIssues(badLines).join(' ')).toContain('줄 수');
  });
});

describe('시뮬레이션 확률 구조', () => {
  it('롤 배정은 보유 부옵션 4개에 균등하다', async () => {
    const p = preset(['critRate', 'atkPct']);
    const res = await runBatch({
      disk: disk4(),
      preset: p,
      profile,
      target: 5,
      seed: 2026,
      rules: rulesOff,
      repeat: 600,
      sampleLimit: 600,
    });
    const total = Object.values(res.rollCounts).reduce((a, b) => a + b, 0);
    expect(total).toBe(3000);
    for (const id of ['critRate', 'atkPct', 'atkFlat', 'hpFlat'] as SubstatId[]) {
      const share = (res.rollCounts[id] ?? 0) / total;
      expect(share).toBeGreaterThan(0.22);
      expect(share).toBeLessThan(0.28);
    }
  });

  it('3줄 해금은 남은 후보 6종에서 균등하게 선택된다', () => {
    const p = preset(['critRate', 'atkPct']);
    const counts: Record<string, number> = {};
    const runs = 900;
    for (let i = 0; i < runs; i += 1) {
      const out = runOne({ disk: disk3(), preset: p, profile, target: 5, seed: i * 2654435761, rules: rulesOff, trackSteps: true });
      const unlock = out.run.steps.find((s) => s.action === 'unlock');
      if (unlock?.substatId) counts[unlock.substatId] = (counts[unlock.substatId] ?? 0) + 1;
    }
    // 주옵션 1 + 기존 3줄을 제외한 6종
    expect(Object.keys(counts)).toHaveLength(6);
    for (const c of Object.values(counts)) {
      expect(c / runs).toBeGreaterThan(0.13);
      expect(c / runs).toBeLessThan(0.21);
    }
  });

  it('몬테카를로 목표 달성률이 DP 확률과 일치한다 (4줄·유효 2·목표 5)', async () => {
    const p = preset(['critRate', 'atkPct']);
    const disk = disk4();
    const expected = analyze({ disk, valid: p.valid, target: 5 }).successProb;
    expect(expected).toBeCloseTo(0.5, 6); // 이항분포: 5회 중 3회 이상 성공
    const res = await runBatch({
      disk,
      preset: p,
      profile,
      target: 5,
      seed: 424242,
      rules: rulesOff,
      repeat: 1500,
      sampleLimit: 5,
    });
    expect(res.completed).toBe(1500);
    expect(Math.abs(res.goalRate - expected)).toBeLessThan(0.045);
  });

  it('모의 실행의 기대 유효 명중이 DP 기대값과 일치한다', () => {
    const p = preset(['critRate', 'atkPct']);
    const disk = disk4();
    const a0 = analyze({ disk, valid: p.valid, target: 5 });
    const expected = a0.expectedHits;
    const runs = 400;
    let sum = 0;
    for (let i = 0; i < runs; i += 1) {
      const out = runOne({ disk, preset: p, profile, target: 5, seed: i * 2246822519 + 7, rules: rulesOff, trackSteps: false });
      sum += computeHits(out.finalDisk.substats, p.valid).hits;
    }
    expect(Math.abs(sum / runs - expected)).toBeLessThan(0.12);
  });
});

describe('반복 실험 안정성', () => {
  it('중단해도 완료분 통계가 일관된다', async () => {
    const p = preset(['critRate', 'atkPct']);
    let calls = 0;
    const res = await runBatch({
      disk: disk4(),
      preset: p,
      profile,
      target: 5,
      seed: 77,
      rules: rulesOff,
      repeat: 500,
      sampleLimit: 10,
      shouldAbort: () => {
        calls += 1;
        return calls > 137;
      },
    });
    expect(res.aborted).toBe(true);
    expect(res.completed).toBe(137);
    expect(res.histogram.reduce((a, h) => a + h.count, 0)).toBe(137);
    expect(res.samples).toHaveLength(10);
    expect(res.goalRate).toBeGreaterThanOrEqual(0);
    expect(res.goalRate).toBeLessThanOrEqual(1);
    expect(res.scoreMin).toBeLessThanOrEqual(res.scoreMedian);
    expect(res.scoreMedian).toBeLessThanOrEqual(res.scoreMax);
  });

  it('반복 0회/음수 입력은 빈 결과를 반환하고 예외를 던지지 않는다', async () => {
    const p = preset(['critRate']);
    const res = await runBatch({ disk: disk4(), preset: p, profile, target: 3, seed: 1, rules: rulesOff, repeat: 0 });
    expect(res.completed).toBe(0);
    expect(res.goalRate).toBe(0);
    expect(res.histogram).toHaveLength(10);
  });
});

describe('시뮬레이션 시작 상태 방어', () => {
  it('+15 상태는 이벤트가 없어 진단에 표시된다', () => {
    const d = disk4();
    d.level = 15;
    d.substats = d.substats.map((s, i) => ({ ...s, rolls: i < 1 ? 5 : 0 }));
    expect(simStateIssues(d).join(' ')).toContain('+15');
  });

  it('makeDisk 기본 상태는 진단을 통과한다', () => {
    expect(simStateIssues(makeDisk(null))).toHaveLength(0);
  });
});
