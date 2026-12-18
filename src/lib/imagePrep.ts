import { cropPixels, expandCropBox } from './ocrLayout';
import { buildOcrParts, type OcrEngine, type OcrPart, type OcrPartKind } from './ocrSplit';

/** 스트레치된 명암에서 Otsu 임계값을 구한다. */
export function otsuThreshold(hist: Uint32Array, total: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i += 1) sum += i * hist[i];
  let sumB = 0;
  let weightB = 0;
  let best = 0;
  let threshold = 127;
  for (let i = 0; i < 256; i += 1) {
    weightB += hist[i];
    if (weightB === 0) continue;
    const weightF = total - weightB;
    if (weightF === 0) break;
    sumB += i * hist[i];
    const meanB = sumB / weightB;
    const meanF = (sum - sumB) / weightF;
    const between = weightB * weightF * (meanB - meanF) ** 2;
    if (between > best) {
      best = between;
      threshold = i;
    }
  }
  return threshold;
}

/** 적응형(지역 평균) 이진화. 조명이 고르지 않은 화면에 강하다. */
function adaptiveBinary(src: Uint8ClampedArray, w: number, h: number, windowSize: number, c: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const half = Math.floor(windowSize / 2);
  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let rowSum = 0;
    for (let x = 0; x < w; x += 1) {
      rowSum += src[y * w + x];
      integral[(y + 1) * (w + 1) + (x + 1)] = integral[y * (w + 1) + (x + 1)] + rowSum;
    }
  }
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const x0 = Math.max(0, x - half);
      const y0 = Math.max(0, y - half);
      const x1 = Math.min(w - 1, x + half);
      const y1 = Math.min(h - 1, y + half);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * (w + 1) + (x1 + 1)] -
        integral[y0 * (w + 1) + (x1 + 1)] -
        integral[(y1 + 1) * (w + 1) + x0] +
        integral[y0 * (w + 1) + x0];
      const mean = sum / area;
      out[y * w + x] = src[y * w + x] > mean - c ? 255 : 0;
    }
  }
  return out;
}

export interface OcrPartImage {
  /** 'sub1:name' 같은 조각 id. */
  id: string;
  cropId: string;
  kind: OcrPartKind;
  engine: OcrEngine;
  /** 첫 읽기가 실패했을 때만 쓰는 보조 조각. */
  backup?: boolean;
  /** 그레이스케일/이진화/샤프닝 순서. 앞에서부터 쓴다. */
  variants: string[];
}

interface EngineTarget {
  height: number;
  maxSide: number;
  cap: number;
}

const TARGETS: Record<OcrEngine, { fast: EngineTarget; precise: EngineTarget }> = {
  // PaddleOCR은 모델 입력 높이가 48px이다. 정밀 모드는 글자 획을 살리도록 더 크게 키운다.
  paddle: {
    fast: { height: 64, maxSide: 1300, cap: 6 },
    precise: { height: 112, maxSide: 2600, cap: 10 },
  },
  // Tesseract는 작은 숫자에 약하므로 더 크게 키운다.
  tesseract: {
    fast: { height: 72, maxSide: 1000, cap: 8 },
    precise: { height: 128, maxSide: 2000, cap: 12 },
  },
};

/**
 * 좌표 영역을 엔진별 조각으로 잘라 OCR 입력 이미지를 만든다.
 * 속도 우선(fast)은 조각마다 2장, 정확도 우선(precise)은 3장을 만든다.
 */
export function buildOcrPartImages(
  image: CanvasImageSource,
  width: number,
  height: number,
  precise: boolean,
): OcrPartImage[] {
  return buildPartImagesFromParts(image, width, height, buildOcrParts(), precise);
}

/**
 * 잘못 잘려 읽지 못한 영역만 사방으로 조금 넓혀 다시 만든다.
 * 원래 조각과 같은 id를 쓰므로 읽기 결과 목록에 후보로 이어 붙는다.
 */
export function buildExpandedOcrPartImages(
  image: CanvasImageSource,
  width: number,
  height: number,
  precise: boolean,
  partIds: string[],
): OcrPartImage[] {
  const wanted = new Set(partIds);
  if (!wanted.size) return [];
  const parts = buildOcrParts()
    .filter((part) => wanted.has(part.id))
    .map((part) => ({ ...part, ...expandCropBox(part) }));
  return buildPartImagesFromParts(image, width, height, parts, precise);
}

function buildPartImagesFromParts(
  image: CanvasImageSource,
  width: number,
  height: number,
  parts: OcrPart[],
  precise: boolean,
): OcrPartImage[] {
  const out: OcrPartImage[] = [];

  for (const part of parts) {
    const { sx, sy, sw, sh } = cropPixels(width, height, part);
    const target = TARGETS[part.engine][precise ? 'precise' : 'fast'];
    const fitScale = target.maxSide / Math.max(1, sw, sh);
    const heightScale = target.height / Math.max(1, sh);
    const scale = Math.min(target.cap, Math.max(0.5, fitScale, heightScale));

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) continue;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    const base = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const total = canvas.width * canvas.height;
    const gray = new Uint8ClampedArray(total);
    const hist = new Uint32Array(256);
    for (let i = 0, p = 0; i < base.data.length; i += 4, p += 1) {
      const g = Math.round(0.299 * base.data[i] + 0.587 * base.data[i + 1] + 0.114 * base.data[i + 2]);
      gray[p] = g;
      hist[g] += 1;
    }

    // 상·하위 2%를 잘라 배경/테두리 영향을 줄인다.
    let lo = 0;
    let hi = 255;
    let acc = 0;
    for (let v = 0; v < 256; v += 1) {
      acc += hist[v];
      if (acc >= total * 0.02) {
        lo = v;
        break;
      }
    }
    acc = 0;
    for (let v = 255; v >= 0; v -= 1) {
      acc += hist[v];
      if (acc >= total * 0.02) {
        hi = v;
        break;
      }
    }
    const span = Math.max(1, hi - lo);

    const stretched = new Uint8ClampedArray(total);
    let sum = 0;
    for (let p = 0; p < total; p += 1) {
      const v = Math.max(0, Math.min(255, ((gray[p] - lo) / span) * 255));
      stretched[p] = v;
      sum += v;
    }
    const mean = sum / total;
    // 어두운 게임 UI는 흰 배경/검은 글자로 반전해야 잘 읽힌다.
    const invert = mean < 128;
    const values = new Uint8ClampedArray(total);
    const binaryHist = new Uint32Array(256);
    for (let p = 0; p < total; p += 1) {
      const v = invert ? 255 - stretched[p] : stretched[p];
      values[p] = v;
      binaryHist[v] += 1;
    }
    const threshold = otsuThreshold(binaryHist, total);

    const render = (binary: boolean, src: Uint8ClampedArray = values): string => {
      const img = new ImageData(new Uint8ClampedArray(base.data), base.width, base.height);
      const d = img.data;
      for (let p = 0; p < total; p += 1) {
        const v = binary ? (src[p] > threshold ? 255 : 0) : src[p];
        const i = p * 4;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
      }
      ctx.putImageData(img, 0, 0);
      return canvas.toDataURL('image/jpeg', 0.92);
    };

    // Tesseract는 이진화, PaddleOCR은 회색이 잘 읽힌다.
    // 정밀 모드는 흐린 글자·조명 불균일까지 대비해 4장(회색·이진화·샤프·지역 이진화)을 준비한다.
    // 앞 장들이 같은 결과를 내면 valueReadEnough/nameReadEnough가 남은 장을 건너뛴다.
    let sharp: Uint8ClampedArray | null = null;
    if (precise) {
      const w = canvas.width;
      const h = canvas.height;
      sharp = new Uint8ClampedArray(total);
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const p = y * w + x;
          const l = x > 0 ? values[p - 1] : values[p];
          const r = x < w - 1 ? values[p + 1] : values[p];
          const u = y > 0 ? values[p - w] : values[p];
          const d = y < h - 1 ? values[p + w] : values[p];
          const blur = (l + r + u + d) / 4;
          sharp[p] = Math.max(0, Math.min(255, values[p] * 1.7 - blur * 0.7));
        }
      }
    }
    const sharpValues: Uint8ClampedArray = sharp ?? values;
    const variants = precise
      ? part.engine === 'tesseract'
        ? [
            render(true),
            render(false),
            // 조명이 고르지 않은 화면에는 지역 이진화가 더 낫다.
            render(true, adaptiveBinary(values, canvas.width, canvas.height, 25, 8)),
            render(false, sharpValues),
          ]
        : [render(false), render(false, sharpValues), render(true), render(true, sharpValues)]
      : [render(part.engine === 'tesseract')];

    out.push({
      id: part.id,
      cropId: part.cropId,
      kind: part.kind,
      engine: part.engine,
      backup: part.backup,
      // 속도 우선 모드의 보조 조각은 1장만 쓴다. 실패했을 때만 쓰기 때문이다.
      variants: Array.from(new Set(part.backup && !precise ? variants.slice(0, 1) : variants)),
    });
  }

  return out;
}
