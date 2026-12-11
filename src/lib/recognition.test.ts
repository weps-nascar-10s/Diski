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
  substatCountIssue,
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
    const rec = recognizeText('1번\n+15\n공격력 30%\n치명타 확률 2.4%\n공격력 19\n관통 9', {
      source: 'screen',
      fallbackDisk: fallback,
      layoutScore: 0.7,
    });
    expect(rec.mainStat).toBe('hpFlat');
    expect(rec.warnings.join(' ')).toContain('1번 슬롯');
    expect(rec.needsReview).toBe(true);
  });

  it('번호와 주옵션이 모순되면 주옵션에 맞는 번호로 정정한다', () => {
    const rec = recognizeText('1번\n+15\n치명타 피해 48%\n치명타 확률 2.4%\n공격력 19\n관통 9', {
      source: 'screen',
      layoutScore: 0.7,
      layoutDetected: true,
    });
    expect(rec.slot).toBe(4);
    expect(rec.disk?.slot).toBe(4);
    expect(rec.warnings.join(' ')).toContain('정정');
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

  it('세트 이름이 한 글자 틀려도 가장 비슷한 세트를 찾는다', () => {
    const meta = parseDiskMeta('4번\nLv.15\n나뭇가지 검으 노래');
    expect(meta.setId).toBe('branch-blade-song');
    expect(meta.name).toBe('나뭇가지 검의 노래');
  });

  it('디스크 번호가 이름이나 디스크 글자와 함께 있어도 읽는다', () => {
    expect(parseDiskMeta('4번 디스크\n+15').slot).toBe(4);
    expect(parseDiskMeta('깃털에 얽힌 맹세[1] 1번디스크').slot).toBe(1);
  });

  it('세트 이름과 무관한 수치 [1]은 슬롯으로 쓰지 않는다', () => {
    expect(parseDiskMeta('치명타 확률 [1]\n공격력 19').slot).toBeNull();
  });

  it('번호를 못 읽으면 주옵션으로 슬롯을 추정한다', () => {
    const rec = recognizeText('+15\n치명타 피해 48%\n치명타 확률 2.4%\n공격력 19\n관통 9', {
      source: 'screen',
      layoutScore: 0.7,
      layoutDetected: true,
    });
    expect(rec.slot).toBe(4);
    expect(rec.disk?.slot).toBe(4);
    expect(rec.fieldConfidence.slot).toBeGreaterThanOrEqual(0.6);
    expect(rec.warnings.join(' ')).toContain('주옵션');
  });

  it('부옵션 줄 수가 레벨 규칙에 맞지 않으면 다시 읽게 한다', () => {
    expect(substatCountIssue(15, 3)).toContain('4개');
    expect(substatCountIssue(15, 2)).toContain('2개 이하');
    expect(substatCountIssue(0, 3)).toBeNull();
    expect(substatCountIssue(0, 4)).toBeNull();
    expect(substatCountIssue(15, 4)).toBeNull();
  });

  it('+1처럼 강화 횟수만 읽힌 부옵션을 실제 값으로 복원한다', () => {
    const fallback = makeDisk(null);
    fallback.slot = 4;
    fallback.mainStat = 'critRate';
    const rec = recognizeText(
      '4번\nLv.15\n나뭇가지 검의 노래\n치명타 피해 +1\n공격력 19\n관통 9\n방어력 15',
      { source: 'screen', fallbackDisk: fallback, layoutScore: 0.7, layoutDetected: true },
    );
    expect(rec.substats.find((s) => s.id === 'critDmg')?.value).toBe(9.6);
    expect(rec.substats.find((s) => s.id === 'critDmg')?.rolls).toBe(1);
    expect(rec.level).toBe(15);
  });

  it('주옵션 수치가 그 옵션 최대를 넘면 주옵션 확인을 요구한다', () => {
    const rec = recognizeText(
      '깃털에 얽힌 맹세 [4]\nLv.15\n치명타 확률 48%\n치명타 확률 2.4%\n공격력 19\n관통 9\n방어력 15',
      { source: 'screen', layoutScore: 0.7, layoutDetected: true },
    );
    expect(rec.warnings.join(' ')).toContain('주옵션 수치');
    expect(rec.fieldConfidence.mainStat).toBeLessThan(0.6);
    expect(rec.needsReview).toBe(true);
  });

  it('천 단위 쉼표가 있는 주옵션 수치를 2200으로 읽는다', () => {
    const rec = recognizeText('+15\nHP 2,200\n치명타 확률 2.4%\n공격력 19\n관통 9', {
      source: 'screen',
      layoutScore: 0.7,
      layoutDetected: true,
    });
    expect(rec.mainStat).toBe('hpFlat');
    expect(rec.mainValue).toBe(2200);
    expect(rec.disk?.slot).toBe(1);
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
