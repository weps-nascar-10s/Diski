import { describe, expect, it } from 'vitest';
import { makeDisk } from './defs';
import type { SubstatId } from './types';
import {
  analyzeFramePixels,
  estimateRolls,
  frameHash,
  isNewRecognition,
  parseDiskMeta,
  recognitionFingerprint,
  recognizeText,
  shouldAnalyzeFrame,
} from './recognition';

function checkerboard(width: number, height: number, rightOnly = false): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inRight = x >= width * 0.66;
      const on = rightOnly ? inRight && (x + y) % 2 === 0 : (x + y) % 2 === 0;
      const v = on ? 235 : 18;
      const i = (y * width + x) * 4;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  return data;
}

describe('공통 디스크 인식 엔진', () => {
  it('슬롯/레벨/등급을 보수적으로 읽고 옵션 숫자를 슬롯으로 오인하지 않는다', () => {
    const meta = parseDiskMeta('S급\n4번\n+15\n치명타 확률 2.4%');
    expect(meta).toMatchObject({ slot: 4, level: 15, grade: 'S' });
    expect(parseDiskMeta('치명타 확률 2.4%\n공격력 19')).toMatchObject({ slot: null, level: null });
  });

  it('이미지의 에지·대비가 충분한 상세 패널 후보를 감지한다', () => {
    const blank = analyzeFramePixels(new Uint8ClampedArray(96 * 54 * 4).fill(20), 96, 54, 'camera');
    const detail = analyzeFramePixels(checkerboard(96, 54, true), 96, 54, 'screen');
    expect(blank.detected).toBe(false);
    expect(detail.detected).toBe(true);
    expect(detail.score).toBeGreaterThan(blank.score);
  });

  it('OCR 결과를 기존 DiskState로 변환하되 없는 부옵션을 임의 생성하지 않는다', () => {
    const fallback = makeDisk(null);
    fallback.slot = 4;
    fallback.mainStat = 'critDmg';
    const rec = recognizeText(
      '4번\n+15\n치명타 확률 2.4%\n공격력 19\n관통 9\n방어력 15',
      { source: 'screen', fallbackDisk: fallback, layoutScore: 0.7, layoutDetected: true },
    );
    expect(rec.detected).toBe(true);
    expect(rec.disk?.slot).toBe(4);
    expect(rec.disk?.mainStat).toBe('critDmg');
    expect(rec.disk?.level).toBe(15);
    expect(rec.disk?.substats.map((s) => s.id)).toEqual(['critRate', 'atkFlat', 'penFlat', 'defFlat']);
    expect(rec.substats.find((s) => s.id === 'critRate')?.value).toBe(2.4);
    expect(rec.substats.find((s) => s.id === 'critRate')?.rolls).toBe(0);
    expect(rec.needsReview).toBe(false);
  });

  it('슬롯과 맞지 않는 주옵션은 확정하지 않고 경고한다', () => {
    const fallback = makeDisk(null);
    fallback.slot = 1;
    fallback.mainStat = 'hpFlat';
    const rec = recognizeText('1번\n+15\n치명타 피해 48%\n치명타 확률 2.4%\n공격력 19\n관통 9', {
      source: 'screen',
      fallbackDisk: fallback,
      layoutScore: 0.7,
    });
    expect(rec.mainStat).toBe('hpFlat');
    expect(rec.warnings.join(' ')).toContain('1번 슬롯');
    expect(rec.needsReview).toBe(true);
  });

  it('현재 계산기 주옵션과 다른 주옵션을 읽어도 부옵션을 버리지 않는다', () => {
    const fallback = makeDisk(null);
    fallback.slot = 4;
    fallback.mainStat = 'critRate';
    const rec = recognizeText(
      '4번\n+15\n치명타 피해 48%\n치명타 확률 2.4%\n공격력 19\n관통 9\n방어력 23',
      { source: 'screen', fallbackDisk: fallback, layoutScore: 0.7, layoutDetected: true },
    );
    expect(rec.mainStat).toBe('critDmg');
    expect(rec.disk?.mainStat).toBe('critDmg');
    expect(rec.substats.map((s) => s.id)).toContain('critRate');
  });

  it('동일 fingerprint와 동일 프레임을 중복 처리하지 않는다', () => {
    const a = recognitionFingerprint({ slot: 4, mainStat: 'critDmg', level: 15, substats: [{ id: 'critRate', value: 2.4 }] });
    const b = recognitionFingerprint({ slot: 4, mainStat: 'critDmg', level: 15, substats: [{ id: 'critRate', value: 2.4 }] });
    expect(a).toBe(b);
    expect(isNewRecognition([{ fingerprint: a }], { fingerprint: b })).toBe(false);
    const hash = frameHash(checkerboard(32, 32));
    expect(shouldAnalyzeFrame({ hash, at: 1000 }, hash, 1200, 1000).allowed).toBe(false);
    expect(shouldAnalyzeFrame({ hash, at: 1000 }, hash + 1, 2400, 1000).allowed).toBe(true);
  });

  it('수치에서 강화 롤을 추정한다', () => {
    const cases: [SubstatId, number, number][] = [
      ['critRate', 2.4, 0],
      ['critRate', 9.6, 3],
      ['atkFlat', 19, 0],
      ['atkFlat', 76, 3],
      ['penFlat', 18, 1],
    ];
    for (const [id, value, rolls] of cases) expect(estimateRolls(id, value)).toBe(rolls);
  });
});
