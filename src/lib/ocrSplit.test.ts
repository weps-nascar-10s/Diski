import { describe, expect, it } from 'vitest';
import {
  alignSubstatValue,
  buildOcrParts,
  impliedSubstatValue,
  readLastNumberText,
  readRollCount,
} from './ocrSplit';

describe('readRollCount', () => {
  it('+N 표시에서 1~5만 읽는다', () => {
    expect(readRollCount('+3')).toBe(3);
    expect(readRollCount('5')).toBe(5);
  });

  it('범위를 벗어나면 null이다', () => {
    expect(readRollCount('7')).toBeNull();
    expect(readRollCount('')).toBeNull();
  });
});

describe('impliedSubstatValue', () => {
  it('첫 등장이 1롤이므로 (N+1)배다', () => {
    expect(impliedSubstatValue('critDmg', 1)).toBe(9.6);
    expect(impliedSubstatValue('critRate', 0)).toBe(2.4);
    expect(impliedSubstatValue('atkFlat', 2)).toBe(57);
  });
});

describe('alignSubstatValue', () => {
  it('9.0%는 치명타 피해 2롤 값 9.6%로 보정한다', () => {
    const out = alignSubstatValue('critDmg', { value: 9.0 }, 1);
    expect(out).toMatchObject({ value: 9.6, rolls: 1, corrected: true, valid: true });
  });

  it('96은 공격력 95(5롤)로 보정한다', () => {
    const out = alignSubstatValue('atkFlat', { value: 96 }, null);
    expect(out).toMatchObject({ value: 95, rolls: 4, corrected: true, valid: true });
  });

  it('수치가 없으면 +N으로 계산한다', () => {
    const out = alignSubstatValue('atkPct', null, 5);
    expect(out).toMatchObject({ value: 18, rolls: 5, valid: true, corrected: true });
  });

  it('수치도 +N도 없으면 무효다', () => {
    expect(alignSubstatValue('atkPct', null, null).valid).toBe(false);
  });

  it('범위를 벗어난 +N은 무시한다', () => {
    const out = alignSubstatValue('atkPct', { value: 3 }, 9);
    expect(out.rolls).toBeLessThanOrEqual(5);
  });
});

describe('readLastNumberText', () => {
  it('줄의 마지막 숫자를 쓴다', () => {
    expect(readLastNumberText('+2 9.6%')).toBe('9.6');
    expect(readLastNumberText('치명타 확률 2.4%')).toBe('2.4');
    expect(readLastNumberText('없음')).toBe('');
  });
});

describe('buildOcrParts', () => {
  it('이름은 Paddle, 숫자는 Tesseract가 맡는다', () => {
    const parts = buildOcrParts();
    const engineOf = (id: string) => parts.find((p) => p.id === id)?.engine;
    expect(engineOf('setName:full')).toBe('paddle');
    expect(engineOf('mainName:name')).toBe('paddle');
    expect(engineOf('sub1:name')).toBe('paddle');
    expect(engineOf('slot:full')).toBe('tesseract');
    expect(engineOf('level:full')).toBe('tesseract');
    expect(engineOf('sub1:value')).toBe('tesseract');
  });

  it('보조 조각은 실패했을 때만 쓰도록 따로 둔다', () => {
    const parts = buildOcrParts();
    expect(parts.some((p) => p.backup)).toBe(true);
    expect(parts.find((p) => p.id === 'sub1:backup')?.backup).toBe(true);
  });
});
