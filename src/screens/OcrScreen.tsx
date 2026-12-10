import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BadgePill, Button, Card, Chip, Empty, Field, IssueList, NumericInput, Progress, Stat, Toggle } from '../components/ui';
import { MAIN_STAT_LABEL, SLOT_MAIN_STATS, SUBSTATS, mainStatLabel, substatLabel } from '../lib/defs';
import { OCR_PROVIDER_NOTE, mergeParseResults, parseCharacterSpec, parseOcrText, type ParsedRow, type ParseResult } from '../lib/ocr';
import { buildOcrVariants, readFramePixels } from '../lib/imagePrep';
import {
  RECOGNITION_MODEL,
  analyzeFramePixels,
  frameHash,
  isNewRecognition,
  recognizeParsed,
  shouldAnalyzeFrame,
  type DetailFrameResult,
  type RecognizedDisk,
} from '../lib/recognition';
import { repairDisk } from '../lib/disk';
import { fmtDateTime, pct } from '../lib/format';
import { navigate } from '../lib/router';
import { analyze } from '../lib/prob';
import { assess } from '../lib/badge';
import { computeScore } from '../lib/score';
import { resolveTarget } from '../lib/hits';
import type { DiskState, MainStatId, SubstatId } from '../lib/types';
import { useActivePreset, useActiveProfile, useStore } from '../store/store';

type CamState = 'off' | 'starting' | 'on' | 'error';
type EngineState = 'idle' | 'loading' | 'ready' | 'error';
type OcrState = 'idle' | 'analyzing' | 'done' | 'error';
type MonitorState = 'idle' | 'monitoring' | 'paused' | 'waiting' | 'detected' | 'analyzing' | 'result';

interface RecognitionHistoryItem {
  id: string;
  at: number;
  source: 'camera' | 'screen';
  confidence: number;
  fingerprint: string;
  slot: number | null;
  main: string;
  level: number;
  summary: string;
  needsReview: boolean;
}

interface DesktopSource {
  id: string;
  name: string;
  kind: 'screen' | 'window';
  thumbnail?: string | null;
}

interface DesktopBridge {
  isElectron?: boolean;
  listSources?: () => Promise<DesktopSource[]>;
  selectSource?: (id: string) => Promise<boolean>;
  openResultWindow?: () => Promise<boolean>;
  publishRecognition?: (value: unknown) => void;
}

const desktopBridge = (): DesktopBridge | undefined =>
  typeof window === 'undefined' ? undefined : (window as unknown as { diskiDesktop?: DesktopBridge }).diskiDesktop;

const OCR_OPTIONS = [
  ...SUBSTATS.map((s) => ({ id: s.id as string, label: s.label })),
  ...Object.entries(MAIN_STAT_LABEL)
    .filter(([id]) => !SUBSTATS.some((s) => s.id === id))
    .map(([id, label]) => ({ id, label: `[주옵션] ${label}` })),
];

function hashString(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i += 7) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return h;
}

function loadImageFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('이미지 파일을 열지 못했습니다.'));
    };
    img.src = url;
  });
}

export default function OcrScreen() {
  const { data, setDisk, setSettings, update, flash, upsertPreset } = useStore();
  const preset = useActivePreset();
  const profile = useActiveProfile();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workerRef = useRef<{
    recognize: (img: unknown) => Promise<{ data?: { text?: string } }>;
    setParameters?: (params: Record<string, string>) => Promise<unknown>;
    terminate: () => Promise<void>;
  } | null>(null);
  const analyzingRef = useRef(false);
  const lastFrameRef = useRef<{ hash: number; at: number } | null>(null);
  const lastFingerprintRef = useRef<string | null>(null);
  const captureRef = useRef<() => void>(() => {});
  const monitoringRef = useRef(false);
  const pausedRef = useRef(false);

  const [camState, setCamState] = useState<CamState>('off');
  const [camError, setCamError] = useState<string | null>(null);
  const [source, setSource] = useState<'camera' | 'screen'>('camera');
  const [screenSupported] = useState(() => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [engine, setEngine] = useState<EngineState>('idle');
  const [engineMsg, setEngineMsg] = useState<string>('');
  const [ocrState, setOcrState] = useState<OcrState>('idle');
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [rawText, setRawText] = useState('');
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [mainCandidate, setMainCandidate] = useState<ParsedRow | null>(null);
  const [lastAt, setLastAt] = useState<number | null>(null);
  const [monitoring, setMonitoring] = useState(false);
  const [paused, setPaused] = useState(false);
  const [monitorState, setMonitorState] = useState<MonitorState>('idle');
  const [detection, setDetection] = useState<DetailFrameResult | null>(null);
  const [recognition, setRecognition] = useState<RecognizedDisk | null>(null);
  const [history, setHistory] = useState<RecognitionHistoryItem[]>([]);
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [desktopSources, setDesktopSources] = useState<DesktopSource[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const desktop = desktopBridge();

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCamState('off');
    setSource('camera');
    setMonitoring(false);
    setPaused(false);
    setMonitorState('idle');
    setTorchOn(false);
  };

  useEffect(() => {
    monitoringRef.current = monitoring;
    pausedRef.current = paused;
  }, [monitoring, paused]);

  // 클립보드 이미지 붙여넣기 → OCR (편의 기능)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const it of Array.from(items)) {
        if (it.type.startsWith('image/')) {
          const file = it.getAsFile();
          if (file) {
            e.preventDefault();
            void recognizeUpload(file);
            flash?.('클립보드 이미지를 인식합니다.');
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      workerRef.current?.terminate().catch(() => undefined);
    };
  }, []);

  const refreshDesktopSources = async () => {
    const bridge = desktopBridge();
    if (!bridge?.listSources) return;
    try {
      const list = await bridge.listSources();
      setDesktopSources(list);
      // 사용자가 명시적으로 선택한 소스만 캡처한다. 첫 항목을 자동 선택하지 않는다.
      if (selectedSourceId && !list.some((s) => s.id === selectedSourceId)) {
        setSelectedSourceId('');
      }
    } catch {
      setDesktopSources([]);
    }
  };

  useEffect(() => {
    void refreshDesktopSources();
    // Electron 셸에서만 소스 목록을 가져온다. 웹에서는 빈 목록으로 남는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ensureCaptureConsent = (): boolean => {
    if (data.settings.ocrCaptureConsent) return true;
    const ok = window.confirm(
      '화면/카메라 캡처 동의\n\n' +
        'Diski는 디스크 인식을 위해 카메라 또는 화면/창 공유 스트림의 픽셀만 읽습니다.\n' +
        '촬영 이미지는 서버로 전송되지 않으며, 메모리에서만 처리되고 디스크에 저장되지 않습니다.\n' +
        '게임 메모리·계정 데이터는 읽지 않습니다.\n\n동의하시겠습니까?',
    );
    if (ok) setSettings({ ocrCaptureConsent: true });
    return ok;
  };

  const startCamera = async (mode: 'environment' | 'user' = facing) => {
    if (!ensureCaptureConsent()) return;
    setCamError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamState('error');
      setCamError('이 브라우저/환경에서는 카메라 API를 사용할 수 없습니다(HTTPS 또는 localhost 필요). 이미지 업로드와 텍스트 붙여넣기를 사용하세요.');
      return;
    }
    try {
      setCamState('starting');
      streamRef.current?.getTracks().forEach((t) => t.stop());
      const stream = await navigator.mediaDevices.getUserMedia({
        // OCR 정확도를 위해 가능한 한 높은 해상도를 요청한다. 기기가 지원하지 않으면 브라우저가 가까운 값으로 낮춘다.
        video: { facingMode: { ideal: mode }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      // 카메라 자동 초점/노출이 지원되면 보정한다. 실패해도 스트림은 유지한다.
      try {
        const caps = track?.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean; focusMode?: string[] };
        setTorchSupported(Boolean(caps?.torch));
        if (caps?.focusMode?.includes('continuous')) {
          await track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] });
        }
      } catch {
        setTorchSupported(false);
      }
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCamState('on');
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices(list.filter((d) => d.kind === 'videoinput'));
    } catch (e) {
      const err = e as DOMException;
      setCamState('error');
      setCamError(
        err.name === 'NotAllowedError'
          ? '카메라 권한이 거부되었습니다. 브라우저 설정에서 이 사이트의 카메라 권한을 허용한 뒤 다시 시도하세요.'
          : err.name === 'NotFoundError'
            ? '사용 가능한 카메라를 찾지 못했습니다. 이미지 업로드를 사용하세요.'
            : `카메라를 열지 못했습니다: ${err.message}`,
      );
    }
  };

  /** Windows Chrome/Edge: 화면·창·영역 공유 스트림으로 같은 OCR 파이프라인을 사용한다. */
  const startScreen = async () => {
    if (!ensureCaptureConsent()) return;
    setCamError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCamState('error');
      setCamError('이 브라우저에서는 화면 공유를 사용할 수 없습니다. Windows Chrome/Edge에서 HTTPS로 접속해 주세요.');
      return;
    }
    if (desktop?.isElectron && !selectedSourceId) {
      setCamState('error');
      setCamError('Electron에서 캡처할 게임 창을 먼저 선택하세요.');
      return;
    }
    try {
      setCamState('starting');
      streamRef.current?.getTracks().forEach((t) => t.stop());
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false });
      streamRef.current = stream;
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setCamState('off');
        setSource('camera');
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setSource('screen');
      setCamState('on');
      setDevices([]);
      setTorchSupported(false);
      setTorchOn(false);
    } catch (e) {
      const err = e as DOMException;
      setCamState('error');
      setCamError(
        err.name === 'NotAllowedError'
          ? '화면 공유 권한이 거부되었습니다. 공유할 창(게임 창)을 선택한 뒤 다시 시도하세요.'
          : `화면 공유를 시작하지 못했습니다: ${err.message}`,
      );
    }
  };

  const loadEngine = async () => {
    setEngine('loading');
    setEngineMsg('엔진 파일을 준비하는 중… (인터넷 없이 앱에 포함된 파일을 먼저 씁니다)');
    type OcrWorker = {
      recognize: (img: unknown) => Promise<{ data?: { text?: string } }>;
      setParameters?: (params: Record<string, string>) => Promise<unknown>;
      terminate: () => Promise<void>;
    };
    type CreateWorker = (lang: string, oem?: number, options?: Record<string, unknown>) => Promise<OcrWorker>;
    // 한국어 UI에서는 'kor'만 읽는다. 'kor+eng'보다 파일이 절반이라
    // 저사양 WebView에서도 초기화가 빨라지고 메모리 부족을 줄인다.
    const lang = data.settings.ocrLanguage === 'ko' ? 'kor' : 'eng';
    const localBase = new URL('./ocr/', document.baseURI);
    const langPath = localBase.href.replace(/\/$/, '');
    const workerPath = new URL('worker.min.js', localBase).href;
    const logger = (m: { status?: string; progress?: number }) => {
      if (!m?.status) return;
      const p = typeof m.progress === 'number' ? ` ${Math.round(m.progress * 100)}%` : '';
      setEngineMsg(`준비 중: ${m.status}${p}`);
    };
    const loadEsm = async (): Promise<CreateWorker> => {
      const mod = (await import(/* @vite-ignore */ new URL('tesseract.esm.min.js', localBase).href)) as {
        createWorker?: CreateWorker;
        default?: { createWorker?: CreateWorker };
      };
      const fn = mod.createWorker ?? mod.default?.createWorker;
      if (!fn) throw new Error('ESM 모듈에 createWorker가 없습니다.');
      return fn;
    };
    const loadUmd = async (): Promise<CreateWorker> => {
      const w = window as unknown as { Tesseract?: { createWorker?: CreateWorker } };
      if (!w.Tesseract?.createWorker) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement('script');
          s.src = new URL('tesseract.min.js', localBase).href;
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('로컬 OCR 스크립트를 읽지 못했습니다.'));
          document.head.appendChild(s);
        });
      }
      const fn = w.Tesseract?.createWorker;
      if (!fn) throw new Error('UMD 모듈에 createWorker가 없습니다.');
      return fn;
    };
    const make = async (fn: CreateWorker, extra: Record<string, unknown>): Promise<OcrWorker> =>
      fn(lang, 1, {
        workerPath,
        langPath,
        corePath: langPath,
        // WebView에서 blob worker를 만들지 못하는 경우가 있어 파일 경로를 직접 쓴다.
        workerBlobURL: false,
        logger,
        ...extra,
      });

    let engineSource = '앱 내부';
    const errors: string[] = [];
    const attempts: { name: string; get: () => Promise<CreateWorker>; extra: Record<string, unknown> }[] = [
      { name: 'ESM', get: loadEsm, extra: {} },
      { name: 'UMD', get: loadUmd, extra: {} },
      { name: 'UMD·호환 코어', get: loadUmd, extra: { legacyCore: true, corePath: new URL('tesseract-core.wasm.js', localBase).href } },
    ];
    for (const a of attempts) {
      try {
        const worker = await make(await a.get(), a.extra);
        // 상세 패널은 옵션 목록이 한 블록으로 보이므로 PSM 6(단일 블록)이 유리하다.
        // 공백 보존은 '치명타 확률 2.4%'처럼 이름과 수치를 한 줄에서 분리하는 데 필요하다.
        try {
          await worker.setParameters?.({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
        } catch {
          // Tesseract 버전에 따라 setParameters가 없거나 일부 키를 무시할 수 있다.
        }
        workerRef.current = worker;
        setEngine('ready');
        setEngineMsg(`OCR 엔진 준비 완료 (언어: ${lang}, ${engineSource}). 인터넷 없이 기기 안에서만 처리됩니다.`);
        return;
      } catch (e) {
        errors.push(`${a.name}: ${(e as Error).message}`);
      }
    }

    // 마지막 수단: 인터넷이 있을 때만 CDN을 쓴다. 오프라인이면 이 단계는 건너뛴다.
    if (navigator.onLine) {
      try {
        const cdn = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js';
        const mod = (await import(/* @vite-ignore */ cdn)) as {
          createWorker?: CreateWorker;
          default?: { createWorker?: CreateWorker };
        };
        const fn = mod.createWorker ?? mod.default?.createWorker;
        if (!fn) throw new Error('CDN 모듈에 createWorker가 없습니다.');
        const worker = await fn(lang);
        try {
          await worker.setParameters?.({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
        } catch {
          // 위와 같다.
        }
        engineSource = 'CDN 폴백';
        workerRef.current = worker;
        setEngine('ready');
        setEngineMsg(`OCR 엔진 준비 완료 (언어: ${lang}, ${engineSource}).`);
        return;
      } catch (e) {
        errors.push(`CDN: ${(e as Error).message}`);
      }
    }

    setEngine('error');
    setEngineMsg(
      `OCR 엔진을 불러오지 못했습니다. ${navigator.onLine ? '' : '(인터넷 없음 — 앱 내부 파일 사용)'} ` +
        `원인: ${errors.slice(0, 3).join(' / ')}. 텍스트 붙여넣기 분석은 항상 동작합니다.`,
    );
  };

  const rowsToDisk = (list: ParsedRow[], mainCand: ParsedRow | null): DiskState | null => {
    const subRows = list.filter((r) => r.statId && SUBSTATS.some((s) => s.id === r.statId));
    if (subRows.length < 3) return null;
    let mainStat: MainStatId = data.disk.mainStat;
    if (mainCand && mainCand.statId && SLOT_MAIN_STATS[data.disk.slot].includes(mainCand.statId as MainStatId)) {
      mainStat = mainCand.statId as MainStatId;
    }
    const subs = subRows.slice(0, 4).map((r) => ({ id: r.statId as SubstatId, rolls: 0 }));
    return repairDisk({
      ...data.disk,
      mainStat,
      level: 0,
      initialLines: subs.length >= 4 ? 4 : 3,
      substats: subs,
    });
  };

  const rowsMatchRecognition = (list: ParsedRow[], rec: RecognizedDisk | null): rec is RecognizedDisk => {
    if (!rec?.disk || rec.substats.length !== list.length) return false;
    return list.every((row, i) => {
      const sub = rec.substats[i];
      return sub && row.statId === sub.id && Math.abs(Number(row.value ?? 0) - sub.value) < 0.011;
    });
  };

  const switchPresetForDisk = (disk: typeof data.disk) => {
    if (!disk.setId) return;
    const candidates = data.presets.filter((p) => p.setIds.includes(disk.setId as string));
    if (candidates.length === 0) return;
    if (candidates.some((p) => p.id === data.activePresetId)) return;
    const target = candidates[0];
    update((cur) => ({ ...cur, activePresetId: target.id }));
    flash(`인식된 디스크 세트가 프리셋 “${target.name}”에 속해 해당 프리셋으로 전환했습니다.`);
  };

  const applyRows = (list: ParsedRow[], mainCand: ParsedRow | null, navigateAfter: boolean) => {
    const next = rowsMatchRecognition(list, recognition) ? recognition.disk : rowsToDisk(list, mainCand);
    if (!next) {
      flash('부옵션 3줄 이상이 인식되어야 계산기에 적용할 수 있습니다. 행을 수정/추가하세요.');
      return;
    }
    setDisk(next);
    switchPresetForDisk(next);
    flash('OCR 결과를 계산기에 적용했습니다. 강화 롤은 0으로 시작하며 계산기에서 수정할 수 있습니다.');
    if (navigateAfter) navigate('calculator');
  };

  const recordRecognition = (rec: RecognizedDisk) => {
    if (!isNewRecognition(history, rec)) return false;
    const item: RecognitionHistoryItem = {
      id: `${Date.now()}-${rec.fingerprint}`,
      at: Date.now(),
      source: rec.source,
      confidence: rec.confidence.overall,
      fingerprint: rec.fingerprint,
      slot: rec.slot,
      main: rec.mainStat ? mainStatLabel(rec.mainStat) : '미확인',
      level: rec.level,
      summary: rec.substats.map((s) => `${s.label} ${s.value}`).join(' · ') || '부옵션 미확인',
      needsReview: rec.needsReview,
    };
    setHistory((prev) => [item, ...prev].slice(0, 12));
    lastFingerprintRef.current = rec.fingerprint;
    // Electron/Capacitor 셸이 있으면 독립 결과 창으로도 전달한다.
    try {
      (window as unknown as { diskiDesktop?: { publishRecognition?: (value: unknown) => void } }).diskiDesktop?.publishRecognition?.({
        ...rec,
        capturedAt: Date.now(),
      });
    } catch {
      // 셸이 없는 웹에서는 조용히 무시한다.
    }
    return true;
  };

  const applyText = (text: string, parsedIn?: ParseResult, layout?: DetailFrameResult) => {
    // 현재 계산기 주옵션을 파서에 넘기면, 상세 화면에서 읽은 주옵션과 다를 때
    // 실제 부옵션 한 줄을 '주옵션 중복'으로 버린다. OCR은 주옵션을 직접 읽게 둔다.
    const parsed = parsedIn ?? parseOcrText(text, { mainStat: null, existing: [] });
    setRows(parsed.rows);
    setWarnings(parsed.warnings);
    setMainCandidate(parsed.mainCandidate);
    const rec = recognizeParsed(parsed, {
      text,
      source,
      layoutScore: layout?.score,
      layoutDetected: layout?.detected,
      fallbackDisk: data.disk,
    });
    setRecognition(rec);
    const fresh = recordRecognition(rec);
    if (fresh && data.settings.ocrAutoApply && rec.disk && !rec.needsReview) {
      setDisk(rec.disk);
      switchPresetForDisk(rec.disk);
      flash(`자동 인식 적용: ${rec.slot}번 · +${rec.level} · ${rec.mainStat ? mainStatLabel(rec.mainStat) : '주옵션 미확인'}`);
    }
  };

  const recognizeImage = async (image: string | string[], layout?: DetailFrameResult) => {
    if (!workerRef.current) {
      setOcrError('OCR 엔진이 준비되지 않았습니다. 위에서 “OCR 엔진 불러오기”를 먼저 실행하세요.');
      setOcrState('error');
      setMonitorState('waiting');
      return;
    }
    if (analyzingRef.current) return;
    analyzingRef.current = true;
    setOcrState('analyzing');
    setMonitorState('analyzing');
    setOcrError(null);
    try {
      const images = Array.isArray(image) ? image : [image];
      const results: { text: string; parsed: ParseResult }[] = [];
      for (const img of images) {
        const res = await workerRef.current.recognize(img);
        const text = String(res?.data?.text ?? '');
        if (!text.trim()) continue;
        results.push({ text, parsed: parseOcrText(text, { mainStat: null, existing: [] }) });
      }
      if (results.length === 0) {
        setOcrError('이미지에서 텍스트를 찾지 못했습니다. 가이드 박스 안에 부옵션이 크게 보이도록 다시 촬영하세요.');
        setOcrState('error');
        setMonitorState('waiting');
        return;
      }
      // 상세 패널/중앙 크롭/이진화 결과를 합쳐 한 크롭에서 놓친 옵션을 보완한다.
      const merged = mergeParseResults(results.map((r) => r.parsed));
      const combinedText = results.map((r) => r.text.trim()).filter(Boolean).join('\n');
      setRawText(combinedText);
      applyText(combinedText, merged, layout);
      setOcrState('done');
      setMonitorState('result');
      setLastAt(Date.now());
    } catch (e) {
      setOcrError(`인식 중 오류: ${(e as Error).message}`);
      setOcrState('error');
      setMonitorState('waiting');
    } finally {
      analyzingRef.current = false;
    }
  };

  const capture = (manual = false) => {
    const video = videoRef.current;
    if (!video || camState !== 'on' || video.videoWidth === 0) return;
    if (!manual && (!monitoringRef.current || pausedRef.current)) return;
    if (engine !== 'ready') {
      setOcrError('카메라 인식에는 OCR 엔진이 필요합니다. “OCR 엔진 불러오기”를 눌러주세요. (텍스트 붙여넣기는 엔진 없이 동작)');
      return;
    }

    // OCR 전에 저해상도 프레임의 에지/대비만 확인한다. 상세 화면 후보가 아니면
    // Tesseract를 호출하지 않아 발열과 CPU 사용을 줄인다. 수동 인식은 우회한다.
    const framePixels = readFramePixels(video, video.videoWidth, video.videoHeight);
    const frame = framePixels
      ? analyzeFramePixels(framePixels.data, framePixels.width, framePixels.height, source)
      : null;
    if (frame) setDetection(frame);
    if (!manual && data.settings.ocrAutoDetect && frame && !frame.detected) {
      setMonitorState('waiting');
      return;
    }

    const variants = buildOcrVariants(video, video.videoWidth, video.videoHeight, source, manual, data.settings.ocrPreprocess);
    if (variants.length === 0) {
      setOcrError('캡처 영역을 만들지 못했습니다. 화면 공유/카메라 상태를 확인하세요.');
      return;
    }
    const hash = framePixels ? frameHash(framePixels.data) : hashString(variants[0].slice(0, 2000) + variants[0].length);
    const now = Date.now();
    const guard = shouldAnalyzeFrame(lastFrameRef.current, hash, now, data.settings.ocrInterval || 1000);
    if (!guard.allowed) return;
    lastFrameRef.current = { hash, at: now };
    setMonitorState('detected');
    void recognizeImage(variants, frame ?? undefined);
  };

  /** 업로드한 스크린샷도 화면 공유와 같은 상세 패널 크롭·전처리를 거친다. */
  const recognizeUpload = async (file: File) => {
    if (engine !== 'ready') {
      setOcrError('이미지 인식에는 OCR 엔진이 필요합니다. “OCR 엔진 불러오기”를 먼저 실행하세요.');
      return;
    }
    setOcrError(null);
    try {
      const img = await loadImageFile(file);
      const kind = img.naturalWidth / Math.max(1, img.naturalHeight) >= 1.4 ? 'screen' : 'camera';
      const variants = buildOcrVariants(img, img.naturalWidth, img.naturalHeight, kind, true, data.settings.ocrPreprocess);
      if (variants.length === 0) throw new Error('이미지에서 인식 영역을 만들지 못했습니다.');
      await recognizeImage(variants);
    } catch (e) {
      setOcrError(`이미지 인식 준비 중 오류: ${(e as Error).message}`);
      setOcrState('error');
    }
  };
  captureRef.current = () => capture(false);

  useEffect(() => {
    if (!monitoring || paused || data.settings.ocrInterval === 0 || camState !== 'on' || engine !== 'ready') return;
    const id = window.setInterval(() => captureRef.current(), data.settings.ocrInterval);
    return () => window.clearInterval(id);
  }, [monitoring, paused, data.settings.ocrInterval, camState, engine]);

  const startMonitoring = () => {
    if (camState !== 'on') {
      flash('먼저 카메라 또는 화면 공유를 시작하세요.');
      return;
    }
    if (engine !== 'ready') {
      flash('먼저 OCR 엔진을 불러오세요.');
      return;
    }
    setMonitoring(true);
    setPaused(false);
    setMonitorState('monitoring');
    setOcrError(null);
  };

  const pauseMonitoring = () => {
    const next = !paused;
    setPaused(next);
    setMonitorState(next ? 'paused' : 'monitoring');
  };

  const stopMonitoring = () => {
    setMonitoring(false);
    setPaused(false);
    setMonitorState('idle');
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn } as unknown as MediaTrackConstraintSet] });
      setTorchOn((v) => !v);
    } catch {
      setTorchSupported(false);
      setOcrError('이 카메라/브라우저에서는 손전등 제어를 지원하지 않습니다.');
    }
  };

  const patchRow = (idx: number, p: Partial<ParsedRow>) =>
    setRows((rs) => rs.map((r, i) => (i === idx ? { ...r, ...p } : r)));

  const pending = rows.filter((r) => r.needsReview).length;
  const engineReady = engine === 'ready';

  const previewDisk = useMemo(() => {
    if (rowsMatchRecognition(rows, recognition)) return recognition.disk;
    return rowsToDisk(rows, mainCandidate);
  }, [rows, mainCandidate, data.disk, recognition]);
  const live = useMemo(() => {
    if (!preset || !previewDisk) return null;
    const target = resolveTarget(preset, previewDisk.slot);
    const analysis = analyze({ disk: previewDisk, valid: preset.valid, target });
    const score = computeScore(previewDisk, preset, profile, analysis);
    const badge = assess(previewDisk, preset, analysis);
    return { analysis, score, badge };
  }, [preset, profile, previewDisk]);

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>카메라 · 화면 OCR</h1>
          <p>
            후면 카메라(Android·HTTPS) 또는 화면/창 공유(Windows)로 디스크를 읽고 현재 프리셋 기준으로 실시간 평가합니다.
            인식 결과는 적용 전에 확인·수정해야 합니다.
          </p>
        </div>
        <div className="btn-row" style={{ marginLeft: 'auto' }}>
          <Chip tone={engineReady ? 'ok' : 'unconfirmed'}>{engineReady ? 'OCR 엔진 준비됨' : '엔진 미연결'}</Chip>
          <Chip tone="unconfirmed">더미/추정 상태 명확 표시</Chip>
        </div>
      </div>

      <Card title="초보자 3단계" subtitle="위에서부터 버튼을 하나씩 누르세요. 순서를 건너뛰면 안 됩니다.">
        <div className="stack" style={{ gap: 8 }}>
          <div className="list-item">
            <div className="row-between">
              <strong className="small">1. OCR 엔진 불러오기</strong>
              <Chip tone={engineReady ? 'ok' : engine === 'error' ? 'bad' : 'unconfirmed'}>
                {engineReady ? '준비됨' : engine === 'loading' ? '불러오는 중' : engine === 'error' ? '오류' : '대기'}
              </Chip>
            </div>
            <p className="field-hint" style={{ margin: '4px 0 8px' }}>
              한 번만 누르면 됩니다. “준비됨”이 나오면 2단계로 가세요. 실패하면 잠시 뒤 다시 누르세요.
            </p>
            <Button size="sm" onClick={() => void loadEngine()} disabled={engine === 'loading'}>
              {engineReady ? '엔진 다시 불러오기' : 'OCR 엔진 불러오기'}
            </Button>
          </div>
          <div className="list-item">
            <div className="row-between">
              <strong className="small">2. 카메라 켜기 · 권한 허용</strong>
              <Chip tone={camState === 'on' ? 'ok' : camState === 'error' ? 'bad' : 'unconfirmed'}>
                {camState === 'on' ? '켜짐' : camState === 'starting' ? '여는 중' : camState === 'error' ? '오류' : '꺼짐'}
              </Chip>
            </div>
            <p className="field-hint" style={{ margin: '4px 0 8px' }}>
              버튼을 누르고 브라우저가 물으면 “허용”을 누르세요. 후면 카메라가 기본입니다. Windows는 “화면/창 공유”를 쓰세요.
            </p>
            <Button size="sm" variant="primary" onClick={() => void startCamera()} disabled={camState === 'starting' || camState === 'on'}>
              {camState === 'on' ? '카메라 켜짐' : '카메라 켜기'}
            </Button>
          </div>
          <div className="list-item">
            <div className="row-between">
              <strong className="small">3. 감시 시작 · 자동 인식</strong>
              <Chip tone={monitoring ? 'ok' : 'unconfirmed'}>{monitoring ? '감시 중' : '대기'}</Chip>
            </div>
            <p className="field-hint" style={{ margin: '4px 0 8px' }}>
              게임에서 디스크 상세 화면을 가이드 네모 안에 크게 맞춥니다. 값이 나오면 “계산기에 적용”을 누르세요.
            </p>
            <Button size="sm" variant="primary" onClick={startMonitoring} disabled={camState !== 'on' || !engineReady || monitoring}>
              감시 시작
            </Button>
          </div>
          {!preset && (
            <div className="banner">
              <span aria-hidden="true">⚠</span>
              <div>
                프리셋이 없어 실시간 평가가 제한됩니다.{' '}
                <button type="button" className="link-btn" onClick={() => navigate('presets')}>프리셋을 먼저 만들기</button>
              </div>
            </div>
          )}
        </div>
      </Card>

      <div className="banner">
        <span aria-hidden="true">🔒</span>
        <div>
          촬영 이미지는 서버로 전송되지 않고 브라우저 안에서만 처리됩니다. OCR 엔진 코드·언어 데이터는 앱에 포함된
          로컬 파일을 먼저 사용하고, 로컬 파일을 읽을 수 없을 때만 CDN에서 내려받습니다. 인식 정확도는 촬영 환경에 따라
          낮을 수 있으며, 모든 값은 적용 전에 직접 확인해야 합니다.
          <br />
          화면 공유는 Windows Chrome/Edge에서 창·탭·화면을 선택해 사용할 수 있고, 영역 지정 캡처는 브라우저 지원에 따라
          제한됩니다. Android는 HTTPS 접속 후 후면 카메라를 사용하세요.
        </div>
      </div>

      <Card
        title="실시간 자동 인식"
        subtitle="상세 화면 후보를 먼저 감지하고, 감지된 동안에만 OCR을 실행합니다. 같은 디스크는 fingerprint로 중복 제거합니다."
        right={
          <Chip tone={monitoring ? (paused ? 'warn' : 'ok') : 'default'}>
            {paused ? '일시정지' : monitoring ? '감시 중' : '대기'}
          </Chip>
        }
      >
        <div className="stack">
          <div className="btn-row">
            <Button variant="primary" onClick={startMonitoring} disabled={camState !== 'on' || engine !== 'ready' || monitoring}>
              감시 시작
            </Button>
            <Button onClick={pauseMonitoring} disabled={!monitoring}>
              {paused ? '재개' : '일시정지'}
            </Button>
            <Button variant="ghost" onClick={stopMonitoring} disabled={!monitoring}>
              종료
            </Button>
            {torchSupported && source === 'camera' && (
              <Button onClick={() => void toggleTorch()}>{torchOn ? '손전등 끄기' : '손전등 켜기'}</Button>
            )}
            {desktop?.isElectron && (
              <Button variant="ghost" onClick={() => void desktop.openResultWindow?.()}>결과 창 열기</Button>
            )}
          </div>
          {desktop?.isElectron && (
            <div className="list-item" style={{ border: '2px solid var(--accent)', background: 'color-mix(in srgb, var(--accent) 10%, var(--surface))' }}>
              <div className="row-between">
                <strong className="small" style={{ color: 'var(--accent)', fontWeight: 700 }}>Windows 캡처 대상 (중요)</strong>
                <Button size="sm" variant="ghost" onClick={() => void refreshDesktopSources()}>새로고침</Button>
              </div>
              <select
                className="select"
                value={selectedSourceId}
                onChange={(e) => {
                  setSelectedSourceId(e.target.value);
                  void desktop.selectSource?.(e.target.value);
                }}
                aria-label="캡처할 게임 창 선택"
              >
                {desktopSources.length === 0 ? (
                  <option value="">창 목록을 불러오는 중…</option>
                ) : (
                  <option value="">캡처할 창/화면을 선택하세요</option>
                )}
                {desktopSources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.kind === 'screen' ? '[화면] ' : '[창] '}{s.name}
                  </option>
                ))}
              </select>
              <p className="field-hint">선택한 창/화면만 캡처합니다. 선택 후 아래 ‘화면/창 공유’를 누르면 Electron이 해당 소스를 연결합니다.</p>
            </div>
          )}
          <Toggle
            label="상세 화면 자동 감지"
            hint="밝기·에지·텍스트 밀도를 먼저 확인하고, 상세 화면 후보일 때만 OCR을 실행합니다. 수동 ‘지금 인식’은 항상 실행됩니다."
            checked={data.settings.ocrAutoDetect}
            onChange={(v) => setSettings({ ocrAutoDetect: v })}
          />
          <div className="stat-grid">
            <Stat label="감시 상태" value={monitorState === 'waiting' ? '상세 화면 대기' : monitorState === 'analyzing' ? 'OCR 분석 중' : monitorState === 'result' ? '인식 완료' : monitorState === 'detected' ? '화면 감지' : monitorState === 'paused' ? '일시정지' : monitoring ? '감시 중' : '대기'} />
            <Stat label="이미지 신호" value={detection ? `${Math.round(detection.score * 100)}%` : '—'} />
            <Stat label="OCR 신뢰도" value={recognition ? `${Math.round(recognition.confidence.overall * 100)}%` : '—'} />
            <Stat label="인식 이력" value={`${history.length}건`} />
          </div>
          {detection && (
            <p className="field-hint">
              에지 {Math.round(detection.edge * 100)}% · 대비 {detection.contrast} · 텍스트 밀도 {Math.round(detection.textLike * 100)}%
              {detection.reasons.length ? ` · ${detection.reasons.join(' · ')}` : ''}
            </p>
          )}
          {recognition ? (
            <div className="list-item">
              <div className="row-between">
                <strong className="small">현재 인식 결과</strong>
                <Chip tone={recognition.needsReview ? 'warn' : 'ok'}>
                  {recognition.needsReview ? '확인 필요' : '확정 가능'} · {Math.round(recognition.confidence.overall * 100)}%
                </Chip>
              </div>
              <div className="kv">
                <span>디스크</span>
                <span>
                  {recognition.slot != null
                    ? `${recognition.slot}번${(recognition.fieldConfidence.slot ?? 1) < 0.9 ? ' (추정)' : ''}`
                    : '슬롯 미확인'}{' '}
                  · +{recognition.level}{recognition.fieldConfidence.level != null && recognition.fieldConfidence.level < 0.9 ? ' (추정)' : ''} ·{' '}
                  {recognition.mainStat ? mainStatLabel(recognition.mainStat) : '주옵션 미확인'}
                  {recognition.mainStat && (recognition.fieldConfidence.mainStat ?? 1) < 0.9 ? ' (추정)' : ''}
                  {recognition.mainValue != null ? ` ${recognition.mainValue}` : ''}
                </span>
              </div>
              <div className="kv">
                <span>부옵션</span>
                <span className="tiny">
                  {recognition.substats.length
                    ? recognition.substats.map((s) => `${s.label} ${s.value} (${Math.round(s.confidence * 100)}%)`).join(' · ')
                    : '미확인'}
                </span>
              </div>
              <div className="row-between tiny muted">
                <span>{recognition.source === 'screen' ? '화면 공유' : '카메라'} · {recognition.fingerprint}</span>
                <span>{RECOGNITION_MODEL}</span>
              </div>
              {recognition.warnings.length > 0 && (
                <p className="field-hint">확인 필요: {recognition.warnings.join(' · ')}</p>
              )}
            </div>
          ) : (
            <p className="field-hint">디스크 상세 화면이 감지되면 슬롯·레벨·주옵션·부옵션과 신뢰도를 여기에 표시합니다. 값은 적용 전에 확인·수정할 수 있습니다.</p>
          )}
          {history.length > 0 && (
            <details className="hint-box" open>
              <summary style={{ cursor: 'pointer', fontWeight: 600 }}>인식 기록 {history.length}건</summary>
              <div className="btn-row" style={{ marginTop: 6 }}>
                <Button size="sm" variant="ghost" onClick={() => { setHistory([]); lastFingerprintRef.current = null; flash?.('인식 기록을 지웠습니다.'); }}>기록 지우기</Button>
              </div>
              <div className="stack" style={{ gap: 6, marginTop: 8 }}>
                {history.map((h) => (
                  <div key={h.id} className="row-between tiny">
                    <span>
                      {new Date(h.at).toLocaleTimeString('ko-KR')} · {h.source === 'screen' ? '화면' : '카메라'} · {h.slot ?? '?'}번 · +{h.level} · {h.main}
                    </span>
                    <span className={h.needsReview ? 'muted' : ''}>{Math.round(h.confidence * 100)}%</span>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      </Card>

      <details className="hint-box" style={{ display: 'block' }}>
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
          10·14 지원 범위와 한계 — Windows 화면 캡처 / Android 후면 카메라 / ZZZ 앱 데이터 추출
        </summary>
        <div className="stack" style={{ gap: 10, marginTop: 10 }}>
          <div>
            <b className="small">10. Windows 캡처·Android 후면 카메라 실시간 모니터링</b>
            <ul className="small" style={{ paddingLeft: 18, margin: '6px 0 0', lineHeight: 1.65 }}>
              <li>
                Windows Chrome/Edge: 창·탭·화면 공유는 매번 사용자가 공유 대상을 직접 선택·승인해야 합니다. 게임 창을
                자동으로 찾아 상시 캡처하는 기능은 브라우저 보안상 제공되지 않으며, 공유 중지·탭 종료 시 멈춥니다. 영역
                지정 캡처(CropTarget)는 Chromium 계열에서만 지원됩니다.
              </li>
              <li>
                Android Chrome: HTTPS에서 후면 카메라를 실시간으로 사용할 수 있고 1~2초 간격으로 분석합니다. 화면이
                꺼지거나 브라우저가 백그라운드로 가면 카메라가 중지되므로 ‘완전한 상시 모니터링’은 불가능합니다. 게임과
                브라우저를 번갈아 보거나 분할 화면, 별도 기기 촬영을 사용하세요.
              </li>
              <li>
                공통: 화면 픽셀만 읽고 게임 메모리·계정 데이터는 읽지 않습니다. 인식 결과는 적용 전에 반드시 확인해야
                합니다.
              </li>
            </ul>
          </div>
          <div>
            <b className="small">14. ZZZ 앱 데이터 직접 추출이 불가능한 이유와 대안</b>
            <ul className="small" style={{ paddingLeft: 18, margin: '6px 0 0', lineHeight: 1.65 }}>
              <li>
                디스크 인벤토리는 서버가 관리하며, 로컬 앱 데이터는 암호화·난독화된 Unity 자산과 계정 토큰으로
                보호됩니다. 공식 디스크 인벤토리 API나 HoYoLAB 연동이 없습니다.
              </li>
              <li>
                앱 전용 저장소를 직접 읽으려면 루팅·ADB 백업·변조가 필요하고, 이는 이용약관 위반·계정 제재 위험이 있어
                Diski는 시도하지 않습니다.
              </li>
              <li>
                대안: 화면 OCR(카메라/창 공유), 수동 입력, JSON/CSV 백업·복원, 스크린샷을 띄워 OCR하는 방식. 계정
                로그인·자동 동기화는 제공하지 않습니다.
              </li>
            </ul>
          </div>
        </div>
      </details>

      <div className="grid grid-2">
        <Card
          title="카메라 · 화면 공유"
          subtitle="후면 카메라 우선 · 전/후면 전환 · Windows 화면/창 공유"
          right={
            <Button
              size="sm"
              onClick={() => {
                const next = facing === 'environment' ? 'user' : 'environment';
                setFacing(next);
                if (camState === 'on') void startCamera(next);
              }}
              disabled={camState === 'starting'}
            >
              {facing === 'environment' ? '후면 → 전면' : '전면 → 후면'}
            </Button>
          }
        >
          <div className="stack">
            <div className="video-box">
              <video ref={videoRef} playsInline muted aria-label="디스크 촬영 화면" />
              {camState !== 'on' && (
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9fb0c0', fontSize: 13, textAlign: 'center', padding: 16 }}>
                  {camState === 'starting' ? '카메라 권한을 요청하는 중…' : camState === 'error' ? '카메라를 사용할 수 없습니다' : '카메라가 꺼져 있습니다'}
                </div>
              )}
              {camState === 'on' && <div className={`guide-box${source === 'screen' ? ' guide-box-detail' : ''}`} />}
            </div>

            {camError && <div className="banner"><span>⚠</span><div>{camError}</div></div>}

            <div className="btn-row">
              {camState === 'on' ? (
                <>
                  <Button onClick={() => capture(true)} disabled={!engineReady || ocrState === 'analyzing'}>
                    지금 인식
                  </Button>
                  <Button variant="ghost" onClick={stopCamera}>
                    {source === 'screen' ? '공유 끄기' : '카메라 끄기'}
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="primary" onClick={() => void startCamera()} disabled={camState === 'starting'}>
                    카메라 켜기
                  </Button>
                  {screenSupported && (
                    <Button onClick={() => void startScreen()} disabled={camState === 'starting'}>
                      화면/창 공유 (Windows)
                    </Button>
                  )}
                </>
              )}
              <label className="btn btn-sm" style={{ cursor: 'pointer' }} title="스크린샷은 오른쪽 상세 패널을 자동으로 크롭합니다">
                이미지 업로드 (자동 크롭)
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    await recognizeUpload(f);
                  }}
                />
              </label>
            </div>

            <div className="row-between">
              <span className="field-label">분석 간격 (자동)</span>
              <select
                className="select"
                style={{ width: 'auto' }}
                value={data.settings.ocrInterval}
                onChange={(e) => setSettings({ ocrInterval: Number(e.target.value) as 0 | 500 | 1000 | 2000 })}
              >
                <option value={0}>수동만</option>
                <option value={500}>0.5초</option>
                <option value={1000}>1초</option>
                <option value={2000}>2초</option>
              </select>
            </div>
            <p className="field-hint">
              {source === 'screen'
                ? '화면 공유 중 — 오른쪽 상세 패널(주옵션·부옵션)을 우선 크롭하고, 필요하면 중앙/넓은 영역도 함께 확인합니다. 자동 인식은 1~2초 간격으로 상세 패널만 읽습니다.'
                : `감지 장치 ${devices.length}개 · 현재 방향 ${facing === 'environment' ? '후면' : '전면'}`}{' '}
              · 상세 패널·가운데·넓은 영역을 나눠 읽고 결과를 합칩니다. 중복 프레임은 1.5초 내 재인식하지 않습니다.
            </p>
          </div>
        </Card>

        <Card title="OCR 엔진" subtitle="Tesseract.js(앱 내부 우선, CDN 폴백) — 실패 시 상태를 숨기지 않고 표시합니다.">
          <div className="stack">
            <div className="kv">
              <span>상태</span>
              <span>{engine === 'ready' ? '준비됨' : engine === 'loading' ? '불러오는 중' : engine === 'error' ? '오류' : '미연결'}</span>
            </div>
            <div className="kv">
              <span>언어</span>
              <span>{data.settings.ocrLanguage === 'ko' ? '한국어+영어 (kor+eng)' : '영어 (eng)'}</span>
            </div>
            <div className="kv">
              <span>전처리</span>
              <span>{data.settings.ocrPreprocess ? '켜짐(대비 + Otsu 이진화)' : '꺼짐'}</span>
            </div>
            <div className="kv">
              <span>인식 영역</span>
              <span>오른쪽 상세 패널 우선 · 중앙/넓은 영역 보조</span>
            </div>
            <div className="row">
              <Button onClick={() => void loadEngine()} disabled={engine === 'loading'}>
                {engine === 'ready' ? '엔진 다시 불러오기' : 'OCR 엔진 불러오기'}
              </Button>
              <select
                className="select"
                style={{ width: 'auto' }}
                value={data.settings.ocrLanguage}
                onChange={(e) => setSettings({ ocrLanguage: e.target.value as 'ko' | 'en' })}
              >
                <option value="ko">한국어+영어</option>
                <option value="en">영어</option>
              </select>
            </div>
            <Toggle
              label="흑백 대비 전처리"
              hint="상세 패널을 크롭·확대한 뒤 명암을 늘리고, 어두운 화면은 반전한 뒤 Otsu 이진화합니다."
              checked={data.settings.ocrPreprocess}
              onChange={(v) => setSettings({ ocrPreprocess: v })}
            />
            <Toggle
              label="확인된 결과 자동 적용"
              hint="모든 행이 확인됨이고 3줄 이상일 때만 계산기 디스크를 자동 교체합니다."
              checked={data.settings.ocrAutoApply}
              onChange={(v) => setSettings({ ocrAutoApply: v })}
            />
            {engine === 'loading' && <Progress value={0.5} label="OCR 엔진을 불러오는 중…" />}
            {engineMsg && <div className="hint-box">{engineMsg}</div>}
            <div className="hint-box">{OCR_PROVIDER_NOTE}</div>
            {ocrError && <div className="banner"><span>⚠</span><div>{ocrError}</div></div>}
            {ocrState === 'analyzing' && <Progress value={0.6} label="이미지 인식 중…" />}
            {lastAt && <p className="tiny muted">마지막 인식: {fmtDateTime(lastAt)}</p>}
          </div>
        </Card>
      </div>

      <Card
        title="실시간 평가"
        subtitle="인식 결과를 현재 프리셋·프로필 기준으로 즉시 평가해 표시합니다(저장하지 않음). 카메라/화면 공유가 켜져 있으면 주기적으로 갱신됩니다."
        right={<Chip tone={live ? 'ok' : 'unconfirmed'}>{live ? '평가 가능' : '대기'}</Chip>}
      >
        {live ? (
          <div className="stack">
            <BadgePill badge={live.badge} big />
            <div className="stat-grid">
              <Stat label="유효 명중" value={`${live.analysis.hits} / ${live.analysis.target}`} />
              <Stat label="복합 점수" value={`${live.score.total} (${live.score.grade})`} />
              <Stat label="달성 확률(추정)" value={pct(live.analysis.successProb)} />
              <Stat label="인식 행" value={`${rows.length} · 확인 필요 ${pending}`} />
            </div>
            <div className="row">
              <Button
                variant="primary"
                disabled={pending > 0 || rows.length < 3}
                onClick={() => applyRows(rows, mainCandidate, true)}
              >
                계산기에 적용
              </Button>
              <span className="tiny muted">값을 수정하면 평가가 즉시 다시 계산됩니다.</span>
            </div>
          </div>
        ) : (
          <p className="field-hint">
            부옵션 3줄 이상이 인식되면 현재 프리셋 기준으로 판정·점수·확률을 표시합니다. 화면 공유는 Windows Chrome/Edge에서
            게임 창을 선택해 사용할 수 있고, Android는 HTTPS 접속 후 후면 카메라를 사용하세요.
          </p>
        )}
      </Card>

      <Card title="텍스트로 분석" subtitle="카메라/엔진이 없어도 항상 동작하는 경로입니다. 한 줄에 옵션명과 수치를 함께 붙여넣으세요.">
        <div className="stack">
          <Field label="OCR 텍스트" hint="예: '치명타 확률 2.4%' / '공격력 19' / '관통 수치 9' — 행 단위로 옵션명과 수치를 연결합니다.">
            <textarea
              className="input"
              rows={6}
              value={rawText}
              placeholder={'치명타 확률 2.4%\n공격력 3%\n관통 수치 9\n방어력 23'}
              onChange={(e) => setRawText(e.target.value)}
            />
          </Field>
          <div className="btn-row">
            <Button
              variant="primary"
              onClick={() => {
                applyText(rawText);
                setOcrState('done');
                setLastAt(Date.now());
              }}
              disabled={!rawText.trim()}
            >
              텍스트 분석
            </Button>
            <Button
              variant="ghost"
              onClick={async () => {
                try {
                  await navigator.clipboard?.writeText(rawText);
                  flash?.('OCR 텍스트를 복사했습니다.');
                } catch {
                  flash?.('복사 실패');
                }
              }}
              disabled={!rawText.trim()}
            >
              텍스트 복사
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                const spec = parseCharacterSpec(rawText);
                if (!preset) {
                  flash('활성 프리셋이 없습니다. 프리셋 화면에서 캐릭터를 먼저 만드세요.');
                  return;
                }
                const next = { ...preset, base: { ...preset.base, ...spec }, updatedAt: Date.now() };
                upsertPreset(next);
                flash('OCR 텍스트에서 캐릭터 기본 수치를 읽어 프리셋에 적용했습니다. 강공 계산기에서 “활성 프리셋”을 누르면 불러옵니다.');
              }}
              disabled={!rawText.trim()}
            >
              캐릭터 스펙으로 적용
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setRawText('');
                setRows([]);
                setWarnings([]);
                setMainCandidate(null);
                setOcrError(null);
                setOcrState('idle');
              }}
            >
              초기화
            </Button>
          </div>
        </div>
      </Card>

      <Card
        title="인식 결과 확인"
        subtitle="불확실 항목은 노란 테두리로 표시됩니다. 옵션·수치를 수정하고 ‘확인’을 눌러야 적용할 수 있습니다."
        right={<Chip tone={pending ? 'warn' : rows.length ? 'ok' : 'default'}>{pending ? `확인 필요 ${pending}건` : rows.length ? '모두 확인됨' : '결과 없음'}</Chip>}
      >
        {rows.length === 0 ? (
          <Empty
            title="인식된 행이 없습니다"
            desc="카메라 촬영·이미지 업로드·텍스트 붙여넣기 중 하나로 분석하세요. 인식이 안 되면 텍스트 붙여넣기로 직접 입력할 수 있습니다."
          />
        ) : (
          <div className="stack">
            {mainCandidate && (
              <div className="list-item">
                <div className="row-between">
                  <strong className="small">주옵션 후보</strong>
                  <span className="chip">{mainCandidate.statId ? MAIN_STAT_LABEL[mainCandidate.statId as MainStatId] ?? mainCandidate.statId : '미인식'}</span>
                </div>
                <p className="field-hint">
                  값 {mainCandidate.value ?? '—'} · 신뢰도 {Math.round(mainCandidate.confidence * 100)}% ·{' '}
                  {mainCandidate.statId && SLOT_MAIN_STATS[data.disk.slot].includes(mainCandidate.statId as MainStatId)
                    ? '현재 슬롯에서 적용 가능'
                    : '현재 슬롯 주옵션으로 적용 불가(계산기에서 직접 선택)'}
                </p>
              </div>
            )}

            {rows.map((r, i) => (
              <div className={`ocr-row ${r.needsReview ? 'needs-review' : ''}`} key={i}>
                <div>
                  <select
                    className="select"
                    value={r.statId ?? ''}
                    aria-label={`${i + 1}번째 인식 옵션`}
                    onChange={(e) => patchRow(i, { statId: (e.target.value || null) as SubstatId | MainStatId | null, needsReview: false })}
                  >
                    <option value="">옵션 선택</option>
                    {OCR_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <div className="ocr-raw">{r.raw}</div>
                </div>
                <NumericInput
                  min={0}
                  max={99999}
                  step={0.1}
                  value={r.value ?? 0}
                  ariaLabel={`${i + 1}번째 인식 수치`}
                  onChange={(v) => patchRow(i, { value: v, needsReview: false })}
                />
                <div className="col">
                  <span className={`chip ${r.needsReview ? 'chip-warn' : 'chip-ok'}`}>{Math.round(r.confidence * 100)}%</span>
                  {r.needsReview && (
                    <Button size="sm" variant="good" onClick={() => patchRow(i, { needsReview: false })}>
                      확인
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))}>
                    삭제
                  </Button>
                </div>
                {(r.reason || r.alternatives.length > 0) && (
                  <div style={{ gridColumn: '1 / -1' }} className="tiny muted">
                    {r.reason}
                    {r.alternatives.map((a) => (
                      <button
                        key={a.statId}
                        type="button"
                        className="chip clickable"
                        style={{ marginLeft: 6 }}
                        onClick={() => patchRow(i, { statId: a.statId, value: a.value, needsReview: false })}
                      >
                        대안: {a.label} {a.value}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {warnings.length > 0 && <IssueList issues={warnings.map((w, i) => ({ code: `OCR-${i + 1}`, message: w }))} />}

            <div className="row">
              <Button
                variant="primary"
                disabled={pending > 0 || rows.length < 3}
                onClick={() => applyRows(rows, mainCandidate, true)}
              >
                계산기에 적용 ({rows.length}행)
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setRows((rs) => [...rs, { raw: '직접 추가', statId: null, value: 0, isPercent: null, confidence: 1, needsReview: true, reason: '직접 추가', alternatives: [] }]);
                }}
              >
                + 행 추가
              </Button>
              {pending > 0 && <span className="tiny muted">확인 필요 {pending}건을 먼저 확인하세요.</span>}
            </div>
            <p className="field-hint">
              적용 시 현재 디스크의 슬롯·주옵션을 유지하고 부옵션을 인식 결과로 교체합니다(강화 롤 0, +0 상태). 이미
              입력된 값은 계산기에서 다시 수정할 수 있습니다. 중복 옵션은 파서가 제거합니다.
            </p>
          </div>
        )}
      </Card>

      <Card title="적용 대상 디스크" subtitle="OCR 결과는 계산기의 현재 디스크에 적용됩니다. 디스크 입력은 계산기에서 수정하세요.">
        <div className="stack" style={{ gap: 6 }}>
          <div className="kv">
            <span>슬롯 / 주옵션</span>
            <span>
              {data.disk.slot}번 · {mainStatLabel(data.disk.mainStat)}
            </span>
          </div>
          <div className="kv">
            <span>레벨 / 부옵션</span>
            <span className="tiny">
              +{data.disk.level} · {data.disk.substats.map((s) => substatLabel(s.id)).join(' · ') || '없음'}
            </span>
          </div>
          <Button size="sm" variant="ghost" onClick={() => navigate('calculator')}>
            계산기에서 수정
          </Button>
        </div>
      </Card>
    </div>
  );
}
