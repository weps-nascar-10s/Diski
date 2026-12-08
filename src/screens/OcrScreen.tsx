import React, { useEffect, useRef, useState } from 'react';
import { Button, Card, Chip, Empty, Field, IssueList, Progress } from '../components/ui';
import { DiskEditor } from '../components/DiskEditor';
import { MAIN_STAT_LABEL, SLOT_MAIN_STATS, SUBSTATS, substatLabel } from '../lib/defs';
import { OCR_PROVIDER_NOTE, parseOcrText, type ParsedRow } from '../lib/ocr';
import { repairDisk } from '../lib/disk';
import { fmtDateTime } from '../lib/format';
import { navigate } from '../lib/router';
import type { MainStatId, SubstatId } from '../lib/types';
import { useStore } from '../store/store';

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
  const { data, setDisk, setSettings, flash, ensureSet } = useStore();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workerRef = useRef<{ recognize: (img: unknown) => Promise<{ data?: { text?: string } }>; terminate: () => Promise<void> } | null>(null);
  const analyzingRef = useRef(false);
  const lastFrameRef = useRef<{ hash: number; at: number } | null>(null);
  const captureRef = useRef<() => void>(() => {});

  const [camState, setCamState] = useState<CamState>('off');
  const [camError, setCamError] = useState<string | null>(null);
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

  const applyRows = (list: ParsedRow[], mainCand: ParsedRow | null, navigateAfter: boolean) => {
    const subRows = list.filter((r) => r.statId && SUBSTATS.some((s) => s.id === r.statId));
    if (subRows.length < 3) {
      flash('부옵션 3줄 이상이 인식되어야 계산기에 적용할 수 있습니다. 행을 수정/추가하세요.');
      return;
    }
    let mainStat: MainStatId = data.disk.mainStat;
    if (mainCand && mainCand.statId && SLOT_MAIN_STATS[data.disk.slot].includes(mainCand.statId as MainStatId)) {
      mainStat = mainCand.statId as MainStatId;
    }
    const subs = subRows.slice(0, 4).map((r) => ({ id: r.statId as SubstatId, rolls: 0 }));
    const next = repairDisk({
      ...data.disk,
      mainStat,
      level: 0,
      initialLines: subs.length >= 4 ? 4 : 3,
      substats: subs,
    });
    setDisk(next);
    flash('OCR 결과를 계산기에 적용했습니다. 강화 롤은 0으로 시작하며 계산기에서 수정할 수 있습니다.');
    if (navigateAfter) navigate('calculator');
  };

  const applyText = (text: string) => {
    const parsed = parseOcrText(text, { mainStat: data.disk.mainStat, existing: [] });
    setRows(parsed.rows);
    setWarnings(parsed.warnings);
    setMainCandidate(parsed.mainCandidate);
    if (data.settings.ocrAutoApply && parsed.rows.length >= 3 && parsed.rows.every((r) => !r.needsReview)) {
      applyRows(parsed.rows, parsed.mainCandidate, false);
    }
  };

  const recognizeImage = async (image: unknown) => {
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
      const res = await workerRef.current.recognize(image);
      const text = String(res?.data?.text ?? '');
      if (!text.trim()) {
        setOcrError('이미지에서 텍스트를 찾지 못했습니다. 가이드 박스 안에 부옵션이 크게 보이도록 다시 촬영하세요.');
        setOcrState('error');
        return;
      }
      setRawText(text);
      applyText(text);
      setOcrState('done');
      setLastAt(Date.now());
    } catch (e) {
      setOcrError(`인식 중 오류: ${(e as Error).message}`);
      setOcrState('error');
    } finally {
      analyzingRef.current = false;
    }
  };

  const capture = () => {
    const video = videoRef.current;
    if (!video || camState !== 'on' || video.videoWidth === 0) return;
    if (engine !== 'ready') {
      setOcrError('카메라 인식에는 OCR 엔진이 필요합니다. “OCR 엔진 불러오기”를 눌러주세요. (텍스트 붙여넣기는 엔진 없이 동작)');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    if (data.settings.ocrPreprocess) {
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const v = g > 140 ? 255 : g < 70 ? 0 : g;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
      }
      ctx.putImageData(img, 0, 0);
    }
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const hash = hashString(dataUrl.slice(0, 2000) + dataUrl.length);
    const now = Date.now();
    if (lastFrameRef.current && lastFrameRef.current.hash === hash && now - lastFrameRef.current.at < 1500) {
      setOcrError('동일한 프레임이 감지되어 중복 인식을 건너뛰었습니다.');
      return;
    }
    lastFrameRef.current = { hash, at: now };
    void recognizeImage(dataUrl);
  };
  captureRef.current = capture;

  useEffect(() => {
    if (data.settings.ocrInterval === 0 || camState !== 'on' || engine !== 'ready') return;
    const id = window.setInterval(() => captureRef.current(), data.settings.ocrInterval);
    return () => window.clearInterval(id);
  }, [data.settings.ocrInterval, camState, engine]);

  const patchRow = (idx: number, p: Partial<ParsedRow>) =>
    setRows((rs) => rs.map((r, i) => (i === idx ? { ...r, ...p } : r)));

  const pending = rows.filter((r) => r.needsReview).length;
  const engineReady = engine === 'ready';

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>카메라 · OCR 보조</h1>
          <p>인식 결과는 항상 확인·수정 후 적용합니다. 자동 적용은 설정에서 켠 경우에만 동작합니다.</p>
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
        </div>
      </div>

      <div className="grid grid-2">
        <Card
          title="카메라"
          subtitle="후면 카메라 우선 · 전/후면 전환 · 권한 요청"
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
                  <Button onClick={() => void capture()} disabled={!engineReady || ocrState === 'analyzing'}>
                    지금 인식
                  </Button>
                  <Button variant="ghost" onClick={stopCamera}>
                    카메라 끄기
                  </Button>
                </>
              ) : (
                <Button variant="primary" onClick={() => void startCamera()} disabled={camState === 'starting'}>
                  카메라 켜기
                </Button>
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
              감지 장치 {devices.length}개 · 현재 방향 {facing === 'environment' ? '후면' : '전면'} · 중복 프레임은 1.5초 내
              재인식하지 않습니다.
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
            {engine === 'loading' && <Progress value={0.5} label="CDN에서 엔진을 내려받는 중…" />}
            {engineMsg && <div className="hint-box">{engineMsg}</div>}
            <div className="hint-box">{OCR_PROVIDER_NOTE}</div>
            {ocrError && <div className="banner"><span>⚠</span><div>{ocrError}</div></div>}
            {ocrState === 'analyzing' && <Progress value={0.6} label="이미지 인식 중…" />}
            {lastAt && <p className="tiny muted">마지막 인식: {fmtDateTime(lastAt)}</p>}
          </div>
        </Card>
      </div>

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
                <input
                  className="input"
                  type="number"
                  step={0.1}
                  value={r.value ?? 0}
                  aria-label={`${i + 1}번째 인식 수치`}
                  onChange={(e) => patchRow(i, { value: Number(e.target.value), needsReview: false })}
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

      <Card title="현재 계산기 디스크" subtitle="OCR 적용 대상입니다.">
        <DiskEditor disk={data.disk} onChange={setDisk} sets={data.sets} onEnsureSet={ensureSet} />
      </Card>
    </div>
  );
}
