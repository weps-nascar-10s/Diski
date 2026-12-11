/** 클라우드 OCR (OCR.space Engine 3) — 작은 게임 글자 인식 정확도를 높인다. */
const KEY_STORAGE = 'diski.ocr.cloudKey';
const ENABLED_STORAGE = 'diski.ocr.cloud';
const DEFAULT_KEY = 'helloworld';

export function isCloudOcrEnabled(): boolean {
  try {
    const v = localStorage.getItem(ENABLED_STORAGE);
    if (v === null) return false;
    return v !== '0';
  } catch {
    return false;
  }
}

export function setCloudOcrEnabled(value: boolean): void {
  try {
    localStorage.setItem(ENABLED_STORAGE, value ? '1' : '0');
  } catch {
    // ignore
  }
}

export function getCloudOcrKey(): string {
  try {
    const v = localStorage.getItem(KEY_STORAGE);
    return v && v.trim() ? v.trim() : DEFAULT_KEY;
  } catch {
    return DEFAULT_KEY;
  }
}

export function setCloudOcrKey(value: string): void {
  try {
    localStorage.setItem(KEY_STORAGE, value.trim());
  } catch {
    // ignore
  }
}

/** data URL 이미지를 JPEG로 압축해 1MB 이하로 만든다. */
async function compressDataUrl(dataUrl: string, maxSide = 2000, quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => {
          if (!blob) reject(new Error('이미지를 압축하지 못했습니다.'));
          else resolve(blob);
        },
        'image/jpeg',
        quality,
      );
    };
    img.onerror = () => reject(new Error('이미지를 읽지 못했습니다.'));
    img.src = dataUrl;
  });
}

export interface CloudOcrResult {
  text: string;
  provider: 'ocrspace';
}

export async function ocrSpace(dataUrl: string, apiKey?: string): Promise<CloudOcrResult> {
  const key = (apiKey && apiKey.trim()) || getCloudOcrKey();
  const blob = await compressDataUrl(dataUrl);
  const form = new FormData();
  form.append('file', blob, 'disk.png');
  form.append('apikey', key);
  form.append('OCREngine', '3');
  form.append('language', 'kor');
  form.append('scale', 'true');
  form.append('isOverlayRequired', 'false');

  const res = await fetch('https://api.ocr.space/parse/image', {
    method: 'POST',
    body: form,
  });
  if (!res.ok) throw new Error(`OCR.space HTTP ${res.status}`);
  const json = (await res.json()) as {
    IsErroredOnProcessing?: boolean;
    ErrorMessage?: string | string[];
    ParsedResults?: { ParsedText?: string }[];
  };
  if (json.IsErroredOnProcessing) {
    const msg = Array.isArray(json.ErrorMessage) ? json.ErrorMessage.join(', ') : json.ErrorMessage;
    throw new Error(msg || 'OCR.space 처리 실패');
  }
  const text = json.ParsedResults?.[0]?.ParsedText ?? '';
  if (!text.trim()) throw new Error('OCR.space 결과가 비어 있습니다.');
  return { text, provider: 'ocrspace' };
}