import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BadgePill, Button, Card, Chip, Empty, Field, IssueList, NumericInput, Progress, Stat, Toggle } from '../components/ui';
import { MAIN_STAT_LABEL, SLOT_MAIN_STATS, SUBSTATS, mainStatLabel, substatLabel } from '../lib/defs';
import { OCR_PROVIDER_NOTE, parseOcrText, pickBestParse, type ParsedRow, type ParseResult } from '../lib/ocr';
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

export default function OcrScreen() {
  const { data, setDisk, setSettings, flash } = useStore();
  const preset = useActivePreset();
  const profile = useActiveProfile();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workerRef = useRef<{ recognize: (img: unknown) => Promise<{ data?: { text?: string } }>; terminate: () => Promise<void> } | null>(null);
  const analyzingRef = useRef(false);
  const lastFrameRef = useRef<{ hash: number; at: number } | null>(null);
  const captureRef = useRef<() => void>(() => {});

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

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCamState('off');
    setSource('camera');
  };

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      workerRef.current?.terminate().catch(() => undefined);
    };
  }, []);

  const startCamera = async (mode: 'environment' | 'user' = facing) => {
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
        video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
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
    setCamError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCamState('error');
      setCamError('이 브라우저에서는 화면 공유를 사용할 수 없습니다. Windows Chrome/Edge에서 HTTPS로 접속해 주세요.');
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
    setEngineMsg('');
    try {
      const url = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js';
      const mod = (await import(/* @vite-ignore */ url)) as { createWorker: (lang: string) => Promise<unknown> };
      const lang = data.settings.ocrLanguage === 'ko' ? 'kor+eng' : 'eng';
      const worker = (await mod.createWorker(lang)) as {
        recognize: (img: unknown) => Promise<{ data?: { text?: string } }>;
        terminate: () => Promise<void>;
      };
      workerRef.current = worker;
      setEngine('ready');
      setEngineMsg(`OCR 엔진 준비 완료 (언어: ${lang}). 이미지는 브라우저 안에서만 처리됩니다.`);
    } catch (e) {
      setEngine('error');
      setEngineMsg(`OCR 엔진을 불러오지 못했습니다: ${(e as Error).message}. 네트워크/CDN 차단 여부를 확인하세요. 텍스트 붙여넣기 분석은 항상 동작합니다.`);
    }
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

  const applyRows = (list: ParsedRow[], mainCand: ParsedRow | null, navigateAfter: boolean) => {
    const next = rowsToDisk(list, mainCand);
    if (!next) {
      flash('부옵션 3줄 이상이 인식되어야 계산기에 적용할 수 있습니다. 행을 수정/추가하세요.');
      return;
    }
    setDisk(next);
    flash('OCR 결과를 계산기에 적용했습니다. 강화 롤은 0으로 시작하며 계산기에서 수정할 수 있습니다.');
    if (navigateAfter) navigate('calculator');
  };

  const applyText = (text: string, parsedIn?: ParseResult) => {
    const parsed = parsedIn ?? parseOcrText(text, { mainStat: data.disk.mainStat, existing: [] });
    setRows(parsed.rows);
    setWarnings(parsed.warnings);
    setMainCandidate(parsed.mainCandidate);
    if (data.settings.ocrAutoApply && parsed.rows.length >= 3 && parsed.rows.every((r) => !r.needsReview)) {
      applyRows(parsed.rows, parsed.mainCandidate, false);
    }
  };

  const recognizeImage = async (image: string | string[]) => {
    if (!workerRef.current) {
      setOcrError('OCR 엔진이 준비되지 않았습니다. 위에서 “OCR 엔진 불러오기”를 먼저 실행하세요.');
      setOcrState('error');
      return;
    }
    if (analyzingRef.current) return;
    analyzingRef.current = true;
    setOcrState('analyzing');
    setOcrError(null);
    try {
      const images = Array.isArray(image) ? image : [image];
      const results: { text: string; parsed: ParseResult }[] = [];
      for (const img of images) {
        const res = await workerRef.current.recognize(img);
        const text = String(res?.data?.text ?? '');
        if (!text.trim()) continue;
        results.push({ text, parsed: parseOcrText(text, { mainStat: data.disk.mainStat, existing: [] }) });
      }
      if (results.length === 0) {
        setOcrError('이미지에서 텍스트를 찾지 못했습니다. 가이드 박스 안에 부옵션이 크게 보이도록 다시 촬영하세요.');
        setOcrState('error');
        return;
      }
      const bestParsed = pickBestParse(results.map((r) => r.parsed));
      const best = results.find((r) => r.parsed === bestParsed) ?? results[0];
      setRawText(best.text);
      applyText(best.text, best.parsed);
      setOcrState('done');
      setLastAt(Date.now());
    } catch (e) {
      setOcrError(`인식 중 오류: ${(e as Error).message}`);
      setOcrState('error');
    } finally {
      analyzingRef.current = false;
    }
  };

  /**
   * 화면/카메라 프레임에서 부옵션 영역만 잘라 확대하고,
   * 명암 스트레치(+선택적 이진화)로 Tesseract가 읽기 쉬운 형태를 만든다.
   */
  const capture = (manual = false) => {
    const video = videoRef.current;
    if (!video || camState !== 'on' || video.videoWidth === 0) return;
    if (engine !== 'ready') {
      setOcrError('카메라 인식에는 OCR 엔진이 필요합니다. “OCR 엔진 불러오기”를 눌러주세요. (텍스트 붙여넣기는 엔진 없이 동작)');
      return;
    }
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const cropW = Math.round(vw * (source === 'screen' ? 0.74 : 0.92));
    const cropH = Math.round(vh * (source === 'screen' ? 0.6 : 0.5));
    const sx = Math.max(0, Math.round((vw - cropW) / 2));
    const sy = Math.max(0, Math.round((vh - cropH) / 2));
    const scale = Math.min(3, Math.max(1.4, 1200 / Math.max(1, cropW)));

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(cropW * scale));
    canvas.height = Math.max(1, Math.round(cropH * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, canvas.width, canvas.height);
    const base = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const total = canvas.width * canvas.height;

    const render = (binary: boolean): string => {
      const img = new ImageData(new Uint8ClampedArray(base.data), base.width, base.height);
      const d = img.data;
      const hist = new Array<number>(256).fill(0);
      for (let i = 0; i < d.length; i += 4) {
        hist[Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2])] += 1;
      }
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
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) {
        const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        sum += Math.max(0, Math.min(255, ((g - lo) / span) * 255));
      }
      const mean = sum / total;
      const invert = mean < 128;
      const thr = Math.max(80, Math.min(210, (invert ? 255 - mean : mean) * 0.86));
      for (let i = 0; i < d.length; i += 4) {
        const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        let v = Math.max(0, Math.min(255, ((g - lo) / span) * 255));
        if (invert) v = 255 - v;
        if (binary) v = v > thr ? 255 : 0;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
      }
      ctx.putImageData(img, 0, 0);
      return canvas.toDataURL('image/jpeg', 0.92);
    };

    const variants = data.settings.ocrPreprocess ? (manual ? [render(false), render(true)] : [render(false)]) : [canvas.toDataURL('image/jpeg', 0.92)];
    const hash = hashString(variants[0].slice(0, 2000) + variants[0].length);
    const now = Date.now();
    if (lastFrameRef.current && lastFrameRef.current.hash === hash && now - lastFrameRef.current.at < 1500) {
      setOcrError('동일한 프레임이 감지되어 중복 인식을 건너뛰었습니다.');
      return;
    }
    lastFrameRef.current = { hash, at: now };
    void recognizeImage(variants);
  };
  captureRef.current = () => capture(false);

  useEffect(() => {
    if (data.settings.ocrInterval === 0 || camState !== 'on' || engine !== 'ready') return;
    const id = window.setInterval(() => captureRef.current(), data.settings.ocrInterval);
    return () => window.clearInterval(id);
  }, [data.settings.ocrInterval, camState, engine]);

  const patchRow = (idx: number, p: Partial<ParsedRow>) =>
    setRows((rs) => rs.map((r, i) => (i === idx ? { ...r, ...p } : r)));

  const pending = rows.filter((r) => r.needsReview).length;
  const engineReady = engine === 'ready';

  const previewDisk = useMemo(() => rowsToDisk(rows, mainCandidate), [rows, mainCandidate, data.disk]);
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

      <div className="banner">
        <span aria-hidden="true">🔒</span>
        <div>
          촬영 이미지는 서버로 전송되지 않고 브라우저 안에서만 처리됩니다. 다만 OCR 엔진 코드·언어 데이터는 CDN에서
          내려받습니다. 인식 정확도는 촬영 환경에 따라 낮을 수 있으며, 모든 값은 적용 전에 직접 확인해야 합니다.
          <br />
          화면 공유는 Windows Chrome/Edge에서 창·탭·화면을 선택해 사용할 수 있고, 영역 지정 캡처는 브라우저 지원에 따라
          제한됩니다. Android는 HTTPS 접속 후 후면 카메라를 사용하세요.
        </div>
      </div>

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
                Diski.net은 시도하지 않습니다.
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
              {camState === 'on' && <div className="guide-box" />}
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
              <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                이미지 업로드
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      void recognizeImage(String(reader.result ?? ''));
                    };
                    reader.onerror = () => setOcrError('이미지를 읽지 못했습니다.');
                    reader.readAsDataURL(f);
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
                ? '화면 공유 중 — 공유할 게임 창을 선택하면 중앙 영역을 1~2초 간격으로 인식합니다. 영역 캡처(CropTarget)는 Chrome 계열에서만 지원됩니다.'
                : `감지 장치 ${devices.length}개 · 현재 방향 ${facing === 'environment' ? '후면' : '전면'}`}{' '}
              · 중복 프레임은 1.5초 내 재인식하지 않습니다.
            </p>
          </div>
        </Card>

        <Card title="OCR 엔진" subtitle="Tesseract.js(CDN) 어댑터 — 실패 시 상태를 숨기지 않고 표시합니다.">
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
              <span>{data.settings.ocrPreprocess ? '켜짐(흑백 대비)' : '꺼짐'}</span>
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
              hint="크롭·확대 후 명암을 늘리고, 어두운 화면은 반전해 인식률을 보정합니다."
              checked={data.settings.ocrPreprocess}
              onChange={(v) => setSettings({ ocrPreprocess: v })}
            />
            <Toggle
              label="확인된 결과 자동 적용"
              hint="모든 행이 확인됨이고 3줄 이상일 때만 계산기 디스크를 자동 교체합니다."
              checked={data.settings.ocrAutoApply}
              onChange={(v) => setSettings({ ocrAutoApply: v })}
            />
            {engine === 'loading' && <Progress value={0.5} label="CDN에서 엔진을 내려받는 중…" />}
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
          <Field label="OCR 텍스트" hint="예: '치명타 확률 2.4%' / '공격력 19' / '관통 9' — 행 단위로 옵션명과 수치를 연결합니다.">
            <textarea
              className="input"
              rows={6}
              value={rawText}
              placeholder={'치명타 확률 2.4%\n공격력 3%\n관통 9\n방어력 23'}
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
