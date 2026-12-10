import React, { useEffect, useRef, useState } from 'react';
import { Button, Chip, Field, Modal, Toggle } from './ui';
import { mainStatLabel, substatLabel } from '../lib/defs';
import { normalizeDisk } from '../lib/build';
import { recognizeText } from '../lib/recognition';
import type { RecognizedDisk } from '../lib/recognition';
import type { DiskState, SubstatId } from '../lib/types';

type OcrWorker = {
  recognize: (img: unknown) => Promise<{ data?: { text?: string } }>;
  setParameters?: (params: Record<string, string>) => Promise<unknown>;
  terminate: () => Promise<void>;
};
type CreateWorker = (lang: string, oem?: number, options?: Record<string, unknown>) => Promise<OcrWorker>;

let sharedWorker: OcrWorker | null = null;

/** 앱에 들어 있는 OCR 파일을 먼저 쓰고, 실패하면 CDN을 쓴다. */
async function getWorker(): Promise<OcrWorker> {
  if (sharedWorker) return sharedWorker;
  const localBase = new URL('./ocr/', document.baseURI);
  const langPath = localBase.href.replace(/\/$/, '');
  const workerPath = new URL('worker.min.js', localBase).href;
  const options = {
    workerPath,
    langPath,
    corePath: langPath,
    workerBlobURL: false,
  };
  try {
    const mod = (await import(/* @vite-ignore */ new URL('tesseract.esm.min.js', localBase).href)) as {
      createWorker?: CreateWorker;
      default?: { createWorker?: CreateWorker };
    };
    const fn = mod.createWorker ?? mod.default?.createWorker;
    if (!fn) throw new Error('앱 내부 OCR 모듈을 읽지 못했습니다.');
    sharedWorker = await fn('kor+eng', 1, options);
  } catch {
    const cdn = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js';
    const mod = (await import(/* @vite-ignore */ cdn)) as {
      createWorker?: CreateWorker;
      default?: { createWorker?: CreateWorker };
    };
    const fn = mod.createWorker ?? mod.default?.createWorker;
    if (!fn) throw new Error('OCR 엔진을 불러오지 못했습니다.');
    sharedWorker = await fn('kor+eng');
  }
  try {
    await sharedWorker.setParameters?.({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
  } catch {
    // 버전에 따라 지원하지 않을 수 있다.
  }
  return sharedWorker;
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
  return canvas.toDataURL('image/png');
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('이미지를 읽지 못했습니다.'));
    reader.readAsDataURL(file);
  });
}

function diskFromRecognition(rec: RecognizedDisk, slot: number): DiskState {
  const substats = rec.substats.map((s) => ({ id: s.id, rolls: s.rolls }));
  const targetSlot = rec.slot ?? slot;
  const disk = normalizeDisk(
    {
      slot: targetSlot,
      mainStat: rec.mainStat ?? undefined,
      level: 15,
      initialLines: substats.length >= 4 ? 4 : 3,
      setId: rec.disk?.setId ?? null,
      substats,
    },
    targetSlot,
  );
  return { ...disk, level: 15 };
}

export default function DiskOcrDialog({
  open,
  slot,
  onClose,
  onApply,
  onSaveMyDisk,
  continuous = false,
  onContinuousChange,
  onAdvance,
}: {
  open: boolean;
  slot: number;
  onClose: () => void;
  onApply: (disk: DiskState, extra: { name: string | null; values?: Partial<Record<SubstatId, number>> }) => void;
  onSaveMyDisk?: (disk: DiskState, extra: { name: string | null; values?: Partial<Record<SubstatId, number>> }) => void;
  /** 확인 후 다음 디스크 번호로 이어서 읽는다. */
  continuous?: boolean;
  onContinuousChange?: (value: boolean) => void;
  onAdvance?: () => void;
}) {
  const [text, setText] = useState('');
  const [rec, setRec] = useState<RecognizedDisk | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [apply, setApply] = useState(true);
  const [save, setSave] = useState(true);
  const [name, setName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setText('');
    setRec(null);
    setBusy(false);
    setMessage(null);
    setApply(true);
    setSave(true);
    setName('');
  }, [open, slot]);

  const analyze = (raw: string, source: 'camera' | 'screen') => {
    const recognized = recognizeText(raw, {
      source,
      fallbackDisk: normalizeDisk(undefined, slot),
    });
    setRec(recognized);
    setName(recognized.name ?? '');
    setMessage(
      recognized.detected
        ? `인식 완료. 신뢰도 ${Math.round(recognized.confidence.overall * 100)}%.`
        : '디스크로 확정하기 어렵습니다. 미리보기를 확인하고 필요한 값을 고쳐 주세요.',
    );
  };

  const runImage = async (dataUrl: string, source: 'camera' | 'screen') => {
    setBusy(true);
    setMessage('OCR 엔진을 준비하는 중입니다. 처음 한 번만 시간이 걸립니다.');
    try {
      const worker = await getWorker();
      setMessage('글자를 읽는 중입니다.');
      const result = await worker.recognize(dataUrl);
      const raw = result.data?.text ?? '';
      setText(raw);
      analyze(raw, source);
    } catch (e) {
      setMessage(`인식하지 못했습니다: ${(e as Error).message} 아래에 글자를 직접 붙여넣을 수 있습니다.`);
    } finally {
      setBusy(false);
    }
  };

  const onPickFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      await runImage(dataUrl, 'camera');
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  const startScreenShare = async () => {
    try {
      const media = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const video = document.createElement('video');
      video.srcObject = media;
      video.muted = true;
      await video.play();
      await new Promise((resolve) => setTimeout(resolve, 500));
      const frame = frameFromVideo(video);
      media.getTracks().forEach((track) => track.stop());
      await runImage(frame, 'screen');
    } catch (e) {
      setMessage(`화면 공유를 시작하지 못했습니다: ${(e as Error).message}`);
    }
  };

  const disk = rec ? diskFromRecognition(rec, slot) : null;
  const values = rec
    ? Object.fromEntries(rec.substats.map((s) => [s.id, s.value])) as Partial<Record<SubstatId, number>>
    : undefined;

  const confirm = () => {
    if (!disk) return;
    const extra = { name: name.trim() || rec?.name || null, values };
    if (save && onSaveMyDisk) onSaveMyDisk(disk, extra);
    if (apply) onApply(disk, extra);
    if (continuous && onAdvance) {
      onAdvance();
      return;
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      title={`${slot}번 디스크 OCR`}
      onClose={onClose}
      wide
      footer={
        <div className="row" style={{ marginLeft: 'auto' }}>
          <Button variant="ghost" onClick={onClose}>
            취소
          </Button>
          <Button onClick={confirm} disabled={!disk || busy}>
            확인
          </Button>
        </div>
      }
    >
      <div className="stack">
        <p className="field-hint" style={{ margin: 0 }}>
          디스크 상세 화면을 촬영하거나 화면을 공유하세요. 글자는 이 기기 안에서만 읽습니다. 읽지 못한 값은 직접
          고칠 수 있습니다.
        </p>
        {onContinuousChange ? (
          <Toggle
            checked={continuous}
            onChange={onContinuousChange}
            label="연속으로 읽기 (확인하면 다음 번호로 넘어갑니다)"
          />
        ) : null}

        <div className="chip-row">
          <Button size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>
            카메라로 가져오기
          </Button>
          <Button size="sm" variant="ghost" onClick={() => fileRef.current?.click()} disabled={busy}>
            이미지 파일
          </Button>
          <Button size="sm" variant="ghost" onClick={startScreenShare} disabled={busy}>
            화면공유로 가져오기
          </Button>
          {busy ? <Chip tone="warn">처리 중</Chip> : null}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          style={{ display: 'none' }}
          onChange={(e) => {
            void onPickFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {message ? <div className="hint-box">{message}</div> : null}

        <Field label="읽은 글자" hint="필요하면 글자를 고치고 다시 분석을 누르세요.">
          <textarea
            className="input"
            rows={4}
            value={text}
            placeholder="예) 4번 / +15 / 치명타 확률 24% / 공격력 9% / 치명타 피해 9.6% ..."
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        <div className="row">
          <Button size="sm" variant="ghost" onClick={() => analyze(text, 'camera')} disabled={!text.trim() || busy}>
            글자로 분석
          </Button>
        </div>

        {rec && disk ? (
          <div className="stack" style={{ gap: 8 }}>
            <div className="row-between">
              <b>미리보기</b>
              <span className="chip tiny">{rec.slot ?? slot}번</span>
            </div>
            <div className="hint-box">
              <div className="small">주옵션: {mainStatLabel(disk.mainStat)}</div>
              <div className="small" style={{ marginTop: 4 }}>
                부옵션:{' '}
                {disk.substats.length === 0
                  ? '없음'
                  : disk.substats
                      .map((s) => `${substatLabel(s.id)} ${s.rolls}회${values?.[s.id] != null ? ` (${values[s.id]})` : ''}`)
                      .join(' · ')}
              </div>
            </div>
            <Field label="디스크 이름" hint="세트 이름이 읽히면 자동으로 들어갑니다.">
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Toggle checked={apply} onChange={setApply} label={`${slot}번 디스크 칸에 적용`} />
            {onSaveMyDisk ? (
              <Toggle checked={save} onChange={setSave} label="마이 디스크에 담기" />
            ) : null}
            {rec.warnings.length > 0 ? (
              <ul className="small" style={{ paddingLeft: 18, margin: 0 }}>
                {rec.warnings.slice(0, 6).map((w, i) => (
                  <li key={`${w}-${i}`}>{w}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
