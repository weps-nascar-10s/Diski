/** PaddleOCR (한국어 모델, PP-OCRv5) — Tesseract보다 한글 인식 정확도가 높다. */
import * as ort from 'onnxruntime-web';
import { PaddleOcrService } from 'ppu-paddle-ocr/web';

export interface PaddleReading {
  /** 줄바꿈으로 구분한 텍스트. */
  text: string;
  /** 엔진이 매긴 평균 신뢰도(0~1). */
  confidence: number;
  lineCount: number;
}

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
      const s = await initPromise;
      // 다른 읽기가 엔진을 버린 뒤 늦게 끝난 초기화는 쓰지 않는다.
      if (service !== s) {
        try {
          await s.destroy?.();
        } catch {
          // ignore
        }
        return null;
      }
      return s;
    } catch {
      initFailed = true;
      return null;
    }
  }
  const gen = generation;
  initPromise = (async () => {
    // WASM 파일은 앱에 포함된 public/ort를 쓴다. 첫 실행부터 인터넷 없이 동작한다.
    ort.env.wasm.wasmPaths = new URL('./ort/', document.baseURI).href;
    const base = new URL('./models/', document.baseURI).href;
    const s = new PaddleOcrService({
      model: {
        detection: `${base}det.onnx`,
        recognition: `${base}rec.onnx`,
        charactersDictionary: `${base}dict.txt`,
      },
      recognition: {
        // UI 멈춤 없이 속도를 올린다.
        mainThreadYieldMs: 0,
        // 모델이 48px 높이로 학습되었으므로 48로 고정한다.
        imageHeight: 48,
        // 배치 인식으로 속도를 올린다.
        recBatchSize: 6,
        // 큰 이미지도 처리한다.
        maxCropSourceSideLength: 2200,
        charactersDictionary: [],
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
    const s = await initPromise;
    // 시간 초과로 세대가 바뀐 뒤 늦게 끝난 초기화는 쓰지 않는다.
    if (service !== s) {
      try {
        await s.destroy?.();
      } catch {
        // ignore
      }
      return null;
    }
    return s;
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

/**
 * data URL 이미지를 줄 단위로 읽는다. 실패하면 null.
 * 결과 텍스트와 함께 엔진 신뢰도를 돌려줘 낮은 신뢰도 결과를 구분할 수 있게 한다.
 */
export async function paddleOcrRead(dataUrl: string): Promise<PaddleReading | null> {
  try {
    const s = await getPaddleOcrService();
    if (!s) return null;
    const res = await fetch(dataUrl);
    const buf = await res.arrayBuffer();
    const result = (await s.recognize(buf, {
      flatten: false,
      strategy: 'per-line',
      minimumConfidence: 0.2,
    })) as {
      lines?: { text: string; confidence: number }[][];
      confidence?: number;
    };
    const lines = (result.lines ?? [])
      .map((line) => line.map((item) => item.text).join(' ').trim())
      .filter(Boolean);
    const text = lines.join('\n');
    if (!text) return null;
    return {
      text,
      confidence: typeof result.confidence === 'number' ? result.confidence : 0.6,
      lineCount: lines.length,
    };
  } catch {
    return null;
  }
}

/** 텍스트만 필요한 호출을 위한 짧은 이름. */
export async function paddleOcrText(dataUrl: string): Promise<string | null> {
  const reading = await paddleOcrRead(dataUrl);
  return reading?.text ?? null;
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