/** PaddleOCR (한국어 모델, PP-OCRv5) — Tesseract보다 한글 인식 정확도가 높다. */
import * as ort from 'onnxruntime-web';
import { PaddleOcrService } from 'ppu-paddle-ocr/web';

let service: PaddleOcrService | null = null;
let initPromise: Promise<PaddleOcrService> | null = null;
let initFailed = false;

export function isPaddleOcrAvailable(): boolean {
  return !initFailed;
}

export async function getPaddleOcrService(): Promise<PaddleOcrService | null> {
  if (initFailed) return null;
  if (service) return service;
  if (initPromise) {
    try {
      return await initPromise;
    } catch {
      initFailed = true;
      return null;
    }
  }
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
    await s.initialize();
    service = s;
    return s;
  })();
  try {
    return await initPromise;
  } catch {
    initFailed = true;
    initPromise = null;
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
  try {
    await service?.destroy?.();
  } catch {
    // ignore
  }
  service = null;
  initPromise = null;
  initFailed = false;
}