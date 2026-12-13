/**
 * ZZZ 드라이브 디스크 상세 화면의 OCR 영역.
 *
 * 기준 해상도: 1920 × 1080. 아래 좌표는 그 기준 화면의 px 값이다.
 * 실제 캡처 해상도가 달라도 cropPixels()가 비율로 변환한다.
 *
 * 이번 지시서의 영역 (x, y, width, height):
 * - 세트 이름: 122, 55, 210, 35
 * - 디스크 번호: 114, 137, 52, 49
 * - 강화 레벨 표시 전체: 638, 313, 594, 49
 * - 주옵션 전체: 610, 150, 326, 38
 * - 부옵션 1 좌측 상단: 610, 220, 324, 34
 * - 부옵션 2 우측 상단: 944, 220, 315, 34
 * - 부옵션 3 좌측 하단: 610, 260, 324, 35
 * - 부옵션 4 우측 하단: 944, 260, 315, 35
 *
 * 전체 화면을 OCR에 전달하지 않고, 필요한 요소만 잘라 읽는다.
 */

export const BASE_OCR_WIDTH = 1920;
export const BASE_OCR_HEIGHT = 1080;

export interface OcrCrop {
  id:
    | 'detail'
    | 'meta'
    | 'header'
    | 'wide'
    | 'center'
    | 'camera'
    | 'setName'
    | 'slot'
    | 'level'
    | 'mainName'
    | 'mainValue'
    | 'sub1'
    | 'sub2'
    | 'sub3'
    | 'sub4';
  label: string;
  /** 0~1 비율. x/y는 좌상단. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** px 좌표를 0~1 비율로 바꾼다. */
function px(x: number, y: number, w: number, h: number): Pick<OcrCrop, 'x' | 'y' | 'w' | 'h'> {
  return {
    x: x / BASE_OCR_WIDTH,
    y: y / BASE_OCR_HEIGHT,
    w: w / BASE_OCR_WIDTH,
    h: h / BASE_OCR_HEIGHT,
  };
}

/** 세트 이름 영역. */
export const OCR_SET_NAME_CROP: OcrCrop = {
  id: 'setName',
  label: '세트 이름',
  ...px(122, 55, 210, 35),
};

/** 디스크 번호(육각형 안의 숫자) 영역. */
export const OCR_SLOT_CROP: OcrCrop = {
  id: 'slot',
  label: '디스크 번호',
  ...px(114, 137, 52, 49),
};

/** 강화 레벨 숫자 영역. */
export const OCR_LEVEL_CROP: OcrCrop = {
  id: 'level',
  label: '강화 레벨',
  ...px(638, 313, 594, 49),
};

/** 주옵션 종류 영역. */
export const OCR_MAIN_NAME_CROP: OcrCrop = {
  id: 'mainName',
  label: '주옵션 종류',
  ...px(610, 150, 326, 38),
};

/** 주옵션 수치 영역. */
export const OCR_MAIN_VALUE_CROP: OcrCrop = {
  id: 'mainValue',
  label: '주옵션 수치',
  ...px(610, 150, 326, 38),
};

/** 부옵션 1 (좌측 상단). */
export const OCR_SUB1_CROP: OcrCrop = {
  id: 'sub1',
  label: '부옵션 1',
  ...px(610, 220, 324, 34),
};

/** 부옵션 2 (우측 상단). */
export const OCR_SUB2_CROP: OcrCrop = {
  id: 'sub2',
  label: '부옵션 2',
  ...px(944, 220, 315, 34),
};

/** 부옵션 3 (좌측 하단). */
export const OCR_SUB3_CROP: OcrCrop = {
  id: 'sub3',
  label: '부옵션 3',
  ...px(610, 260, 324, 35),
};

/** 부옵션 4 (우측 하단). */
export const OCR_SUB4_CROP: OcrCrop = {
  id: 'sub4',
  label: '부옵션 4',
  ...px(944, 260, 315, 35),
};

// 기존 이름으로도 접근할 수 있게 둔다(호환).
export const SCREEN_META_CROP: OcrCrop = OCR_SET_NAME_CROP;
export const SCREEN_DETAIL_CROP: OcrCrop = OCR_SUB1_CROP;
export const SCREEN_HEADER_CROP: OcrCrop = OCR_LEVEL_CROP;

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

export const SCREEN_OCR_CROPS: OcrCrop[] = [
  OCR_SET_NAME_CROP,
  OCR_SLOT_CROP,
  OCR_LEVEL_CROP,
  OCR_MAIN_NAME_CROP,
  OCR_MAIN_VALUE_CROP,
  OCR_SUB1_CROP,
  OCR_SUB2_CROP,
  OCR_SUB3_CROP,
  OCR_SUB4_CROP,
];

// 호환 별칭.
export const SCREEN_SET_NAME_CROP = OCR_SET_NAME_CROP;
export const SCREEN_SLOT_CROP = OCR_SLOT_CROP;
export const SCREEN_LEVEL_CROP = OCR_LEVEL_CROP;
export const SCREEN_MAIN_NAME_CROP = OCR_MAIN_NAME_CROP;
export const SCREEN_MAIN_VALUE_CROP = OCR_MAIN_VALUE_CROP;
export const SCREEN_SUB1_CROP = OCR_SUB1_CROP;
export const SCREEN_SUB2_CROP = OCR_SUB2_CROP;
export const SCREEN_SUB3_CROP = OCR_SUB3_CROP;
export const SCREEN_SUB4_CROP = OCR_SUB4_CROP;
export const SCREEN_SUBSTAT_CROPS = [OCR_SUB1_CROP, OCR_SUB2_CROP, OCR_SUB3_CROP, OCR_SUB4_CROP];

export function cropsFor(source: 'camera' | 'screen', aspect: number): OcrCrop[] {
  if (source === 'screen' && aspect >= 1.4) {
    return [...SCREEN_OCR_CROPS, SCREEN_DETAIL_WIDE_CROP, SCREEN_CENTER_CROP];
  }
  return source === 'screen' ? [SCREEN_CENTER_CROP] : [CAMERA_CROP];
}

/**
 * UI 배율이 달라진 경우 좌표를 보정한다.
 * uiScale이 1이면 그대로, origin은 상세 창 좌상단(0~1)이다.
 */
export function adjustCropForUiScale(
  crop: OcrCrop,
  uiScale: number,
  originX = 0,
  originY = 0,
): OcrCrop {
  const scale = Number.isFinite(uiScale) && uiScale > 0 ? uiScale : 1;
  return {
    ...crop,
    x: originX + crop.x * scale,
    y: originY + crop.y * scale,
    w: crop.w * scale,
    h: crop.h * scale,
  };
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
