/**
 * ZZZ 드라이브 디스크 상세 화면의 OCR 영역.
 *
 * 측정한 1920x1080 화면 기준:
 * - 세트 이름: x246 y204 w254 h42
 * - 디스크 번호: x240 y310 w64 h64
 * - 강화 레벨: x908 y534 w164 h56
 * - 주옵션: x874 y324 w406 h46
 * - 부옵션 4줄: x874 y416 w826 h92
 *
 * 전체 화면 대신 위 요소만 최소 영역으로 잘라 읽는다.
 */
export interface OcrCrop {
  id: 'detail' | 'meta' | 'header' | 'wide' | 'center' | 'camera';
  label: string;
  /** 0~1 비율. x/y는 좌상단. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 왼쪽 목록의 세트 이름 + 디스크 번호 (240,204 기준, 패딩 24px). */
export const SCREEN_META_CROP: OcrCrop = {
  id: 'meta',
  label: '세트 이름·디스크 번호(목록)',
  x: 0.1125,
  y: 0.1667,
  w: 0.1604,
  h: 0.2019,
};

/** 오른쪽 상세 패널의 주옵션 + 부옵션 4줄 (874,324 기준, 패딩 24px). */
export const SCREEN_DETAIL_CROP: OcrCrop = {
  id: 'detail',
  label: '주옵션·부옵션',
  x: 0.4427,
  y: 0.2778,
  w: 0.4552,
  h: 0.2148,
};

/** 강화 레벨만 따로 읽는다 (908,534 기준, 패딩 24px). */
export const SCREEN_HEADER_CROP: OcrCrop = {
  id: 'header',
  label: '강화 레벨',
  x: 0.4604,
  y: 0.4722,
  w: 0.1104,
  h: 0.0963,
};

/** UI 배율이 조금 다른 경우를 위한 여유 크롭 (주옵션·부옵션·레벨 전체). */
export const SCREEN_DETAIL_WIDE_CROP: OcrCrop = {
  id: 'wide',
  label: '상세 패널(넓게)',
  x: 0.4167,
  y: 0.2593,
  w: 0.5,
  h: 0.3333,
};

/** 상세 패널을 찾지 못했을 때의 중앙 크롭. */
export const SCREEN_CENTER_CROP: OcrCrop = {
  id: 'center',
  label: '화면 중앙',
  x: 0.04,
  y: 0.15,
  w: 0.92,
  h: 0.7,
};

/** 카메라로 모니터를 촬영한 경우: 화면 대부분을 사용한다. */
export const CAMERA_CROP: OcrCrop = {
  id: 'camera',
  label: '카메라 화면',
  x: 0.03,
  y: 0.08,
  w: 0.94,
  h: 0.84,
};

export function cropsFor(source: 'camera' | 'screen', aspect: number): OcrCrop[] {
  if (source === 'screen' && aspect >= 1.4) {
    return [SCREEN_DETAIL_CROP, SCREEN_HEADER_CROP, SCREEN_META_CROP, SCREEN_DETAIL_WIDE_CROP, SCREEN_CENTER_CROP];
  }
  return source === 'screen' ? [SCREEN_CENTER_CROP] : [CAMERA_CROP];
}

export function cropPixels(
  width: number,
  height: number,
  crop: OcrCrop,
): { sx: number; sy: number; sw: number; sh: number } {
  const sx = Math.max(0, Math.min(width - 1, Math.round(width * crop.x)));
  const sy = Math.max(0, Math.min(height - 1, Math.round(height * crop.y)));
  const sw = Math.max(1, Math.min(width - sx, Math.round(width * crop.w)));
  const sh = Math.max(1, Math.min(height - sy, Math.round(height * crop.h)));
  return { sx, sy, sw, sh };
}