import { cropPixels, cropsFor, type OcrCrop } from './ocrLayout';
import type { RecognitionSource } from './recognition';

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

/**
 * 전체 프레임에서 상세 패널 후보를 계산하기 위한 저해상도 픽셀을 읽는다.
 * OCR을 실행하기 전에만 호출하며, 원본 캔버스를 보관하지 않는다.
 */
export function readFramePixels(
  image: CanvasImageSource,
  width: number,
  height: number,
  maxSide = 240,
): { data: Uint8ClampedArray; width: number; height: number } | null {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const w = Math.max(2, Math.round(width * scale));
  const h = Math.max(2, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, width, height, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  return { data: img.data, width: w, height: h };
}

/**
 * 화면/카메라 프레임에서 ZZZ 상세 패널 영역을 잘라 확대하고,
 * 명암 스트레치 + Otsu 이진화로 Tesseract가 읽기 쉬운 형태를 만든다.
 * 웹·Electron·Capacitor가 같은 함수를 사용한다.
 */
export function buildOcrVariants(
  image: CanvasImageSource,
  width: number,
  height: number,
  kind: RecognitionSource,
  manual: boolean,
  preprocess: boolean,
): string[] {
  const specs: OcrCrop[] = cropsFor(kind, width / Math.max(1, height));
  const selected = manual ? specs : specs.slice(0, 1);
  const out: string[] = [];

  for (const spec of selected) {
    const { sx, sy, sw, sh } = cropPixels(width, height, spec);
    // 긴 쪽을 3000px로 맞춘다. 4K 화면을 4배로 키우면 1만 px가 넘어
    // 메모리와 시간이 폭발한다.
    const scale = Math.min(6, Math.max(1, 3000 / Math.max(1, sw, sh)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) continue;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    if (!preprocess) {
      out.push(canvas.toDataURL('image/jpeg', 0.92));
      continue;
    }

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
    // 어두운 게임 UI는 흰 배경/검은 글자로 반전해야 Tesseract가 안정적이다.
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

    out.push(render(false));
    if (manual) {
      out.push(render(true));
      // 얇은 게임 폰트는 이진화에서 획이 끊기기 쉽다. 언샤프 마스크를 건
      // 그레이스케일도 함께 읽어 한 번에 놓친 줄을 보완한다.
      const w = canvas.width;
      const h = canvas.height;
      const sharp = new Uint8ClampedArray(total);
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
      out.push(render(false, sharp));
    }
  }

  return Array.from(new Set(out));
}
