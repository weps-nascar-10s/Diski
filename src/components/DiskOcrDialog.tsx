import React, { useEffect, useRef, useState } from 'react';
import { Button, Chip, Field, Modal, Toggle } from './ui';
import DiskPreviewEditor from './DiskPreviewEditor';
import { DISC_SET_EFFECTS } from '../lib/data/discSetEffects';
import { substatLabel, substatMeta } from '../lib/defs';
import { normalizeDisk } from '../lib/build';
import { buildOcrVariants } from '../lib/imagePrep';
import { destroyPaddleOcr, getPaddleOcrService, paddleOcrText } from '../lib/paddleOcr';
import { mergeParseResults, parseOcrText } from '../lib/ocr';
import { recognizeParsed, recognizeText, substatCountIssue } from '../lib/recognition';
import type { RecognizedDisk } from '../lib/recognition';
import type { DiskState, SubstatId } from '../lib/types';

type OcrWorker = {
  recognize: (img: unknown) => Promise<{ data?: { text?: string } }>;
  setParameters?: (params: Record<string, string>) => Promise<unknown>;
  terminate: () => Promise<void>;
};
type CreateWorker = (lang: string, oem?: number, options?: Record<string, unknown>) => Promise<OcrWorker>;
export type OcrMethod = 'choice' | 'camera' | 'file' | 'screen' | 'text';
type RecognitionSource = 'camera' | 'screen';
const LEVEL_OPTIONS = [0, 3, 6, 9, 12, 15];

function nearestLevel(value: number): number {
  return LEVEL_OPTIONS.reduce(
    (best, next) => (Math.abs(next - value) < Math.abs(best - value) ? next : best),
    LEVEL_OPTIONS[0],
  );
}

let sharedWorker: OcrWorker | null = null;
let workerPromise: Promise<OcrWorker> | null = null;
let workerGeneration = 0;

/** 앱에 들어 있는 OCR 파일을 먼저 쓰고, 실패하면 CDN을 쓴다. */
async function createWorkerInstance(): Promise<OcrWorker> {
  const localBase = new URL('./ocr/', document.baseURI);
  const langPath = localBase.href.replace(/\/$/, '');
  const workerPath = new URL('worker.min.js', localBase).href;
  const options = {
    workerPath,
    langPath,
    corePath: langPath,
    workerBlobURL: false,
  };
  let worker: OcrWorker;
  try {
    const mod = (await import(/* @vite-ignore */ new URL('tesseract.esm.min.js', localBase).href)) as {
      createWorker?: CreateWorker;
      default?: { createWorker?: CreateWorker };
    };
    const fn = mod.createWorker ?? mod.default?.createWorker;
    if (!fn) throw new Error('앱 내부 OCR 모듈을 읽지 못했습니다.');
    worker = await fn('kor+eng', 1, options);
  } catch {
    const cdn = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js';
    const mod = (await import(/* @vite-ignore */ cdn)) as {
      createWorker?: CreateWorker;
      default?: { createWorker?: CreateWorker };
    };
    const fn = mod.createWorker ?? mod.default?.createWorker;
    if (!fn) throw new Error('OCR 엔진을 불러오지 못했습니다.');
    worker = await fn('kor+eng');
  }
  try {
    await worker.setParameters?.({
      tessedit_pageseg_mode: '4',
      tessedit_ocr_engine_mode: '1',
      preserve_interword_spaces: '1',
      user_defined_dpi: '900',
    });
  } catch {
    // 버전에 따라 지원하지 않을 수 있다.
  }
  return worker;
}

async function getWorker(): Promise<OcrWorker> {
  if (sharedWorker) return sharedWorker;
  if (!workerPromise) {
    const generation = workerGeneration;
    const pending = createWorkerInstance()
      .then(async (worker) => {
        if (workerGeneration !== generation) {
          await worker.terminate().catch(() => undefined);
          throw new Error('OCR 엔진 준비가 취소되었습니다.');
        }
        sharedWorker = worker;
        return worker;
      })
      .finally(() => {
        if (workerPromise === pending) workerPromise = null;
      });
    workerPromise = pending;
  }
  const current = workerPromise;
  if (!current) return getWorker();
  return current;
}

/** 멈춘 Tesseract 작업을 끊고 다음 읽기가 새 작업으로 시작하게 한다. */
async function resetWorker(): Promise<void> {
  workerGeneration += 1;
  const worker = sharedWorker;
  sharedWorker = null;
  workerPromise = null;
  try {
    await worker?.terminate();
  } catch {
    // ignore
  }
}

function frameFromVideo(video: HTMLVideoElement): string {
  const canvas = document.createElement('canvas');
  const w = video.videoWidth || 1280;
  const h = video.videoHeight || 720;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('화면을 이미지로 바꾸지 못했습니다.');
  ctx.drawImage(video, 0, 0, w, h);
  // PNG는 1080p 사진에서 수 MB가 된다. OCR에는 0.95 JPEG로 충분하다.
  return canvas.toDataURL('image/jpeg', 0.95);
}

/** 자동 인식용 초소형 프레임 샘플. 화면이 바뀐 징후만 싸게 확인한다. */
function frameSample(video: HTMLVideoElement): number[] {
  const canvas = document.createElement('canvas');
  const w = 32;
  const h = 18;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  ctx.drawImage(video, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const out: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    out.push(Math.round(gray / 16));
  }
  return out;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('이미지를 읽지 못했습니다.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('이미지를 열지 못했습니다.'));
    image.src = dataUrl;
  });
}

function diskFromRecognition(rec: RecognizedDisk, slot: number): DiskState {
  const substats = rec.substats.map((s) => ({ id: s.id, rolls: s.rolls }));
  const targetSlot = rec.slot ?? slot;
  const level = nearestLevel(Math.max(0, Math.min(15, rec.level ?? 0)));
  const disk = normalizeDisk(
    {
      slot: targetSlot,
      mainStat: rec.mainStat ?? undefined,
      level,
      initialLines: substats.length >= 4 ? 4 : 3,
      setId: rec.setId ?? rec.disk?.setId ?? null,
      substats,
    },
    targetSlot,
  );
  return { ...disk, level };
}

function valuesForDisk(disk: DiskState): Partial<Record<SubstatId, number>> {
  return Object.fromEntries(
    disk.substats.map((s) => [
      s.id,
      Math.round(substatMeta(s.id).roll * (s.rolls + 1) * 10) / 10,
    ]),
  ) as Partial<Record<SubstatId, number>>;
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8.5h3l1.5-2h7L17 8.5h3v10H4z" />
      <circle cx="12" cy="13.5" r="3.2" />
    </svg>
  );
}

function ImageIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <circle cx="9" cy="9.5" r="1.5" />
      <path d="m5 17 4.5-4 3 2.5 2.5-2L19 17" />
    </svg>
  );
}

function ScreenIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="12" rx="2" />
      <path d="M9 20h6M12 16.5V20" />
    </svg>
  );
}

function TextIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="3.5" width="16" height="17" rx="2" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </svg>
  );
}

export const OCR_METHODS: {
  id: Exclude<OcrMethod, 'choice'>;
  title: string;
  desc: string;
  Icon: React.ComponentType;
}[] = [
  {
    id: 'camera',
    title: '카메라로 읽기',
    desc: '후면 카메라를 고정해 디스크 상세 화면을 읽습니다.',
    Icon: CameraIcon,
  },
  {
    id: 'file',
    title: '이미지 파일',
    desc: '갤러리 사진이나 저장한 스크린샷을 불러옵니다.',
    Icon: ImageIcon,
  },
  {
    id: 'screen',
    title: '화면 공유',
    desc: 'PC 화면이나 게임 창을 실시간으로 읽습니다.',
    Icon: ScreenIcon,
  },
  {
    id: 'text',
    title: '글자 붙여넣기',
    desc: '이미 읽은 글자를 직접 붙여넣습니다.',
    Icon: TextIcon,
  },
];

/** 읽기 방식 선택 카드. 강화도우미에서도 같은 카드를 쓴다. */
export function ReadMethodGrid({
  onPick,
}: {
  onPick: (id: Exclude<OcrMethod, 'choice'>) => void;
}) {
  return (
    <div className="ocr-method-grid">
      {OCR_METHODS.map(({ id, title, desc, Icon }) => (
        <button key={id} type="button" className="ocr-method" onClick={() => onPick(id)}>
          <span className="ocr-method-icon">
            <Icon />
          </span>
          <span className="ocr-method-copy">
            <b>{title}</b>
            <span>{desc}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

export default function DiskOcrDialog({
  open,
  slot,
  onClose,
  onApply,
  onSaveMyDisk,
  autoScan: autoScanProp,
  onAutoScanChange,
  applyLabel,
  hideApply,
  renderAnalysis,
  initialMethod,
  showAutoScan = false,
  levelChangeOnly = false,
  myDiskActions = false,
  onGoCompare,
  onNextDisk,
  forceLevel,
  onRecognition,
}: {
  open: boolean;
  slot: number;
  onClose: () => void;
  onApply: (disk: DiskState, extra: { name: string | null; values?: Partial<Record<SubstatId, number>> }) => void;
  onSaveMyDisk?: (disk: DiskState, extra: { name: string | null; values?: Partial<Record<SubstatId, number>> }) => string | null | void;
  autoScan?: boolean;
  onAutoScanChange?: (value: boolean) => void;
  applyLabel?: string;
  /** 마이 디스크처럼 적용할 곳이 없을 때 적용 토글을 숨긴다. */
  hideApply?: boolean;
  renderAnalysis?: (disk: DiskState) => React.ReactNode;
  /** 강화도우미에서 고른 방식으로 바로 시작한다. */
  initialMethod?: Exclude<OcrMethod, 'choice'>;
  /** 라이브 카메라·화면 공유에서 레벨 변화 자동 인식 옵션을 보여 준다. */
  showAutoScan?: boolean;
  /** 레벨 변화 감지 자동 읽기. 디스크강화 화면에서만 켠다. */
  levelChangeOnly?: boolean;
  /** 마이 디스크: +15 검증과 세 가지 저장 동작을 보여 준다. */
  myDiskActions?: boolean;
  onGoCompare?: (diskId?: string) => void;
  onNextDisk?: () => void;
  /** 프리셋은 +15로 고정한다. */
  forceLevel?: number;
  onRecognition?: (disk: DiskState) => void;
}) {
  const [method, setMethod] = useState<OcrMethod>('choice');
  const [text, setText] = useState('');
  const [rec, setRec] = useState<RecognizedDisk | null>(null);
  const [preview, setPreview] = useState<DiskState | null>(null);
  const [previewConfidence, setPreviewConfidence] = useState(0);
  const [previewEdited, setPreviewEdited] = useState(false);
  const [levelWasRead, setLevelWasRead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [failedScans, setFailedScans] = useState(0);
  const [apply, setApply] = useState(true);
  const [save, setSave] = useState(true);
  const [camOn, setCamOn] = useState(false);
  const [captured, setCaptured] = useState<string | null>(null);
  const [engineReady, setEngineReady] = useState(false);
  const [engineLoading, setEngineLoading] = useState(false);
  const [captureSources, setCaptureSources] = useState<{ id: string; name: string; kind: string; thumbnail: string | null }[]>([]);
  const [selectedCaptureSource, setSelectedCaptureSource] = useState<string | null>(null);
  const [localAuto, setLocalAuto] = useState(false);
  const [lastSource, setLastSource] = useState<RecognitionSource>('camera');
  const isElectron = !!(window as any).diskiDesktop?.isElectron;
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // 카메라 권한 응답이 늦게 와도 닫힌 창이나 이전 요청의 스트림을 켜지 않는다.
  const camSeqRef = useRef(0);
  const busyRef = useRef(false);
  const captureRef = useRef<(auto?: boolean) => void>(() => undefined);
  const autoScan = autoScanProp ?? localAuto;
  const setAutoScan = onAutoScanChange ?? setLocalAuto;
  // 늦게 끝난 읽기 결과가 새 읽기나 닫힌 창을 덮어쓰지 않게 한다.
  const runSeqRef = useRef(0);
  // 자동 인식은 화면이 바뀔 때만 돌린다. 같은 화면을 1초마다 다시 읽지 않는다.
  const lastAutoSampleRef = useRef<number[] | null>(null);
  const lastAutoAtRef = useRef(0);

  const stopLive = () => {
    camSeqRef.current += 1;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCamOn(false);
  };

  useEffect(() => {
    runSeqRef.current += 1;
    busyRef.current = false;
    if (!open) {
      stopLive();
      return;
    }
    setMethod(initialMethod ?? 'choice');
    setText('');
    setRec(null);
    setPreview(null);
    setPreviewConfidence(0);
    setPreviewEdited(false);
    setLevelWasRead(false);
    setBusy(false);
    setMessage(null);
    setFailedScans(0);
    setApply(true);
    setSave(true);
    setCaptured(null);
    lastAutoSampleRef.current = null;
    lastAutoAtRef.current = 0;
    stopLive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, slot, initialMethod]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (!open || !showAutoScan || !levelChangeOnly || (method !== 'camera' && method !== 'screen') || !camOn || !autoScan) return;
    const id = window.setInterval(() => {
      if (!busyRef.current) captureRef.current(true);
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, showAutoScan, levelChangeOnly, method, camOn, autoScan]);

  const startCamera = async () => {
    stopLive();
    const seq = camSeqRef.current;
    setMethod('camera');
    // 카메라를 맞추는 동안 주 엔진 모델을 미리 읽는다.
    void getPaddleOcrService().catch(() => null);
    // 카메라 화면(video)이 먼저 렌더링된 뒤 스트림을 붙인다.
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('이 브라우저에서는 카메라를 쓸 수 없습니다. 이미지 파일을 사용하세요.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      if (camSeqRef.current !== seq) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      if (camSeqRef.current !== seq) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      setCamOn(true);
      setMessage('후면 카메라를 고정하고 디스크 상세 정보를 안내선 안에 맞추세요.');
    } catch (e) {
      stopLive();
      setMessage(`카메라를 켜지 못했습니다: ${(e as Error).message}`);
    }
  };

  const applyRecognition = (recognized: RecognizedDisk, force = false, auto = false) => {
    const levelRead = !recognized.warnings.some((w) => w.includes('레벨 미확인'));
    const newConfidence = recognized.confidence.overall;
    if (!force && preview) {
      if (previewEdited) {
        setMessage('직접 수정한 인식 결과를 유지합니다. 새로 읽으려면 정밀하게 다시 읽기를 누르세요.');
        return;
      }
      if (!auto && newConfidence <= previewConfidence + 0.005) {
        setMessage(
          `정확도 ${Math.round(newConfidence * 100)}% — 현재 ${Math.round(previewConfidence * 100)}%보다 높지 않아 인식된 디스크를 유지합니다.`,
        );
        return;
      }
    }
    const base = diskFromRecognition(recognized, slot);
    let next: DiskState = forceLevel != null ? { ...base, level: forceLevel } : base;
    const totalRolls = next.substats.reduce((sum, s) => sum + s.rolls, 0);
    // 자동 인식 모드: 디스크를 처음 파악한 뒤 레벨이 오를 때만 갱신한다.
    if (auto && preview && !force) {
      // 디스크가 바뀌었으면 레벨이 낮아도 새 디스크로 받아들인다.
      const sameDisk =
        next.slot === preview.slot &&
        next.mainStat === preview.mainStat &&
        (!next.setId || !preview.setId || next.setId === preview.setId);
      if (sameDisk && next.level <= preview.level) {
        setMessage(`강화 대기 중. 현재 +${preview.level}. 디스크를 강화하면 자동으로 감지합니다.`);
        return;
      }
      // 레벨이 올랐다 — 어떤 부옵션이 변했는지 확인한다.
      const changes: string[] = [];
      for (const sub of next.substats) {
        const prev = preview.substats.find((s) => s.id === sub.id);
        if (!prev) changes.push(`${substatLabel(sub.id)} 추가`);
        else if (sub.rolls > prev.rolls) changes.push(`${substatLabel(sub.id)} +${sub.rolls - prev.rolls}롤`);
      }
      const changeText = changes.length ? changes.join(', ') : '변화 없음';
      if (next.level === 15) {
        setMessage(`+15 달성! ${changeText}. 목표 달성 여부를 확인하세요.`);
      } else {
        setMessage(`레벨 +${next.level} 감지. ${changeText}.`);
      }
    }
    if (myDiskActions && !levelRead && totalRolls >= 4 && next.substats.length >= 4 && next.level !== 15) {
      next = { ...next, level: 15 };
    }
    const countIssue = substatCountIssue(next.level, next.substats.length);
    const nextFailures = countIssue || !recognized.detected ? failedScans + 1 : 0;
    setFailedScans(nextFailures);
    setRec(recognized);
    setPreview(next);
    setPreviewConfidence(newConfidence);
    setPreviewEdited(false);
    setLevelWasRead(levelRead);
    const levelHint =
      myDiskActions && !levelRead && totalRolls >= 4
        ? ' 레벨을 읽지 못해 강화 횟수로 +15를 추정했습니다. 다르면 고치세요.'
        : '';
    const retryHint =
      nextFailures >= 2 && (method === 'camera' || method === 'file')
        ? ' 카메라 인식이 계속 실패하면 화면 공유를 사용해 보세요. 화면 공유는 글자가 크고 흔들리지 않아 더 정확합니다.'
        : '';
    setMessage(
      countIssue
        ? `${countIssue}${retryHint}`
        : recognized.detected
          ? `인식 완료. 신뢰도 ${Math.round(newConfidence * 100)}%.${levelHint}`
          : `값을 확실히 읽지 못했습니다. 아래 인식된 디스크와 사진을 비교해 주세요.${levelHint}${retryHint}`,
    );
    if (!countIssue) onRecognition?.(next);
  };

  const analyzeText = (raw: string) => {
    setLastSource('camera');
    const recognized = recognizeText(raw, {
      source: 'camera',
      fallbackDisk: normalizeDisk(undefined, slot),
    });
    setText(raw);
    applyRecognition(recognized, true);
  };

  const runImage = async (
    dataUrl: string,
    source: RecognitionSource,
    force = false,
    precise = false,
    auto = false,
  ): Promise<boolean> => {
    if (busyRef.current) return false;
    busyRef.current = true;
    const runId = runSeqRef.current + 1;
    runSeqRef.current = runId;
    // 첫 읽기는 모델을 내려받는다. 그 시간을 OCR 시간 초과로 오해하지 않는다.
    const enginesWereReady = engineReady;
    setBusy(true);
    setCaptured(dataUrl);
    setLastSource(source);
    setMessage(
      precise
        ? '주 엔진(PaddleOCR)과 보조 엔진(Tesseract)으로 동시에 정밀 인식 중입니다.'
        : '주 엔진(PaddleOCR)과 보조 엔진(Tesseract)으로 동시에 읽는 중입니다.',
    );
    try {
      const image = await loadImage(dataUrl);
      const variants = buildOcrVariants(
        image,
        image.naturalWidth,
        image.naturalHeight,
        source,
        precise,
        true,
      );
      if (variants.length === 0) throw new Error('인식할 이미지를 만들지 못했습니다.');
      // Tesseract는 보조 엔진이다. 시간이 오래 걸리는 전수 반복은 줄이고
      // 상세 패널의 보정 이미지 3장만 두 모드로 읽는다.
      const psmList = precise ? [4, 6] : [4];
      const tessVariants = precise ? variants.slice(0, 3) : variants;

      // 주 엔진: PaddleOCR(한국어 모델). 보조 엔진: Tesseract.
      // 둘을 동시에 돌리고 결과를 합쳐 한쪽이 놓친 줄을 다른 쪽이 채운다.
      // 정밀 읽기는 원본 + 확대·대비 보정 이미지를 모두 Paddle로 읽어 값을 투표한다.
      // 자동 읽기는 화면 전체 대신 상세 패널 크롭을 쓴다.
      const paddleInputs = precise ? [dataUrl, ...variants.slice(0, 5)] : [variants[0] ?? dataUrl];
      const paddleTask = (async () => {
        const parses = [];
        let text = '';
        for (const input of paddleInputs) {
          const paddleText = await paddleOcrText(input);
          if (!paddleText) continue;
          text += `\n${paddleText}`;
          parses.push(parseOcrText(paddleText, { mainStat: null }));
        }
        if (!parses.length) return null;
        return { text, parsed: mergeParseResults(parses) };
      })();

      const tessTask = (async () => {
        const worker = await getWorker();
        const parses = [];
        let rawAll = '';
        for (const psm of psmList) {
          try {
            await worker.setParameters?.({ tessedit_pageseg_mode: String(psm) });
          } catch {
            // 지원하지 않는 버전은 무시한다.
          }
          for (const variant of tessVariants) {
            const result = await worker.recognize(variant);
            const raw = result.data?.text ?? '';
            rawAll += `\n${raw}`;
            parses.push(parseOcrText(raw, { mainStat: null }));
          }
        }
        if (!parses.length) return null;
        return { text: rawAll, parsed: mergeParseResults(parses) };
      })();

      const TIMEOUT = '__ocr_timeout__' as const;
      const settledResult = await Promise.race([
        Promise.allSettled([paddleTask, tessTask]),
        new Promise<typeof TIMEOUT>((resolve) =>
          setTimeout(() => resolve(TIMEOUT), enginesWereReady ? (precise ? 60000 : 20000) : 90000),
        ),
      ]);
      // 닫혔거나 새 읽기가 시작되었으면 이 결과는 버린다.
      if (runSeqRef.current !== runId) return false;
      if (settledResult === TIMEOUT) {
        // 멈춘 엔진을 끊어 다음 읽기가 깨끗한 상태에서 시작하게 한다.
        setEngineReady(false);
        await Promise.allSettled([destroyPaddleOcr(), resetWorker()]);
        throw new Error('엔진 응답이 너무 느립니다. 엔진을 다시 시작했습니다. 한 번 더 읽어 주세요.');
      }
      const [paddleResult, tessResult] = settledResult;
      const parts: { text: string; parsed: ReturnType<typeof parseOcrText> }[] = [];
      for (const result of [paddleResult, tessResult]) {
        if (result.status === 'fulfilled' && result.value) parts.push(result.value);
      }
      if (parts.length === 0) throw new Error('두 엔진 모두 글자를 읽지 못했습니다.');

      const combinedText = parts.map((part) => part.text).join('\n');
      const merged = mergeParseResults(parts.map((part) => part.parsed));
      const recognized = recognizeParsed(merged, {
        text: combinedText,
        source,
        fallbackDisk: normalizeDisk(undefined, slot),
        layoutScore: 0.8,
        layoutDetected: true,
      });
      setText(combinedText);
      setEngineReady(true);
      applyRecognition(recognized, force, auto);
      return true;
    } catch (e) {
      if (runSeqRef.current === runId) {
        setFailedScans((n) => n + 1);
        setMessage(`인식하지 못했습니다: ${(e as Error).message}`);
      }
      return false;
    } finally {
      if (runSeqRef.current === runId) {
        busyRef.current = false;
        setBusy(false);
      }
    }
  };

  const captureFrame = async (auto = false) => {
    try {
      const video = videoRef.current;
      if (!video || video.videoWidth === 0) return;
      const isLevelAuto = auto && levelChangeOnly;
      let sample: number[] | null = null;
      if (isLevelAuto) {
        const now = Date.now();
        if (now - lastAutoAtRef.current < 1500) return;
        sample = frameSample(video);
        const prev = lastAutoSampleRef.current;
        if (prev && prev.length === sample.length) {
          let sum = 0;
          let changed = 0;
          for (let i = 0; i < sample.length; i += 1) {
            const diff = Math.abs(sample[i] - prev[i]);
            sum += diff;
            if (diff >= 2) changed += 1;
          }
          // 화면이 그대로면 OCR을 돌리지 않는다. 레벨이 오르며 화면이 바뀔 때만 읽는다.
          if (sum / sample.length < 0.8 && changed < 30) return;
        }
        lastAutoAtRef.current = now;
      }
      const dataUrl = frameFromVideo(video);
      // 레벨 변화 자동 읽기는 디스크강화에서만 빠른 모드로 돈다.
      // 등록·프리셋의 수동 읽기는 항상 정밀하게 다시 읽는다.
      const ok = await runImage(
        dataUrl,
        method === 'screen' ? 'screen' : 'camera',
        !isLevelAuto,
        !isLevelAuto,
        isLevelAuto,
      );
      if (ok && sample) {
        lastAutoSampleRef.current = sample;
      } else if (isLevelAuto) {
        // 실패한 화면을 성공으로 치지 않는다. 잠시 쉬었다가 같은 화면을 다시 읽는다.
        lastAutoAtRef.current = Date.now() + 6000;
      }
    } catch (e) {
      setMessage(`화면을 읽지 못했습니다: ${(e as Error).message}`);
    }
  };
  captureRef.current = (auto = false) => {
    void captureFrame(auto);
  };

  const onPickFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const image = await loadImage(dataUrl);
      const source: RecognitionSource = image.naturalWidth / Math.max(1, image.naturalHeight) >= 1.4 ? 'screen' : 'camera';
      setMethod('file');
      await runImage(dataUrl, source, true, true);
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  const startScreenShare = async () => {
    stopLive();
    const seq = camSeqRef.current;
    setMethod('screen');
    void getPaddleOcrService().catch(() => null);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    try {
      if (isElectron) {
        const desktop = (window as any).diskiDesktop;
        if (selectedCaptureSource) {
          const ok = await desktop?.selectSource?.(selectedCaptureSource);
          if (ok === false) throw new Error('선택한 창을 찾지 못했습니다. 목록을 새로고침하세요.');
        } else if (captureSources.length) {
          const ok = await desktop?.selectSource?.(captureSources[0].id);
          if (ok === false) throw new Error('선택한 창을 찾지 못했습니다. 목록을 새로고침하세요.');
          setSelectedCaptureSource(captureSources[0].id);
        }
      }
      if (!navigator.mediaDevices?.getDisplayMedia) {
        throw new Error('이 브라우저에서는 화면 공유를 쓸 수 없습니다. 이미지 파일을 사용하세요.');
      }
      const media = await navigator.mediaDevices.getDisplayMedia({ video: true });
      if (camSeqRef.current !== seq) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = media;
      if (videoRef.current) {
        videoRef.current.srcObject = media;
        await videoRef.current.play();
      }
      if (camSeqRef.current !== seq) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      setCamOn(true);
      media.getVideoTracks()[0]?.addEventListener('ended', () => {
        stopLive();
        setMessage('화면 공유가 끝났습니다.');
      });
      setMessage(
        showAutoScan && autoScan
          ? '화면 공유 중입니다. 화면이 바뀌면 자동으로 읽습니다. 디스크 상세 화면을 보여 주세요.'
          : '화면 공유 중입니다. 디스크 상세 화면을 보여 주고 지금 읽기를 누르세요.',
      );
    } catch (e) {
      stopLive();
      setMessage(`화면 공유를 시작하지 못했습니다: ${(e as Error).message}`);
    }
  };

  const backToChoice = () => {
    stopLive();
    setMethod('choice');
    setMessage(null);
  };

  const retryPreview = () => {
    setPreview(null);
    setRec(null);
    setPreviewConfidence(0);
    setPreviewEdited(false);
    setLevelWasRead(false);
    setFailedScans(0);
    setMessage('다시 읽을 준비가 되었습니다. 디스크 상세 화면을 맞춘 뒤 읽어 주세요.');
    if (method === 'file') fileRef.current?.click();
  };

  const handleClose = () => {
    // 닫은 뒤에 끝난 읽기 결과가 다시 창을 채우지 않게 한다.
    runSeqRef.current += 1;
    busyRef.current = false;
    setBusy(false);
    stopLive();
    onClose();
  };

  const effectiveDisk = preview
    ? forceLevel != null
      ? { ...preview, level: forceLevel }
      : preview
    : null;
  const totalRolls = effectiveDisk ? effectiveDisk.substats.reduce((sum, s) => sum + s.rolls, 0) : 0;
  const countIssue = effectiveDisk
    ? substatCountIssue(effectiveDisk.level, effectiveDisk.substats.length)
    : null;
  // 디스크 정보는 읽기 전에도 자리를 잡아 둔다. 확인은 OCR 결과가 있을 때만 한다.
  // 번호를 못 읽었으면 1번으로 저장하지 않는다.
  const slotKnown = rec ? (rec.fieldConfidence.slot ?? 0) >= 0.6 : false;
  // 주옵션을 못 읽었으면 저장하지 않는다. 직접 고친 경우에는 사용자가 확인한 것으로 본다.
  const mainKnown = rec ? previewEdited || (rec.fieldConfidence.mainStat ?? 0) >= 0.6 : false;
  const mainIssue = rec?.warnings.find((w) => w.includes('주옵션 수치'));
  // 레벨과 부옵션 강화 횟수 합계가 맞아야 저장한다. 15레벨은 강화 5회다.
  const levelConfirmed = rec ? levelWasRead || previewEdited || (myDiskActions && totalRolls === 5) : false;
  const expectedRolls = effectiveDisk ? Math.round(effectiveDisk.level / 3) : 0;
  const rollsValid = rec ? previewEdited || totalRolls === expectedRolls : false;
  const canConfirm =
    !!rec && !!effectiveDisk && !countIssue && slotKnown && mainKnown && levelConfirmed && rollsValid;
  const canRegister =
    !!effectiveDisk &&
    slotKnown &&
    mainKnown &&
    !countIssue &&
    levelConfirmed &&
    rollsValid &&
    effectiveDisk.level === 15;
  const blockReason = !effectiveDisk
    ? null
    : countIssue
      ? countIssue
      : !slotKnown
        ? '디스크 번호를 읽지 못했습니다. 이름 옆 [1]이 보이게 다시 읽어 주세요.'
        : !mainKnown
          ? mainIssue ?? '주옵션을 읽지 못했습니다. 아래에서 주옵션을 직접 고르거나 다시 읽어 주세요.'
          : !levelConfirmed
            ? '레벨을 읽지 못했습니다. 아래에서 레벨을 골라 주세요.'
            : !rollsValid
              ? `부옵션 강화 횟수 합계 ${totalRolls}회가 +${effectiveDisk.level} 기준 ${expectedRolls}회와 맞지 않습니다. 값을 고치거나 다시 읽어 주세요.`
              : effectiveDisk.level !== 15
                ? '15레벨이 아닌 것 같습니다.'
                : null;
  const retryHint =
    failedScans >= 2 && (method === 'camera' || method === 'file')
      ? '카메라 인식이 계속 실패하면 화면 공유를 사용해 보세요. 화면 공유는 글자가 크고 흔들리지 않아 더 정확합니다.'
      : null;
  const setEffect = effectiveDisk?.setId
    ? DISC_SET_EFFECTS.find((s) => s.id === effectiveDisk.setId)
    : undefined;
  const displayName = setEffect?.name ?? rec?.name ?? null;
  const methodLabel = OCR_METHODS.find((m) => m.id === method)?.title ?? '';

  /** 다음 디스크를 읽을 수 있게 결과만 지운다. 카메라·화면 공유는 그대로 둔다. */
  const resetForNextDisk = () => {
    runSeqRef.current += 1;
    setRec(null);
    setPreview(null);
    setPreviewConfidence(0);
    setPreviewEdited(false);
    setLevelWasRead(false);
    setFailedScans(0);
    setCaptured(null);
    setText('');
    // 같은 화면을 바로 다시 읽어 방금 저장한 디스크를 또 넣지 않게 한다.
    lastAutoAtRef.current = Date.now();
    const video = videoRef.current;
    lastAutoSampleRef.current = video && video.videoWidth ? frameSample(video) : null;
    setMessage('다음 디스크를 보여 주고 읽기를 누르세요.');
  };

  const saveForMyDisks = (after?: (diskId?: string) => void) => {
    if (!effectiveDisk || !canRegister || !onSaveMyDisk) return;
    const savedId = onSaveMyDisk(effectiveDisk, { name: displayName, values: valuesForDisk(effectiveDisk) });
    // '다른 디스크도 인식하기'는 창을 닫았다가 같은 순간에 다시 열면 초기화가 안 된다.
    // 그래서 닫지 않고 결과만 지운다.
    if (after && after === onNextDisk) {
      resetForNextDisk();
      after(typeof savedId === 'string' ? savedId : undefined);
      return;
    }
    handleClose();
    after?.(typeof savedId === 'string' ? savedId : undefined);
  };

  const confirm = () => {
    if (!effectiveDisk || countIssue) return;
    const extra = { name: displayName, values: valuesForDisk(effectiveDisk) };
    if (myDiskActions) {
      saveForMyDisks();
      return;
    }
    if (save && onSaveMyDisk) onSaveMyDisk(effectiveDisk, extra);
    if (!hideApply && apply) onApply(effectiveDisk, extra);
    handleClose();
  };

  useEffect(() => {
    if (!open) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const it of items) {
        if (it.type.startsWith('image/')) {
          const file = it.getAsFile();
          if (file) {
            e.preventDefault();
            void onPickFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open, onPickFile]);

  // 다이얼로그가 열릴 때 캡처 대상 목록을 미리 불러온다 (Electron).
  useEffect(() => {
    if (!open || !isElectron) return;
    const desktop = (window as any).diskiDesktop;
    desktop?.listSources?.().then((sources: any[]) => {
      if (Array.isArray(sources)) {
        setCaptureSources(sources);
        if (sources.length && !selectedCaptureSource) {
          setSelectedCaptureSource(sources[0].id);
        }
      }
    }).catch(() => {});
  }, [open, isElectron]);

  return (
    <Modal
      open={open}
      title={effectiveDisk ? `${effectiveDisk.slot}번 디스크 읽기` : '디스크 읽기'}
      onClose={handleClose}
      wide
      footer={
        myDiskActions ? (
          effectiveDisk && rec ? (
            <div className="stack" style={{ width: '100%', gap: 6 }}>
              {blockReason ? (
                <div className="warn-box" role="alert">
                  <b>{blockReason}</b>
                </div>
              ) : null}
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <Button variant="primary" disabled={!canRegister} onClick={() => saveForMyDisks()}>
                  마이 디스크에 넣기
                </Button>
                <Button variant="good" disabled={!canRegister} onClick={() => saveForMyDisks(onGoCompare)}>
                  마이 디스크에 넣고 비교하러 가기
                </Button>
                <Button variant="ghost" disabled={!canRegister} onClick={() => saveForMyDisks(onNextDisk)}>
                  마이 디스크에 넣고 다른 디스크도 인식하기
                </Button>
                {countIssue ? (
                  <Button variant="good" onClick={retryPreview}>
                    다시 인식하기
                  </Button>
                ) : null}
                <Button variant="ghost" onClick={handleClose}>
                  닫기
                </Button>
              </div>
            </div>
          ) : (
            <div className="row" style={{ marginLeft: 'auto' }}>
              <Button variant="ghost" onClick={handleClose}>
                닫기
              </Button>
            </div>
          )
        ) : (
          <div className="row" style={{ marginLeft: 'auto' }}>
            <Button variant="ghost" onClick={handleClose}>
              닫기
            </Button>
            {countIssue ? (
              <Button variant="good" onClick={retryPreview}>
                다시 인식하기
              </Button>
            ) : null}
            <Button onClick={confirm} disabled={!canConfirm || busy}>
              확인
            </Button>
          </div>
        )
      }
    >
      <div className="stack">
        {!engineReady ? (
          <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="field-hint" style={{ margin: 0 }}>
              주 엔진 PaddleOCR과 보조 엔진 Tesseract를 함께 준비합니다. 지금 불러올까요?
            </span>
            <Button
              size="sm"
              variant="primary"
              disabled={engineLoading}
              onClick={async () => {
                setEngineLoading(true);
                try {
                  const [tess, paddle] = await Promise.allSettled([getWorker(), getPaddleOcrService()]);
                  if (tess.status === 'rejected') throw tess.reason;
                  setEngineReady(true);
                  setMessage(
                    paddle.status === 'fulfilled' && paddle.value
                      ? 'OCR 엔진 준비 완료 — PaddleOCR + Tesseract'
                      : '보조 엔진만 준비되었습니다. 주 엔진은 읽을 때 다시 시도합니다.',
                  );
                } catch (e) {
                  setMessage(`OCR 엔진을 불러오지 못했습니다: ${(e as Error).message}`);
                } finally {
                  setEngineLoading(false);
                }
              }}
            >
              {engineLoading ? '불러오는 중…' : 'OCR 엔진 준비'}
            </Button>
          </div>
        ) : (
          <p className="field-hint" style={{ margin: 0 }}>
            주 엔진 PaddleOCR + 보조 엔진 Tesseract, 두 엔진을 동시에 사용합니다 (앱 내부).
          </p>
        )}
        {method === 'choice' ? (
          <>
            <p className="field-hint" style={{ margin: 0 }}>
              디스크를 가져올 방법을 고르세요. 글자는 이 기기 안에서만 읽고, 서버로 보내지 않습니다.
            </p>
            <ReadMethodGrid
              onPick={(id) => {
                if (id === 'camera') {
                  void startCamera();
                  return;
                }
                if (id === 'file') {
                  setMethod('file');
                  fileRef.current?.click();
                  return;
                }
                if (id === 'screen') {
                  void startScreenShare();
                  return;
                }
                setMethod('text');
              }}
            />
            <p className="field-hint" style={{ margin: 0 }}>
              카메라를 쓸 때는 <b>후면 카메라를 고정</b>하면 인식 정확도가 높아집니다.
            </p>
          </>
        ) : (
          <>
            <div className="row-between">
              <Button size="sm" variant="ghost" onClick={backToChoice}>
                ← 다른 방법
              </Button>
              <Chip>{methodLabel}</Chip>
            </div>

            {method === 'camera' ? (
              <div className="stack" style={{ gap: 8 }}>
                <div className="ocr-split">
                  <div className="ocr-pane">
                    <div className="camera-wrap">
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        autoPlay
                        style={{ display: camOn ? 'block' : 'none' }}
                      />
                      {camOn ? (
                        <div className="camera-guide">
                          <span>디스크 상세 정보</span>
                        </div>
                      ) : (
                        <div className="ocr-live-empty">카메라를 켜면 이곳에 라이브 화면이 보입니다</div>
                      )}
                    </div>
                  </div>
                  <div className="ocr-pane">
                    <div className="ocr-shot-panel">
                      {captured ? (
                        <img src={captured} alt="읽을 때 촬영한 화면" />
                      ) : (
                        <span className="ocr-shot-empty">읽기 버튼을 누르면 촬영한 사진이 이곳에 표시됩니다</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="ocr-read-row">
                  {!camOn ? (
                    <Button onClick={() => void startCamera()} disabled={busy}>
                      후면 카메라 켜기
                    </Button>
                  ) : (
                    <>
                      <Button onClick={() => void captureFrame(false)} disabled={busy}>
                        읽기
                      </Button>
                      <Button variant="ghost" onClick={stopLive} disabled={busy}>
                        카메라 끄기
                      </Button>
                      {busy ? <Chip tone="warn">읽는 중</Chip> : null}
                    </>
                  )}
                </div>
                <p className="field-hint" style={{ margin: 0 }}>
                  왼쪽은 라이브 화면, 오른쪽은 읽기 버튼을 눌러 촬영한 사진입니다. 디스크 번호는 이름 옆 [1]에서 자동으로 읽습니다.
                </p>
                {showAutoScan ? (
                  <Toggle
                    checked={autoScan}
                    onChange={setAutoScan}
                    label="레벨이 오르면 자동 인식"
                    hint="화면이 바뀔 때만 다시 읽습니다. 디스크 레벨이 오르면 새 부옵션을 확인해 갱신합니다."
                  />
                ) : null}
              </div>
            ) : null}

            {method === 'file' ? (
              <div className="stack" style={{ gap: 8 }}>
                <p className="field-hint" style={{ margin: 0 }}>
                  디스크 상세 화면이 보이는 사진이나 스크린샷을 고르세요.
                </p>
                <Button onClick={() => fileRef.current?.click()} disabled={busy}>
                  이미지 파일 선택
                </Button>
              </div>
            ) : null}

            {method === 'screen' ? (
              <div className="stack" style={{ gap: 8 }}>
                {isElectron ? (
                  <div className="stack" style={{ gap: 6 }}>
                    <Field label="캡처할 창/화면" hint="게임 창을 선택한 뒤 화면 공유를 시작하세요.">
                      <select
                        value={selectedCaptureSource ?? ''}
                        onChange={(e) => setSelectedCaptureSource(e.target.value || null)}
                        style={{ width: '100%' }}
                      >
                        {captureSources.length === 0 ? (
                          <option value="">목록 불러오는 중…</option>
                        ) : (
                          captureSources.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))
                        )}
                      </select>
                    </Field>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        const desktop = (window as any).diskiDesktop;
                        desktop?.listSources?.().then((sources: any[]) => {
                          if (Array.isArray(sources)) {
                            setCaptureSources(sources);
                            if (sources.length && !selectedCaptureSource) {
                              setSelectedCaptureSource(sources[0].id);
                            }
                          }
                        });
                      }}
                    >
                      목록 새로고침
                    </Button>
                  </div>
                ) : null}
                <div className="ocr-split">
                  <div className="ocr-pane">
                    <div className="camera-wrap">
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        autoPlay
                        style={{ display: camOn ? 'block' : 'none' }}
                      />
                      {camOn ? (
                        <div className="camera-guide">
                          <span>디스크 상세 정보</span>
                        </div>
                      ) : (
                        <div className="ocr-live-empty">화면 공유를 시작하면 이곳에 라이브 화면이 보입니다</div>
                      )}
                    </div>
                  </div>
                  <div className="ocr-pane">
                    <div className="ocr-shot-panel">
                      {captured ? (
                        <img src={captured} alt="읽을 때 촬영한 화면" />
                      ) : (
                        <span className="ocr-shot-empty">읽기 버튼을 누르면 촬영한 사진이 이곳에 표시됩니다</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="ocr-read-row">
                  {!camOn ? (
                    <Button onClick={() => void startScreenShare()} disabled={busy}>
                      화면 공유 시작
                    </Button>
                  ) : (
                    <>
                      <Button onClick={() => void captureFrame(false)} disabled={busy}>
                        읽기
                      </Button>
                      <Button variant="ghost" onClick={stopLive} disabled={busy}>
                        공유 중지
                      </Button>
                      {busy ? <Chip tone="warn">읽는 중</Chip> : null}
                    </>
                  )}
                </div>
                <p className="field-hint" style={{ margin: 0 }}>
                  왼쪽은 라이브 화면, 오른쪽은 읽기 버튼을 눌러 촬영한 사진입니다. 디스크 번호는 이름 옆 [1]에서 자동으로 읽습니다.
                  {isElectron
                    ? ' 게임 창을 선택한 뒤 화면 공유를 시작하세요. 선택한 창만 캡처합니다.'
                    : ' PC에서 게임 화면을 공유합니다. 브라우저의 화면 공유 권한이 필요합니다.'}
                </p>
                {showAutoScan ? (
                  <Toggle
                    checked={autoScan}
                    onChange={setAutoScan}
                    label="레벨이 오르면 자동 인식"
                    hint="공유 중인 화면이 바뀔 때만 다시 읽습니다. 디스크 레벨이 오르면 새 부옵션을 확인해 갱신합니다."
                  />
                ) : null}
              </div>
            ) : null}

            {method === 'text' ? (
              <div className="stack" style={{ gap: 8 }}>
                <Field label="읽은 글자 붙여넣기" hint="디스크 상세 화면의 옵션 이름과 수치를 한 줄에 붙여넣으세요.">
                  <textarea
                    className="input"
                    rows={5}
                    value={text}
                    placeholder={'예) 치명타 피해 9.6%\n공격력 3%\n관통 수치 9'}
                    onChange={(e) => setText(e.target.value)}
                  />
                </Field>
                <Button onClick={() => analyzeText(text)} disabled={!text.trim() || busy}>
                  글자로 분석
                </Button>
              </div>
            ) : null}
          </>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            void onPickFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {message ? <div className="hint-box">{message}</div> : null}
        {retryHint ? <div className="warn-box" role="alert">{retryHint}</div> : null}

        {captured && method !== 'camera' && method !== 'screen' ? (
          <div className="ocr-shot-wrap">
            <img className="ocr-shot" src={captured} alt="읽은 디스크 화면" />
          </div>
        ) : null}

        {method !== 'choice' ? (
          <div className="stack" style={{ gap: 8 }}>
            <div className="row-between">
              <div>
                <b>{effectiveDisk ? '인식된 디스크 미리보기' : '디스크 정보'}</b>
                {displayName ? <div className="small muted">{displayName}</div> : null}
              </div>
              {rec ? (
                <Chip tone={countIssue || rec.needsReview ? 'warn' : 'ok'}>
                  {countIssue || rec.needsReview ? '확인 필요' : `신뢰도 ${Math.round(rec.confidence.overall * 100)}%`}
                </Chip>
              ) : (
                <Chip>읽기 전</Chip>
              )}
            </div>
            {!effectiveDisk ? (
              <p className="field-hint" style={{ margin: 0 }}>
                읽기 버튼을 누르면 이곳이 OCR 값으로 채워집니다. 번호는 이름 옆 [1]에서 자동으로 읽습니다.
              </p>
            ) : null}
            {effectiveDisk ? (
              <div className={`hint-box ${totalRolls >= 4 ? '' : 'warn-box'}`} style={{ margin: 0 }}>
                <b>강화 판단</b> · 총 강화 {totalRolls}회 · {totalRolls >= 4 ? '+15로 추정 (부옵션 4개)' : totalRolls >= 1 ? `+${totalRolls * 3} 이하` : '강화 미확인'}
                {levelWasRead ? ` · 레벨 +${effectiveDisk.level} 읽음` : ' · 레벨 미확인'}
              </div>
            ) : null}
            {rec && (!slotKnown || !mainKnown || !levelConfirmed || !rollsValid) && !myDiskActions ? (
              <div className="warn-box" role="alert">
                {!slotKnown
                  ? '디스크 번호를 읽지 못했습니다. 이름 옆 [1]이 보이게 다시 읽어 주세요.'
                  : !mainKnown
                    ? mainIssue ?? '주옵션을 읽지 못했습니다. 아래에서 주옵션을 직접 고르거나 다시 읽어 주세요.'
                    : !levelConfirmed
                      ? '레벨을 읽지 못했습니다. 아래에서 레벨을 골라 주세요.'
                      : `부옵션 강화 횟수 합계 ${totalRolls}회가 +${effectiveDisk?.level ?? 0} 기준 ${expectedRolls}회와 맞지 않습니다. 값을 고치거나 다시 읽어 주세요.`}
              </div>
            ) : null}
            {countIssue ? (
              <div className="warn-box" role="alert">
                <b>{countIssue}</b>
                <div className="small" style={{ marginTop: 4 }}>
                  아래 미리보기에서 부옵션 줄을 직접 고치거나, 디스크 상세 화면을 다시 맞춰 읽어 주세요.
                </div>
              </div>
            ) : null}
            {rec ? (
              <p className="field-hint" style={{ margin: 0 }}>
                OCR이 채운 디스크 입력입니다. 사진과 다르면 세트·번호·주옵션·부옵션·강화 횟수·레벨을 직접 고치세요.
                직접 고친 뒤에는 정확도가 더 높은 자동 인식이 와도 이 미리보기를 바꾸지 않습니다.
              </p>
            ) : null}
            {rec && myDiskActions && !levelWasRead ? (
              <div className={`hint-box ${effectiveDisk?.level === 15 && totalRolls >= 4 ? '' : 'warn-box'}`}>
                레벨을 읽지 못했습니다. 강화 횟수를 확인하세요.
                {totalRolls >= 4 ? ' 강화 횟수가 4회 이상이라 +15로 추정했습니다.' : ' 강화 횟수가 4회 미만이면 15레벨로 등록할 수 없습니다.'}
              </div>
            ) : null}
            {renderAnalysis && effectiveDisk ? <div className="ocr-analysis">{renderAnalysis(effectiveDisk)}</div> : null}
            {effectiveDisk ? (
              <DiskPreviewEditor
                disk={effectiveDisk}
                lockLevel={forceLevel}
                onChange={(next) => {
                  const nextPreview = forceLevel != null ? { ...next, level: forceLevel } : next;
                  setPreview(nextPreview);
                  setPreviewEdited(true);
                  setMessage('직접 수정했습니다. 자동 인식은 이 미리보기를 바꾸지 않습니다.');
                  if (!substatCountIssue(nextPreview.level, nextPreview.substats.length)) setFailedScans(0);
                }}
              />
            ) : (
              <div className="ocr-disk-empty">
                <b>아직 읽은 디스크가 없습니다.</b>
                <span>읽기 버튼을 누르면 세트·번호·주옵션·부옵션·레벨이 이곳에 채워집니다.</span>
              </div>
            )}
            {captured ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void runImage(captured, lastSource, true, true)}
                disabled={busy}
              >
                정밀하게 다시 읽기
              </Button>
            ) : null}
            {rec?.needsReview ? (
              <p className="small muted" style={{ margin: 0 }}>
                일부 값을 확실히 읽지 못했습니다. 사진과 비교하고, 다르면 미리보기를 고치거나 다시 읽어 주세요.
              </p>
            ) : null}
            {!myDiskActions && !hideApply ? (
              <Toggle
                checked={apply}
                onChange={setApply}
                label={applyLabel ?? `${effectiveDisk?.slot ?? slot}번 디스크 칸에 적용`}
              />
            ) : null}
            {!myDiskActions && onSaveMyDisk ? (
              <Toggle checked={save} onChange={setSave} label="마이 디스크에 담기" />
            ) : null}

          </div>
        ) : null}

      </div>
    </Modal>
  );
}
