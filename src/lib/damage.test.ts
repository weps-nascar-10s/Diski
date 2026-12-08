import { describe, expect, it } from 'vitest';
import {
  ANOMALY_HELPER_SAMPLE,
  ANOMALY_SAMPLE_A,
  ANOMALY_SAMPLE_B,
  ASSAULT_SAMPLE,
  DANJO_SAMPLE,
  MYEONGPA_SAMPLE,
  assaultDamageScore,
  calcAnomaly,
  calcAnomalyHelper,
  calcAssault,
  calcAssaultScore,
  calcDanjo,
  calcMyeongpa,
  comparePercent,
  defenseMultiplier,
  resistanceMultiplier,
} from './damage';

describe('데미지 계산 — 시트 샘플 재현', () => {
  it('강공: 4,194,126.657 → 4,194,127', () => {
    const r = calcAssault(ASSAULT_SAMPLE);
    expect(r.raw).toBeCloseTo(4194126.657, 2);
    expect(r.damage).toBe(4194127);
    expect(r.mainValue).toBeCloseTo(5449.8, 6);
    // 치확 100% 샘플에서는 기대 데미지 = 치명타 적중 데미지
    expect(r.critDamage).toBe(r.damage);
    expect(r.nonCritDamage).toBe(Math.ceil(r.raw / (1 + 2.934)));
  });

  it('명파: 6,686,517.347 → 6,686,518', () => {
    const r = calcMyeongpa(MYEONGPA_SAMPLE);
    expect(r.raw).toBeCloseTo(6686517.347, 2);
    expect(r.damage).toBe(6686518);
    expect(r.mainValue).toBeCloseTo(3857.22, 6);
  });

  it('단조: 3,966,179.326 → 3,966,180', () => {
    const r = calcDanjo(DANJO_SAMPLE);
    expect(r.raw).toBeCloseTo(3966179.326, 1);
    expect(r.damage).toBe(3966180);
    expect(r.mainValue).toBe(2835);
  });

  it('이상 A: 1,483,577.899 → 1,483,578', () => {
    const r = calcAnomaly(ANOMALY_SAMPLE_A);
    expect(r.raw).toBeCloseTo(1483577.899, 1);
    expect(r.damage).toBe(1483578);
    expect(r.mainValue).toBe(615);
  });

  it('이상 B: 3,250,576.084 → 3,250,577', () => {
    const r = calcAnomaly(ANOMALY_SAMPLE_B);
    expect(r.raw).toBeCloseTo(3250576.084, 1);
    expect(r.damage).toBe(3250577);
  });

  it('이상 강습 속저깎은 일반 속저깎과 합산한다', () => {
    const base = calcAnomaly({ ...ANOMALY_SAMPLE_A, baseResPct: 0, resDownPct: 10, assaultResDownPct: 0 });
    const assault = calcAnomaly({ ...ANOMALY_SAMPLE_A, baseResPct: 0, resDownPct: 10, assaultResDownPct: 20 });
    expect(assault.raw / base.raw).toBeCloseTo(1.3 / 1.1, 10);
  });
});

describe('데미지 계산 — 방어/저항/퍼센트 규칙', () => {
  it('방어계수는 794 기준과 유효 방어력 0 하한을 쓴다', () => {
    const d = defenseMultiplier({ enemyDef: 952.8, defIncreasePct: 0, defDecreasePct: 41, penRatePct: 0, penFlat: 36 });
    expect(d.effectiveDef).toBeCloseTo(526.152, 6);
    expect(d.multiplier).toBeCloseTo(0.6014458941, 8);
    expect(defenseMultiplier({ enemyDef: 100, defDecreasePct: 1000 }).effectiveDef).toBe(0);
  });

  it('저항계수: 약점 -20%, 속저깎 35% → 1.55 / 일반 0% → 1.35', () => {
    expect(resistanceMultiplier(0, 35)).toBeCloseTo(1.35, 8);
    expect(resistanceMultiplier(-20, 35)).toBeCloseTo(1.55, 8);
    expect(resistanceMultiplier(-20, 0)).toBeCloseTo(1.2, 8);
    expect(resistanceMultiplier(20, 0)).toBeCloseTo(0.8, 8);
    expect(resistanceMultiplier(0, 0, 25)).toBeCloseTo(1.25, 8);
  });
});

describe('강습전 점수와 비교기', () => {
  it('노말 89.4059% → 피해 점수 55,000 + 조작 5,000 = 60,000', () => {
    const score = assaultDamageScore(0.8940588185, 'normal');
    expect(score).toBeCloseTo(55000, 1);
    const total = calcAssaultScore({
      bossHp: 193367299,
      currentDamage: 172881738.9,
      operationScore: 5000,
      mode: 'normal',
    });
    expect(total.damagePct).toBeCloseTo(0.8940588185, 8);
    expect(total.damageScore).toBeCloseTo(55000, 1);
    expect(total.totalScore).toBe(60000);
  });

  it('절망 65.6419% → 피해 점수 40,000 + 조작 5,000 = 45,000', () => {
    const total = calcAssaultScore({
      bossHp: 360736662,
      currentDamage: 236794590.1,
      operationScore: 5000,
      mode: 'despair',
    });
    expect(total.damagePct).toBeCloseTo(0.6564195298, 8);
    expect(total.damageScore).toBeCloseTo(40000, 1);
    expect(total.totalScore).toBe(45000);
  });

  it('절망 정수 딜량 샘플도 부동소수 오차 없이 45,000', () => {
    const total = calcAssaultScore({
      bossHp: 360736662,
      currentDamage: 236794590,
      operationScore: 5000,
      mode: 'despair',
    });
    expect(total.damageScore).toBeCloseTo(40000, 1);
    expect(total.totalScore).toBe(45000);
  });

  it('비교기 A 기준 백분율', () => {
    expect(comparePercent(12345, 12345)).toBeCloseTo(100, 8);
    expect(comparePercent(15000, 12345)).toBeCloseTo(121.5066828, 6);
    expect(comparePercent(12300, 12345)).toBeCloseTo(99.6354799, 6);
    expect(comparePercent(1, 0)).toBeNull();
  });
});

describe('이상계수 도우미', () => {
  it('서리 17초 = 600 + 75×17 = 1,875%', () => {
    const r = calcAnomalyHelper({ ...ANOMALY_HELPER_SAMPLE, mode: '서리', seconds: 17 });
    expect(r.seconds).toBe(17);
    expect(r.coefficientPct).toBeCloseTo(1875, 8);
  });

  it('잔여시간은 내림 처리한다(9.4 → 9초)', () => {
    const r = calcAnomalyHelper({ mode: '혼돈', attribute: '연소', seconds: 9.4, extraPct: 0, fourSet: false, nanGaeCoefPct: 0 });
    expect(r.seconds).toBe(9);
    expect(r.coefficientPct).toBe(450 + 100 * 9);
  });

  it('4돌 +12%는 시트 기준 광휘 모드에만 적용한다', () => {
    const normal = calcAnomalyHelper({ mode: '속성이상', attribute: '풍화', seconds: 0, extraPct: 0, fourSet: true, nanGaeCoefPct: 0 });
    expect(normal.coefficientPct).toBe(1250);
    expect(normal.fourSetBonusPct).toBe(0);

    const glimmer = calcAnomalyHelper({ mode: '광휘', attribute: '풍화', seconds: 0, extraPct: 0, fourSet: true, nanGaeCoefPct: 0, glimmerBasePct: 100, glimmerMastery: 0 });
    expect(glimmer.coefficientPct).toBeCloseTo(112, 8);
    expect(glimmer.fourSetBonusPct).toBe(12);
  });

  it('난개 캐릭터·스탯 보정을 적용한다', () => {
    const namgung = calcAnomalyHelper({
      mode: '난개',
      attribute: '풍화',
      seconds: 0,
      extraPct: 0,
      fourSet: false,
      nanGaeCoefPct: 0,
      nanGaeCharacter: '남궁우',
      nanGaeAttribute: '풍화',
    });
    expect(namgung.basePct).toBeCloseTo(450, 8);

    const aria = calcAnomalyHelper({
      mode: '난개',
      attribute: '침식',
      seconds: 0,
      extraPct: 0,
      fourSet: false,
      nanGaeCoefPct: 0,
      nanGaeCharacter: '아리아',
      nanGaeAttribute: '침식',
      nanGaeStat: 253,
    });
    expect(aria.basePct).toBeCloseTo(434.84375, 8);
  });

  it('지속시간 보너스를 더한 뒤 내림 처리한다', () => {
    const r = calcAnomalyHelper({ mode: '혼돈', attribute: '연소', seconds: 9.4, bonusSeconds: 3, extraPct: 0, fourSet: false, nanGaeCoefPct: 0 });
    expect(r.seconds).toBe(12);
  });
});

describe('컴뱃 직접 입력과 유형별 추가 피해', () => {
  it('전투 공격력 직접 입력은 자동 계산값을 대체한다', () => {
    const base = calcAssault(ASSAULT_SAMPLE);
    const manual = calcAssault({ ...ASSAULT_SAMPLE, manualCombatAtk: 6000 });
    expect(manual.mainValue).toBe(6000);
    expect(manual.raw / base.raw).toBeCloseTo(6000 / base.mainValue, 8);
  });

  it('이상 유형별 추가 피해는 별도 배율로 합산한다', () => {
    const base = calcAnomaly(ANOMALY_SAMPLE_A);
    const bonus = calcAnomaly({ ...ANOMALY_SAMPLE_A, bonusAnomalyPct: 100 });
    expect(bonus.raw / base.raw).toBeCloseTo(2, 8);
  });
});
