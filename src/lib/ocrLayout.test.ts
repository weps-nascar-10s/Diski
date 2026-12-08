import { describe, expect, it } from 'vitest';
import { CAMERA_CROP, SCREEN_DETAIL_CROP, cropPixels, cropsFor } from './ocrLayout';

describe('OCR 화면 영역', () => {
  it('16:9 화면 공유는 오른쪽 상세 패널을 먼저 읽는다', () => {
    const crops = cropsFor('screen', 16 / 9);
    expect(crops[0].id).toBe('detail');
    expect(crops[0].x).toBeGreaterThan(0.6);
    expect(crops[0].x + crops[0].w).toBeLessThanOrEqual(1);
  });

  it('세로 화면 공유는 중앙 크롭으로 안전하게 대체한다', () => {
    const crops = cropsFor('screen', 0.75);
    expect(crops).toHaveLength(1);
    expect(crops[0].id).toBe('center');
  });

  it('카메라는 화면 대부분을 사용한다', () => {
    expect(cropsFor('camera', 1.33)[0]).toEqual(CAMERA_CROP);
  });

  it('비율 좌표를 실제 픽셀로 자르고 경계를 넘지 않는다', () => {
    const rect = cropPixels(1920, 1080, SCREEN_DETAIL_CROP);
    expect(rect).toEqual({ sx: 1344, sy: 238, sw: 538, sh: 572 });
    const edge = cropPixels(100, 100, { ...SCREEN_DETAIL_CROP, x: 0.98, y: 0.98, w: 0.2, h: 0.2 });
    expect(edge.sx + edge.sw).toBeLessThanOrEqual(100);
    expect(edge.sy + edge.sh).toBeLessThanOrEqual(100);
  });
});
