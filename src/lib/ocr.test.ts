import { describe, expect, it } from 'vitest';
import { matchName, mergeParseResults, parseOcrText, pickBestParse } from './ocr';

describe('OCR 이름 매칭', () => {
  it('공격력은 % 유무에 따라 공%와 정수로 갈린다', () => {
    expect(matchName('공격력 19')?.id).toBe('atkFlat');
    expect(matchName('공격력 3%')?.id).toBe('atkPct');
    expect(matchName('HP 112')?.id).toBe('hpFlat');
    expect(matchName('HP 3%')?.id).toBe('hpPct');
  });

  it('띄어쓰기·오탈자가 있어도 가까운 옵션을 찾는다', () => {
    expect(matchName('치명타확률 2.4%')?.id).toBe('critRate');
    expect(matchName('치명타 확를 2.4%')?.id).toBe('critRate');
    expect(matchName('이상 마스터리 9')?.id).toBe('anomalyMastery');
    expect(matchName('이상 장악력 30%')?.id).toBe('anomalyProficiencyPct');
    expect(matchName('이상 장악력 30')?.id).toBe('anomalyProficiencyPct');
    expect(matchName('관통률 2.4%')?.id).toBe('penRate');
    expect(matchName('관통 9')?.id).toBe('penFlat');
  });
});

describe('OCR 행 파싱 개선', () => {
  it('쉼표 소수점과 붙여쓴 이름을 처리한다', () => {
    const res = parseOcrText('치명타피해 4,8%');
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0].statId).toBe('critDmg');
    expect(res.rows[0].value).toBeCloseTo(4.8, 4);
  });

  it('이름과 수치가 다른 줄에 있어도 연결한다', () => {
    const res = parseOcrText('치명타 확률\n2.4%');
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0].statId).toBe('critRate');
    expect(res.rows[0].value).toBeCloseTo(2.4, 4);
    expect(res.rows[0].needsReview).toBe(false);
  });

  it('이상 마스터리(피해)와 이상 장악력(축적)을 슬롯·단위에 맞게 구분한다', () => {
    const flat = parseOcrText('이상 마스터리 9');
    expect(flat.rows).toHaveLength(1);
    expect(flat.rows[0].statId).toBe('anomalyMastery');
    expect(flat.rows[0].value).toBe(9);

    const main4 = parseOcrText('이상 마스터리 92');
    expect(main4.rows).toHaveLength(0);
    expect(main4.mainCandidate?.statId).toBe('anomalyMastery');
    expect(main4.mainCandidate?.value).toBe(92);

    const main6 = parseOcrText('이상 장악력 30%');
    expect(main6.rows).toHaveLength(0);
    expect(main6.mainCandidate?.statId).toBe('anomalyProficiencyPct');
    expect(main6.mainCandidate?.value).toBe(30);
  });

  it('부옵션 상한을 넘는 퍼센트 수치는 주옵션으로 분류한다', () => {
    const res = parseOcrText('치명타 확률 24%');
    expect(res.rows).toHaveLength(0);
    expect(res.mainCandidate?.statId).toBe('critRate');
    expect(res.mainCandidate?.value).toBe(24);
  });

  it('부옵션 범위를 넘는 수치는 주옵션 후보로 분리한다', () => {
    const res = parseOcrText('치명타 피해 48%');
    expect(res.rows).toHaveLength(0);
    expect(res.mainCandidate?.statId).toBe('critDmg');
    expect(res.mainCandidate?.value).toBe(48);
    const atk = parseOcrText('공격력 30%');
    expect(atk.mainCandidate?.statId).toBe('atkPct');
  });

  it('퍼센트 전용 옵션에 %가 없으면 검토 필요로 표시한다', () => {
    const res = parseOcrText('치명타 확률 2.4');
    expect(res.rows[0].statId).toBe('critRate');
    expect(res.rows[0].needsReview).toBe(true);
  });

  it('퍼센트 옵션의 정상 범위 수치는 검토 없이 통과한다', () => {
    const res = parseOcrText('공격력 12%');
    expect(res.rows[0].statId).toBe('atkPct');
    expect(res.rows[0].needsReview).toBe(false);
  });

  it('여러 전처리 결과 중 행이 많은 파싱을 고른다', () => {
    const weak = parseOcrText('공격력 19');
    const strong = parseOcrText('공격력 19\n치명타 확률 2.4%\n관통 9');
    expect(pickBestParse([weak, strong]).rows).toHaveLength(3);
  });

  it('중복 옵션은 신뢰도가 높은 한 행만 남긴다', () => {
    const res = parseOcrText('공격력 19\n공격력 23');
    expect(res.rows.filter((r) => r.statId === 'atkFlat')).toHaveLength(1);
  });

  it('게임 UI의 레벨·등급·슬롯·강화 텍스트를 무시한다', () => {
    const res = parseOcrText('S급\nLv. 15\n4번\n+15\n치명타 확률 2.4%\n공격력 19');
    expect(res.rows.map((r) => r.statId)).toEqual(['critRate', 'atkFlat']);
    expect(res.warnings).toHaveLength(0);
  });

  it('옵션명이 두 줄로 쪼개져도 합쳐서 읽는다', () => {
    expect(parseOcrText('이상\n마스터리 9').rows[0]).toMatchObject({
      statId: 'anomalyMastery',
      value: 9,
    });
    expect(parseOcrText('치명타\n확률 2.4%').rows[0]).toMatchObject({
      statId: 'critRate',
      value: 2.4,
    });
    expect(parseOcrText('이상\n장악력 30%').mainCandidate).toMatchObject({
      statId: 'anomalyProficiencyPct',
      value: 30,
    });
  });

  it('한 줄에 두 옵션이 여러 칸 공백으로 붙어 있어도 나눈다', () => {
    const res = parseOcrText('공격력 19    치명타 확률 2.4%');
    expect(res.rows.map((r) => r.statId)).toEqual(['atkFlat', 'critRate']);
  });

  it('숫자 사이에 낀 공백과 퍼센트 공백을 정규화한다', () => {
    const res = parseOcrText('치명타 확률 2 . 4 %');
    expect(res.rows[0].statId).toBe('critRate');
    expect(res.rows[0].value).toBeCloseTo(2.4, 4);
    expect(res.rows[0].needsReview).toBe(false);
  });

  it('서로 다른 크롭의 결과를 합쳐 누락된 옵션을 보완한다', () => {
    const detail = parseOcrText('치명타 확률 2.4%\n공격력 19');
    const wide = parseOcrText('관통 9\n공격력 23');
    const merged = mergeParseResults([detail, wide]);
    expect(merged.rows).toHaveLength(3);
    expect(merged.rows.find((r) => r.statId === 'penFlat')?.value).toBe(9);
    expect(merged.rows.find((r) => r.statId === 'atkFlat')?.value).toBe(19);
  });

  it('여러 크롭 중 하나만 주옵션을 읽어도 주옵션 후보를 유지한다', () => {
    const weak = parseOcrText('공격력 19');
    const main = parseOcrText('치명타 피해 48%');
    expect(mergeParseResults([weak, main]).mainCandidate?.statId).toBe('critDmg');
  });

  it('주옵션으로 판정된 옵션은 부옵션 목록에서 제거한다', () => {
    const main = parseOcrText('이상 마스터리 92\n공격력 19');
    const sub = parseOcrText('이상 마스터리 9\n관통 9');
    const merged = mergeParseResults([main, sub]);
    expect(merged.mainCandidate?.statId).toBe('anomalyMastery');
    expect(merged.rows.map((r) => r.statId)).toEqual(['atkFlat', 'penFlat']);
  });
});
