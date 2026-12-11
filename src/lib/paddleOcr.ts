/** PaddleOCR (한국어 모델, PP-OCRv5) — Tesseract보다 한글 인식 정확도가 높다. */
import * as ort from 'onnxruntime-web';
import { PaddleOcrService } from 'ppu-paddle-ocr/web';

let service: PaddleOcrService | null = null;
let initPromise: Promise<PaddleOcrService> | null = null;
let initializing: PaddleOcrService | null = null;
let initFailed = false;
let retryAfter = 0;
// 시간 초과로 엔진을 버린 뒤, 늦게 끝난 초기화가 다시 살아나지 않게 한다.
let generation = 0;

export function isPaddleOcrAvailable(): boolean {
  return !initFailed || Date.now() >= retryAfter;
}

export async function getPaddleOcrService(): Promise<PaddleOcrService | null> {
  if (initFailed && Date.now() < retryAfter) return null;
  if (initFailed) initFailed = false;
  if (service) return service;
  if (initPromise) {
    try {
      return await initPromise;
    } catch {
      initFailed = true;
      return null;
    }
  }
  const gen = generation;
  initPromise = (async () => {
    // WASM 파일은 jsDelivr CDN에서 가져온다 (앱 번들 크기 절약).
    // 캐시된 뒤에는 오프라인에서도 동작한다.
    ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
    const base = new URL('./models/', document.baseURI).href;
    const s = new PaddleOcrService({
      model: {
        detection: `${base}det.onnx`,
        recognition: `${base}rec.onnx`,
        charactersDictionary: `${base}dict.txt`,
      },
    });
    initializing = s;
    await s.initialize();
    if (generation === gen) {
      service = s;
      initializing = null;
    }
    return s;
  })();
  try {
    return await initPromise;
  } catch {
    // 이 초기화가 아직 현재 것이면 실패를 기록한다. 새 초기화를 건드리지 않는다.
    if (generation === gen) {
      // 일시적인 네트워크 실패 뒤 1분이 지나면 다시 시도한다.
      initFailed = true;
      retryAfter = Date.now() + 60000;
      initPromise = null;
      initializing = null;
    }
    return null;
  }
}

/** data URL 이미지를 PaddleOCR로 읽어 텍스트를 반환한다. 실패 시 null. */
export async function paddleOcrText(dataUrl: string): Promise<string | null> {
  try {
    const s = await getPaddleOcrService();
    if (!s) return null;
    const res = await fetch(dataUrl);
    const buf = await res.arrayBuffer();
    const result = await s.recognize(buf, { flatten: true });
    const text = result?.text ?? '';
    return text.trim() ? text : null;
  } catch {
    return null;
  }
}

export async function destroyPaddleOcr(): Promise<void> {
  generation += 1;
  const target = service ?? initializing;
  service = null;
  initializing = null;
  initPromise = null;
  initFailed = false;
  retryAfter = 0;
  try {
    await target?.destroy?.();
  } catch {
    // ignore
  }
}