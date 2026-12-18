/** JSON 백업을 저장한다. 모바일(APK·터치 기기)에서는 공유 시트를 먼저 쓴다. */
export type SaveFileResult = 'shared' | 'downloaded' | 'cancelled' | 'failed';

export async function saveJsonFile(name: string, text: string): Promise<SaveFileResult> {
  const blob = new Blob([text], { type: 'application/json' });
  const isNative =
    typeof window !== 'undefined' && !!(window as any).Capacitor?.isNativePlatform?.();
  const isCoarse =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { canShare?: (data: ShareData) => boolean })
      : null;

  if ((isNative || isCoarse) && nav && typeof navigator.share === 'function' && typeof File !== 'undefined') {
    try {
      const file = new File([blob], name, { type: 'application/json' });
      if (nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: name });
        return 'shared';
      }
    } catch (error) {
      if ((error as DOMException | undefined)?.name === 'AbortError') return 'cancelled';
      // 공유를 지원하지 않으면 파일 내려받기로 계속한다.
    }
  }

  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    // 일부 브라우저는 click 직후 URL을 지우면 내려받기를 취소한다.
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
