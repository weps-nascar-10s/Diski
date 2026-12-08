import { describe, expect, it } from 'vitest';
import { matchName, parseOcrText, pickBestParse } from './ocr';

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
});
