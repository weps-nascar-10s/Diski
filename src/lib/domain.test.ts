import { describe, expect, it } from 'vitest';
import { computeHits, maxRolls, maxSubstats, resolveTarget, validateDisk } from './hits';
import { analyze, analyzeWithPreset, binomialAtLeast } from './prob';
import { makeDisk, makePreset, makeProfile, makeStopRules } from './defs';
import { assess } from './badge';
import { parseOcrText } from './ocr';
import { buildPlan } from './planner';
import { computeScore } from './score';
import { runBatch, runOne } from './sim';
import { buildPresetPayload, parsePresetPayload } from './share';
import { parseRecordsCsv, recordsToCsv } from './csv';
import { makeSnapshot } from './history';
import { optionsFor } from './disk';
import { withAllSlotTargets, withSlotTarget, withTargetMode } from './preset';
import { buildRecord } from './record';
import type { DiskState, Preset, StopRules } from './types';

function testPreset(): Preset {
  const p = makePreset('p1', '테스트');
  p.valid = ['critRate', 'atkPct', 'atkFlat'];
  p.weights = { ...p.weights, critRate: 5, atkPct: 5, atkFlat: 4 };
  p.targetMode = 'uniform';
  p.uniformTarget = 5;
  p.base = {
    hp: 1000,
    atk: 1000,
    def: 100,
    impact: 100,
    critRate: 5,
    critDmg: 50,
    anomalyProficiency: 0,
    anomalyMastery: 0,
    penRate: 0,
    energyRegen: 0,
    penFlat: 0,
    enemyDef: 0,
    sheerDmg: 0,
    impulsePower: 0,
  };
  p.slotMainGoals = {};
  p.setIds = [];
  return p;
}

const profile = makeProfile('prof1');

function disk4(): DiskState {
  return {
    slot: 4,
    mainStat: 'critDmg',
    level: 0,
    initialLines: 4,
    setId: null,
    substats: [
      { id: 'critRate', rolls: 0 },
      { id: 'atkPct', rolls: 0 },
      { id: 'atkFlat', rolls: 0 },
      { id: 'hpFlat', rolls: 0 },
    ],
  };
}

describe('유효 명중 규칙', () => {
  it('유효 줄 수 + 유효 롤 합으로 계산한다', () => {
    expect(computeHits([{ id: 'critRate', rolls: 0 }, { id: 'hpFlat', rolls: 2 }], ['critRate']).hits).toBe(1);
    expect(computeHits([{ id: 'critRate', rolls: 2 }, { id: 'atkPct', rolls: 1 }, { id: 'hpFlat', rolls: 3 }], ['critRate', 'atkPct']).hits).toBe(5);
  });

  it('비유효 옵션의 롤은 명중에 포함하지 않는다', () => {
    const r = computeHits([{ id: 'hpFlat', rolls: 5 }, { id: 'defFlat', rolls: 5 }], ['critRate']);
    expect(r.hits).toBe(0);
    expect(r.validRolls).toBe(0);
  });

  it('4번째 옵션 해금 자체는 명중이 아니고, 해금 옵션이 유효일 때만 1명중이다', () => {
    const locked = computeHits([{ id: 'critRate', rolls: 0 }, { id: 'hpFlat', rolls: 0 }, { id: 'defFlat', rolls: 0 }], ['critRate', 'atkPct']);
    expect(locked.hits).toBe(1);
    const unlockedValid = computeHits(
      [
        { id: 'critRate', rolls: 0 },
        { id: 'hpFlat', rolls: 0 },
        { id: 'defFlat', rolls: 0 },
        { id: 'atkPct', rolls: 0 },
      ],
      ['critRate', 'atkPct'],
    );
    expect(unlockedValid.hits).toBe(2);
  });
});

describe('강화 레벨 정합성', () => {
  it('3줄은 +3 해금에 이벤트 1회를 쓰므로 롤 수가 하나 적다', () => {
    expect(maxRolls(0, 3)).toBe(0);
    expect(maxRolls(3, 3)).toBe(0);
    expect(maxRolls(6, 3)).toBe(1);
    expect(maxRolls(15, 3)).toBe(4);
    expect(maxRolls(3, 4)).toBe(1);
    expect(maxRolls(15, 4)).toBe(5);
    expect(maxSubstats(0, 3)).toBe(3);
    expect(maxSubstats(3, 3)).toBe(4);
    expect(maxSubstats(0, 4)).toBe(4);
  });

  it('중복·주옵션 충돌·롤 초과를 검증한다', () => {
    expect(validateDisk(disk4())).toHaveLength(0);
    const dup = disk4();
    dup.substats[1] = { id: 'critRate', rolls: 0 };
    expect(validateDisk(dup).length).toBeGreaterThan(0);
    const conflict = disk4();
    conflict.substats[0] = { id: 'critDmg', rolls: 0 };
    expect(validateDisk(conflict).length).toBeGreaterThan(0);
    const over = disk4();
    over.level = 3;
    over.substats[0].rolls = 3;
    expect(validateDisk(over).length).toBeGreaterThan(0);
  });
});

describe('확률 모델', () => {
  it('이항분포 검증값: n=5, q=0.75, ≥2 = 0.984375', () => {
    expect(binomialAtLeast(5, 0.75, 2)).toBeCloseTo(0.984375, 6);
  });

  it('4줄/3유효/+0/목표5 상태의 달성 확률은 0.984375', () => {
    const a = analyze({ disk: disk4(), valid: ['critRate', 'atkPct', 'atkFlat'], target: 5 });
    expect(a.hits).toBe(3);
    expect(a.eventsLeft).toBe(5);
    expect(a.successProb).toBeCloseTo(0.984375, 6);
    expect(a.missBudget).toBe(3);
  });

  it('목표가 높아질수록 달성 확률은 단조 감소한다', () => {
    const p4 = analyze({ disk: disk4(), valid: ['critRate', 'atkPct', 'atkFlat'], target: 4 }).successProb;
    const p5 = analyze({ disk: disk4(), valid: ['critRate', 'atkPct', 'atkFlat'], target: 5 }).successProb;
    const p6 = analyze({ disk: disk4(), valid: ['critRate', 'atkPct', 'atkFlat'], target: 6 }).successProb;
    expect(p4).toBeGreaterThanOrEqual(p5);
    expect(p5).toBeGreaterThanOrEqual(p6);
    expect(p6).toBeGreaterThanOrEqual(0);
  });

  it('3줄 해금 대기 상태를 반영한다', () => {
    const d: DiskState = {
      slot: 1,
      mainStat: 'hpFlat',
      level: 0,
      initialLines: 3,
      setId: null,
      substats: [
        { id: 'critRate', rolls: 0 },
        { id: 'atkPct', rolls: 0 },
        { id: 'atkFlat', rolls: 0 },
      ],
    };
    const a = analyze({ disk: d, valid: ['critRate', 'atkPct', 'atkFlat'], target: 6 });
    expect(a.unlockPending).toBe(true);
    expect(a.eventsLeft).toBe(5);
    expect(a.rollsLeft).toBe(4);
    expect(a.successProb).toBeGreaterThan(0);
    expect(a.successProb).toBeLessThan(1);
  });
});

describe('판정 배지', () => {
  const p = testPreset();
  const a = analyze({ disk: disk4(), valid: p.valid, target: 5 });

  it('목표 달성 시 달성 배지가 우선한다', () => {
    const b = assess(disk4(), p, { ...a, hits: 5, target: 5 });
    expect(b.id).toBe('achieved');
  });

  it('확률 구간 경계: 40% / 15% / 0%', () => {
    expect(assess(disk4(), p, { ...a, successProb: 0.4, hits: 1, target: 5, eventsLeft: 3 }).id).toBe('strong');
    expect(assess(disk4(), p, { ...a, successProb: 0.3999, hits: 1, target: 5, eventsLeft: 3 }).id).toBe('possible');
    expect(assess(disk4(), p, { ...a, successProb: 0.15, hits: 1, target: 5, eventsLeft: 3 }).id).toBe('possible');
    expect(assess(disk4(), p, { ...a, successProb: 0.1499, hits: 1, target: 5, eventsLeft: 3 }).id).toBe('discouraged');
    expect(assess(disk4(), p, { ...a, successProb: 0, hits: 1, target: 5, eventsLeft: 3 }).id).toBe('discard');
  });

  it('1차 필터 불일치는 즉시 폐기다', () => {
    const filtered = { ...p, setIds: ['set-a'] };
    const disk = { ...disk4(), setId: 'set-b' };
    const b = assess(disk, filtered, a);
    expect(b.id).toBe('discard');
    expect(b.filterFailed).toBe('set');
  });
});

describe('OCR 파서', () => {
  const cases: [string, string, number][] = [
    ['공격력 3%', 'atkPct', 3],
    ['공격력 19', 'atkFlat', 19],
    ['방어력 4.8%', 'defPct', 4.8],
    ['방어력 23', 'defFlat', 23],
    ['관통 9', 'penFlat', 9],
    ['치명타 확률 2.4%', 'critRate', 2.4],
    ['치명타 피해 4.8%', 'critDmg', 4.8],
    ['이상 마스터리 9', 'anomalyMastery', 9],
  ];

  it.each(cases)('%s → %s %d', (line, id, value) => {
    const res = parseOcrText(line);
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0].statId).toBe(id);
    expect(res.rows[0].value).toBeCloseTo(value, 4);
  });

  it('관통률은 부옵션이 아니라 주옵션 후보로 분리한다', () => {
    const res = parseOcrText('관통률 2.4%');
    expect(res.rows).toHaveLength(0);
    expect(res.mainCandidate?.statId).toBe('penRate');
  });

  it('이상 장악력은 6번 주옵션 후보로 분리한다', () => {
    const res = parseOcrText('이상 장악력 30%');
    expect(res.rows).toHaveLength(0);
    expect(res.mainCandidate?.statId).toBe('anomalyProficiencyPct');
    expect(res.mainCandidate?.value).toBe(30);
  });

  it('같은 옵션 중복 행은 하나만 유지한다', () => {
    const res = parseOcrText('공격력 19\n공격력 23');
    expect(res.rows.filter((r) => r.statId === 'atkFlat')).toHaveLength(1);
  });
});

describe('플래너', () => {
  it('실패 허용 여유와 스탑 포인트를 계산한다', () => {
    const p = testPreset();
    const a = analyze({ disk: disk4(), valid: p.valid, target: 5 });
    const plan = buildPlan(disk4(), p, profile, a);
    expect(plan.missBudget).toBe(3);
    expect(plan.maxReachable).toBe(8);
    expect(plan.stopPoints).toHaveLength(5);
    expect(plan.breakEven.pStar === null || (plan.breakEven.pStar >= 0 && plan.breakEven.pStar <= 1)).toBe(true);
    expect(plan.targetComparison.map((t) => t.target)).toEqual([4, 5, 6]);
  });

  it('프리셋 슬롯별 목표를 해석한다', () => {
    const p = testPreset();
    p.targetMode = 'perSlot';
    p.slotTargets = [1, 2, 3, 4, 5, 6];
    expect(resolveTarget(p, 1)).toBe(1);
    expect(resolveTarget(p, 5)).toBe(5);
    expect(resolveTarget(p, 5, 7)).toBe(7);
  });
});

describe('공유 · CSV', () => {
  it('프리셋 페이로드 왕복과 세트 ID 유지', () => {
    const p = testPreset();
    const set = { id: 'set-1', name: '테스트 세트', tags: ['공격'], note: '', createdAt: 1 };
    p.setIds = [set.id];
    const text = buildPresetPayload([p], [set]);
    const parsed = parsePresetPayload(text);
    expect(parsed.ok).toBe(true);
    expect(parsed.presets).toHaveLength(1);
    expect(parsed.presets[0].setIds).toEqual(['set-1']);
    expect(parsed.sets[0].id).toBe('set-1');
  });

  it('잘못된 JSON은 오류로 거부한다', () => {
    expect(parsePresetPayload('{broken').ok).toBe(false);
    expect(parsePresetPayload('{"foo":1}').ok).toBe(false);
  });

  it('CSV 왕복은 요약 기록을 복원하고 손실 경고를 남긴다', () => {
    const p = testPreset();
    const a = analyze({ disk: disk4(), valid: p.valid, target: 5 });
    const score = computeScore(disk4(), p, profile, a);
    const badge = assess(disk4(), p, a);
    const rec = buildRecord({
      name: '테스트 기록',
      notes: '메모',
      tags: ['태그'],
      origin: 'manual-calc',
      initialDisk: disk4(),
      finalDisk: disk4(),
      steps: [],
      preset: p,
      profile,
      set: undefined,
      analysis: a,
      score,
      badge,
      seed: 42,
      modelVersion: 'test',
      actualOutcome: 'keep',
    });
    const csv = recordsToCsv([rec]);
    const parsed = parseRecordsCsv(csv);
    expect(parsed.ok).toBe(true);
    expect(parsed.records).toHaveLength(1);
    expect(parsed.records[0].name).toBe('테스트 기록');
    expect(parsed.records[0].finalScore).toBe(rec.finalScore);
    expect(parsed.records[0].actualOutcome).toBe('keep');
    expect(parsed.fullRestoreCount).toBe(1);
    expect(parsed.warnings.join(' ')).toContain('원본데이터');
  });

  it('계산기 변경 이력이 있는 기록은 CSV에서도 초기 상태·유효 옵션·이력까지 복원된다', () => {
    const p = testPreset();
    const start = disk4();
    const h0 = makeSnapshot(start, p, profile, 5, '초기 상태', [], 0);
    const changed: DiskState = {
      ...start,
      level: 6,
      substats: start.substats.map((s, i) => (i < 2 ? { ...s, rolls: 1 } : s)),
    };
    const h1 = makeSnapshot(changed, p, profile, 5, '강화 +6', ['강화 +0 → +6'], 1);
    const a = analyze({ disk: changed, valid: p.valid, target: 5 });
    const score = computeScore(changed, p, profile, a);
    const badge = assess(changed, p, a);
    const rec = buildRecord({
      name: '이력 기록',
      notes: '',
      tags: ['이력'],
      origin: 'manual-calc',
      initialDisk: start,
      finalDisk: changed,
      steps: [],
      history: [h0, h1],
      preset: p,
      profile,
      set: undefined,
      analysis: a,
      score,
      badge,
      seed: 0,
      modelVersion: 'test-calc',
    });
    const csv = recordsToCsv([rec]);
    const parsed = parseRecordsCsv(csv);
    expect(parsed.ok).toBe(true);
    expect(parsed.fullRestoreCount).toBe(1);
    const restored = parsed.records[0];
    expect(restored.history).toHaveLength(2);
    expect(restored.history?.[1].disk.level).toBe(6);
    expect(restored.valid).toEqual(p.valid);
    expect(restored.initialLevel).toBe(0);
    expect(restored.initialSubstats).toEqual(start.substats);
  });

  it('부옵션 후보는 자기 자신을 포함하고 주옵션·다른 줄과 중복되지 않는다', () => {
    const disk = disk4();
    for (let i = 0; i < disk.substats.length; i += 1) {
      const opts = optionsFor(disk, i);
      expect(opts).toContain(disk.substats[i].id);
      expect(opts).not.toContain(disk.mainStat);
      for (let j = 0; j < disk.substats.length; j += 1) {
        if (j !== i) expect(opts).not.toContain(disk.substats[j].id);
      }
    }
  });

  it('원본 JSON 열이 없는 예전 CSV는 요약 복원으로 경고한다', () => {
    const header =
      '이름,날짜,슬롯,세트,주옵션,초기 부옵션,최종 부옵션,단계 수,최종 유효 명중,목표,달성,실제 결과,최종 점수,등급,프리셋,프로필,시드,모델 버전,메모';
    const row =
      '요약기록,2026-01-01T00:00:00.000Z,4,세트A,critDmg,="critRate:1 | atkPct:0",="critRate:1 | atkPct:0",0,4,5,N,,80,B,프리셋A,프로필A,0,csv,메모';
    const parsed = parseRecordsCsv(`${header}\r\n${row.replace(/="/g, '"')}`);
    expect(parsed.ok).toBe(true);
    expect(parsed.summaryCount).toBe(1);
    expect(parsed.fullRestoreCount).toBe(0);
    expect(parsed.warnings.join(' ')).toContain('요약');
  });
});

describe('프리셋 목표 모드 보존', () => {
  it('모드를 전환해도 전체 목표와 슬롯별 목표가 서로 덮어쓰지 않는다', () => {
    const p = testPreset();
    p.uniformTarget = 7;
    p.slotTargets = [1, 2, 3, 4, 5, 6];
    const perSlot = withTargetMode(p, 'perSlot');
    expect(perSlot.targetMode).toBe('perSlot');
    expect(perSlot.uniformTarget).toBe(7);
    expect(perSlot.slotTargets).toEqual([1, 2, 3, 4, 5, 6]);
    const uniform = withTargetMode(perSlot, 'uniform');
    expect(uniform.uniformTarget).toBe(7);
    expect(uniform.slotTargets).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('슬롯 값 변경·전체 채우기는 다른 슬롯과 전체 목표를 보존한다', () => {
    const p = testPreset();
    p.uniformTarget = 6;
    p.slotTargets = [1, 2, 3, 4, 5, 6];
    const one = withSlotTarget(p, 3, 8);
    expect(one.uniformTarget).toBe(6);
    expect(one.slotTargets).toEqual([1, 2, 8, 4, 5, 6]);
    const all = withAllSlotTargets(one, 4);
    expect(all.slotTargets).toEqual([4, 4, 4, 4, 4, 4]);
    expect(all.uniformTarget).toBe(6);
  });

  it('슬롯별 목표가 계산기·플래너·배지·점수에 같은 값으로 반영된다', () => {
    const p = testPreset();
    p.targetMode = 'perSlot';
    p.slotTargets = [2, 3, 4, 5, 6, 7];
    const disk = disk4();
    const a = analyzeWithPreset(disk, p);
    expect(a.target).toBe(5);
    const badge = assess(disk, p, a);
    expect(badge.probabilityText).not.toBe('필터 불일치');
    const plan = buildPlan(disk, p, profile, a);
    expect(plan.targetComparison.map((t) => t.target)).toEqual([4, 5, 6]);
    const score = computeScore(disk, p, profile, a);
    expect(score.components.find((c) => c.key === 'hits')?.detail).toContain('/ 목표 5');
  });
});

describe('시뮬레이션', () => {
  const p = testPreset();
  const rules: StopRules = { ...makeStopRules(), enabled: false };

  it('같은 시드는 같은 단계 결과를 재현한다', () => {
    const args = { disk: disk4(), preset: p, profile, target: 5, seed: 12345, rules, trackSteps: true };
    const a = runOne(args);
    const b = runOne(args);
    expect(a.run.steps.map((s) => `${s.substatId}:${s.hitsAfter}`)).toEqual(b.run.steps.map((s) => `${s.substatId}:${s.hitsAfter}`));
    expect(a.run.finalHits).toBe(b.run.finalHits);
    expect(a.run.steps.length).toBeGreaterThan(0);
  });

  it('100회 반복은 완료 수·히스토그램 합계가 일치한다', async () => {
    const res = await runBatch({ disk: disk4(), preset: p, profile, target: 5, seed: 7, rules, repeat: 100, sampleLimit: 5 });
    expect(res.completed).toBe(100);
    expect(res.histogram.reduce((acc, h) => acc + h.count, 0)).toBe(100);
    expect(res.samples).toHaveLength(5);
    expect(res.goalRate).toBeGreaterThanOrEqual(0);
    expect(res.goalRate).toBeLessThanOrEqual(1);
  });
});

describe('기본 데이터', () => {
  it('makeDisk는 4번 슬롯·4줄 기본 상태를 만든다', () => {
    const d = makeDisk(null);
    expect(d.slot).toBe(4);
    expect(d.mainStat).toBe('critRate');
    expect(d.initialLines).toBe(4);
    expect(d.substats).toHaveLength(4);
    expect(validateDisk(d)).toHaveLength(0);
  });
});
