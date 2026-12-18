import React, { Suspense, lazy, useState } from 'react';
import { Button, Card, Chip, Field, Stat, Toggle } from '../components/ui';
import { TutorialButton, TutorialModal } from '../components/TutorialModal';
import type { OcrMethod } from '../components/DiskOcrDialog';
// OCR 창은 열 때 불러온다. 첫 화면에 OCR 엔진(1MB)을 함께 싣지 않는다.
const DiskOcrDialog = lazy(() => import('../components/DiskOcrDialog'));
import { DISC_SET_EFFECTS } from '../lib/data/discSetEffects';
import { mainStatLabel, substatLabel } from '../lib/defs';
import { computeHits } from '../lib/hits';
import { analyze } from '../lib/prob';
import { normalizeDisk } from '../lib/build';
import { GOAL_MODE_LABEL, type Account } from '../lib/account';
import { saveMyDisk as saveMyDiskToList } from '../lib/myDisks';
import { useToast } from '../lib/toast';
import { detectPlatform, supportsScreenShare } from '../lib/menuMode';
import type { DiskState, SubstatId } from '../lib/types';

/** 마지막 강화 판단은 앱을 닫아도 남긴다. */
const ENHANCE_LAST_KEY = 'diski.enhanceLast.v1';

type ReadSource = 'camera' | 'screen';

function readLastEnhance(): { disk: DiskState; below15: boolean; source: ReadSource } | null {
  try {
    const raw = localStorage.getItem(ENHANCE_LAST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.disk || typeof parsed.disk !== 'object') return null;
    return {
      disk: parsed.disk as DiskState,
      below15: Boolean(parsed.below15),
      source: parsed.source === 'screen' ? 'screen' : 'camera',
    };
  } catch {
    return null;
  }
}

function writeLastEnhance(disk: DiskState, below15: boolean, source: ReadSource): void {
  try {
    localStorage.setItem(ENHANCE_LAST_KEY, JSON.stringify({ disk, below15, source }));
  } catch {
    // 저장이 막힌 환경에서는 이번 화면에서만 동작한다.
  }
}

type Verdict = { label: string; tone: 'ok' | 'warn' | 'bad' };
type StartMethod = Exclude<OcrMethod, 'choice'>;

function goalTarget(account: Account, slot: number, hits: number): number {
  if (account.goals.mode === 'perDisk') {
    return Math.max(1, Math.min(9, Math.round(account.goals.perDisk[slot - 1] ?? 3)));
  }
  if (account.goals.mode === 'total' && account.goals.total > 0) {
    let otherHits = 0;
    for (let n = 1; n <= 6; n += 1) {
      if (n === slot) continue;
      const other = normalizeDisk(account.draft.disks?.[n - 1], n);
      otherHits += computeHits(other.substats, account.valid).hits;
    }
    return Math.max(1, Math.min(9, account.goals.total - otherHits));
  }
  return Math.max(1, Math.min(9, hits + 1));
}

function analysisFor(disk: DiskState, account: Account) {
  const currentHits = computeHits(disk.substats, account.valid).hits;
  const target = goalTarget(account, disk.slot, currentHits);
  const analysis = analyze({ disk, valid: account.valid, target });
  let verdict: Verdict;
  if (analysis.hits >= analysis.target) {
    verdict = { label: '목표 달성', tone: 'ok' };
  } else if (analysis.eventsLeft <= 0) {
    verdict = { label: '달성 불가', tone: 'bad' };
  } else if (analysis.successProb >= 0.7) {
    verdict = { label: '계속 강화 추천', tone: 'ok' };
  } else if (analysis.successProb >= 0.4) {
    verdict = { label: '신중히 강화', tone: 'warn' };
  } else {
    verdict = { label: '중지 추천', tone: 'bad' };
  }
  return { analysis, verdict, target };
}

function ScanAnalysis({
  disk,
  account,
  allowMaxLevel = false,
}: {
  disk: DiskState;
  account: Account;
  /** 라이브에서 15레벨 미만을 먼저 본 뒤 15가 된 경우에만 확률을 보여 준다. */
  allowMaxLevel?: boolean;
}) {
  const setName = DISC_SET_EFFECTS.find((s) => s.id === disk.setId)?.name ?? `${disk.slot}번 디스크`;
  if (disk.level === 15 && !allowMaxLevel) {
    return (
      <div className="scan-analysis scan-no-upgrade">
        <div className="row-between">
          <div>
            <b>강화 필요가 없는 디스크입니다.</b>
            <div className="small muted">
              {setName} · {disk.slot}번 · +15
            </div>
          </div>
          <Chip tone="ok">+15</Chip>
        </div>
        <p className="field-hint" style={{ margin: 0 }}>
          이미 +15입니다. 더 강화할 수 없어 확률을 계산하지 않습니다. 레벨이 오르는 순간을 보면 다시 계산합니다.
        </p>
      </div>
    );
  }
  const { analysis, verdict, target } = analysisFor(disk, account);
  return (
    <div className="scan-analysis">
      <div className="row-between">
        <div>
          <b>{setName}</b>
          <div className="small muted">
            {disk.slot}번 · +{disk.level} · {mainStatLabel(disk.mainStat)}
          </div>
        </div>
        <Chip tone={verdict.tone}>{verdict.label}</Chip>
      </div>
      <div className="stat-grid scan-stats">
        <Stat label="목표 명중" value={`${analysis.hits} / ${target}`} />
        <Stat label="도달 확률 (추정)" value={`${Math.round(analysis.successProb * 100)}%`} />
        <Stat label="남은 강화" value={`${analysis.eventsLeft}회`} />
        <Stat label="예상 최종 명중" value={analysis.expectedHits.toFixed(1)} />
      </div>
      <div className="scan-substats">
        {disk.substats.length === 0
          ? '부옵션 없음'
          : disk.substats.map((s) => `${substatLabel(s.id)} ${s.rolls}회`).join(' · ')}
      </div>
      <p className="field-hint" style={{ margin: 0 }}>
        지금 값 기준 추정 · 목표: {GOAL_MODE_LABEL[account.goals.mode]}
      </p>
    </div>
  );
}

export default function DiskEnhanceTab({
  account,
  onChange,
}: {
  account: Account;
  onChange: (next: Partial<Account>) => void;
}) {
  const toast = useToast();
  const platform = detectPlatform();
  const isNative = platform === 'native';
  const canScreenShare = supportsScreenShare(platform);
  const defaultStartMethod: StartMethod | undefined = canScreenShare ? 'screen' : undefined;
  const [ocrOpen, setOcrOpen] = useState(false);
  // 읽을 번호는 OCR이 디스크 이름 옆 [1]에서 읽는다. 여기 값은 읽지 못했을 때만 쓴다.
  const slot = 1;
  const [autoScan, setAutoScan] = useState(true);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  // 화면 공유를 쓸 수 없으면 카메라·파일 선택 화면부터 보여 준다.
  const [startMethod, setStartMethod] = useState<StartMethod | undefined>(defaultStartMethod);
  const remembered = useState(readLastEnhance)[0];
  const [lastDisk, setLastDisk] = useState<DiskState | null>(remembered?.disk ?? null);
  const [lastSource, setLastSource] = useState<ReadSource>(remembered?.source ?? 'camera');
  const [sawBelow15, setSawBelow15] = useState(remembered?.below15 ?? false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const saveMyDisk = (
    disk: DiskState,
    extra: { name: string | null; values?: Partial<Record<SubstatId, number>>; source?: ReadSource },
  ): string | null => {
    const list = [...account.myDisks];
    const result = saveMyDiskToList(list, disk, {
      name: extra.name,
      values: extra.values,
      source: extra.source ?? 'camera',
    });
    if (!result.ok) return null;
    if (result.duplicate) {
      toast.show('이미 등록된 디스크입니다.');
      return result.id;
    }
    onChange({ myDisks: list });
    toast.show('디스크를 등록했습니다.');
    return result.id;
  };

  const openRead = (method?: StartMethod) => {
    setStartMethod(method);
    setSawBelow15(false);
    setSaveNotice(null);
    setLastDisk(null);
    setLastSource('camera');
    if (method === 'camera' || method === 'screen') setAutoScan(true);
    setOcrOpen(true);
  };

  const handleRecognition = (disk: DiskState) => {
    if (disk.level < 15) setSawBelow15(true);
  };

  const handleSaveLast = () => {
    if (!lastDisk) return;
    const name = DISC_SET_EFFECTS.find((s) => s.id === lastDisk.setId)?.name ?? null;
    const list = [...account.myDisks];
    const result = saveMyDiskToList(list, lastDisk, { name, source: lastSource });
    if (!result.ok) {
      toast.show(result.error, 'warn');
      setSaveNotice(result.error);
      return;
    }
    if (result.duplicate) {
      toast.show('이미 등록된 디스크입니다.');
      setSaveNotice('이미 등록된 디스크입니다.');
      return;
    }
    onChange({ myDisks: list });
    toast.show('디스크를 등록했습니다.');
    setSaveNotice('디스크를 등록했습니다.');
  };

  return (
    <div className="stack">
      <div className="hint-box" style={{ margin: 0 }}>
        {isNative ? (
          <>
            <b>APK에서는 카메라·사진·파일로 읽습니다.</b> · 화면 공유는 지원하지 않습니다.
          </>
        ) : canScreenShare ? (
          <>
            <b>권장 환경: 컴퓨터 exe 또는 웹</b> · 강화 확률은 화면 공유로 빠르게 읽습니다.
          </>
        ) : (
          <>
            <b>이 브라우저에서는 화면 공유를 지원하지 않습니다.</b> · 카메라·사진·파일로 읽습니다.
          </>
        )}
      </div>
      <Card title="디스크 읽기" subtitle="디스크 상세를 비추고 읽기를 누르세요.">
        <Button variant="primary" onClick={() => openRead(defaultStartMethod)}>
          {canScreenShare ? '화면 공유로 읽기' : '디스크 읽기'}
        </Button>
        <p className="field-hint" style={{ margin: 0 }}>
          {canScreenShare
            ? '화면 공유로 빠르게 읽습니다. 카메라와 사진은 이 화면에서 쓰지 않습니다.'
            : '카메라로 비추거나 사진·스크린샷을 고르면 읽습니다.'}
        </p>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <TutorialButton label="강화 확률 읽는 법" onClick={() => setTutorialOpen(true)} />
        </div>
        <div style={{ marginTop: 10 }}>
          <Toggle
            checked={autoScan}
            onChange={setAutoScan}
            label="레벨이 오르면 자동 인식"
            hint="디스크를 강화할 때 새 부옵션을 바로 확인합니다."
          />
        </div>
      </Card>

      <Card title="강화 판단" subtitle="목표 명중에 도달할 확률입니다.">
        {lastDisk ? (
          <div className="stack" style={{ gap: 8 }}>
            <ScanAnalysis disk={lastDisk} account={account} allowMaxLevel={sawBelow15} />
            <div className="row" style={{ alignItems: 'center' }}>
              <Button variant="primary" onClick={handleSaveLast}>
                등록
              </Button>
              {saveNotice ? <span className="small muted">{saveNotice}</span> : null}
            </div>
          </div>
        ) : (
          <p className="field-hint" style={{ margin: 0 }}>
            디스크를 읽으면 확률이 여기에 나옵니다.
          </p>
        )}
      </Card>

      {ocrOpen ? (
        <Suspense fallback={<div className="ocr-loading-skeleton">읽기 화면을 불러오는 중…</div>}>
      <DiskOcrDialog
        open={ocrOpen}
        slot={slot}
        initialMethod={startMethod}
        showAutoScan
        levelChangeOnly
        mainStatOnly
        methods={canScreenShare ? ['screen'] : ['camera', 'file']}
        autoScan={autoScan}
        onAutoScanChange={setAutoScan}
        onClose={() => setOcrOpen(false)}
        onRecognition={handleRecognition}
        onApply={(disk, extra) => {
          const source = extra.source ?? 'camera';
          if (disk.level < 15) setSawBelow15(true);
          setLastDisk(disk);
          setLastSource(source);
          writeLastEnhance(disk, disk.level < 15 || sawBelow15, source);
          setSaveNotice(null);
          setOcrOpen(false);
        }}
        onSaveMyDisk={saveMyDisk}
        applyLabel="이 디스크로 확률 계산"
        renderAnalysis={(disk) => (
          <ScanAnalysis disk={disk} account={account} allowMaxLevel={sawBelow15} />
        )}
      />
        </Suspense>
      ) : null}
      <TutorialModal
        open={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        title="강화 확률 읽는 법"
        image="/tutorial/enhance-1.jpg"
        steps={[
          '강화 확률 탭에서 디스크 읽기를 누릅니다.',
          isNative
            ? 'APK에서는 카메라·사진·파일로 읽습니다.'
            : canScreenShare
              ? 'EXE/PC 웹에서는 화면 공유로 읽습니다.'
              : '이 브라우저에서는 카메라·사진·파일로 읽습니다.',
          '읽은 디스크로 다음 강화 결과와 명중 확률을 확인합니다.',
          '레벨이 오르면 자동 인식으로 새 부옵션을 바로 확인할 수 있습니다.',
        ]}
      />
    </div>
  );
}
