/**
 * ZZZ 드라이브 디스크 상세 화면의 OCR 영역.
 *
 * 실제 게임은 16:9에서 오른쪽에 상세 패널이 있고, 그 안에
 * 주옵션 1줄 + 부옵션 4줄이 세로로 놓인다. 전체 화면을 한 번에
 * 읽는 대신 상세 패널을 우선 크롭하고, 위치가 다른 창 공유에
 * 대비해 중앙 크롭도 함께 사용한다.
 */
export interface OcrCrop {
  id: 'detail' | 'meta' | 'wide' | 'center' | 'camera';
  label: string;
  /** 0~1 비율. x/y는 좌상단. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 오른쪽 상세 패널의 주옵션·부옵션 영역. 1920x1080 기준 x=1400~1850, y=258~775. */
export const SCREEN_DETAIL_CROP: OcrCrop = {
  id: 'detail',
  label: '디스크 상세 패널',
  x: 0.7,
  y: 0.22,
  w: 0.28,
  h: 0.53,
};

/** 디스크 이름·번호·레벨이 있는 왼쪽 영역. 상세 패널 크롭에는 들어오지 않는다. */
export const SCREEN_META_CROP: OcrCrop = {
  id: 'meta',
  label: '디스크 이름·번호·레벨',
  x: 0.02,
  y: 0.08,
  w: 0.54,
  h: 0.74,
};

/** UI 배율이 조금 다른 경우를 위한 여유 크롭. */
export const SCREEN_DETAIL_WIDE_CROP: OcrCrop = {
  id: 'wide',
  label: '디스크 상세 패널(넓게)',
  x: 0.66,
  y: 0.17,
  w: 0.33,
  h: 0.62,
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
    return [SCREEN_DETAIL_CROP, SCREEN_META_CROP, SCREEN_DETAIL_WIDE_CROP, SCREEN_CENTER_CROP];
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
