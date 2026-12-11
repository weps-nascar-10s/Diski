import React, { useState } from 'react';
import { Button, Card, Chip, Field, Stat, Toggle } from '../components/ui';
import DiskOcrDialog, { ReadMethodGrid, type OcrMethod } from '../components/DiskOcrDialog';
import { DISC_SET_EFFECTS } from '../lib/data/discSetEffects';
import { mainStatLabel, substatLabel } from '../lib/defs';
import { computeHits } from '../lib/hits';
import { analyze } from '../lib/prob';
import { normalizeDisk } from '../lib/build';
import { substatCountIssue } from '../lib/recognition';
import { GOAL_MODE_LABEL, newId, type Account, type MyDisk } from '../lib/account';
import type { DiskState, SubstatId } from '../lib/types';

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
          처음부터 15레벨(최대 레벨)로 인식되었습니다. 더 강화할 수 없는 디스크라 확률을 계산하지 않습니다.
          라이브 카메라로 15레벨 미만에서 15레벨로 오르는 것을 본 경우에만 강화 판단을 보여 줍니다.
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
        확률은 지금 인식한 값과 유효 옵션을 기준으로 한 추정입니다. 목표 방식: {GOAL_MODE_LABEL[account.goals.mode]}.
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
  const [ocrOpen, setOcrOpen] = useState(false);
  const [slot, setSlot] = useState(4);
  const [autoScan, setAutoScan] = useState(true);
  const [startMethod, setStartMethod] = useState<StartMethod>('camera');
  const [lastDisk, setLastDisk] = useState<DiskState | null>(null);
  const [sawBelow15, setSawBelow15] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const saveMyDisk = (
    disk: DiskState,
    extra: { name: string | null; values?: Partial<Record<SubstatId, number>> },
  ): string | null => {
    if (substatCountIssue(disk.level, disk.substats.length)) return null;
    const key = [
      disk.slot,
      disk.setId ?? '',
      disk.mainStat,
      disk.level,
      disk.substats.map((s) => `${s.id}:${s.rolls}`).sort().join(','),
    ].join('|');
    const existing = account.myDisks.find(
      (d) =>
        [d.slot, d.setId ?? '', d.mainStat, d.level, d.substats.map((s) => `${s.id}:${s.rolls}`).sort().join(',')].join('|') === key,
    );
    if (existing) return existing.id;
    const id = newId('disk');
    const entry: MyDisk = {
      id,
      name: extra.name,
      slot: disk.slot,
      setId: disk.setId,
      mainStat: disk.mainStat,
      level: disk.level,
      initialLines: disk.initialLines,
      substats: disk.substats,
      values: extra.values,
      source: 'camera',
      createdAt: Date.now(),
    };
    onChange({ myDisks: [...account.myDisks, entry] });
    return id;
  };

  const openRead = (method: StartMethod) => {
    setStartMethod(method);
    setSawBelow15(false);
    setSaveNotice(null);
    setLastDisk(null);
    if (method === 'camera' || method === 'screen') setAutoScan(true);
    setOcrOpen(true);
  };

  const handleRecognition = (disk: DiskState) => {
    if (disk.level < 15) setSawBelow15(true);
  };

  const handleSaveLast = () => {
    if (!lastDisk) return;
    const name = DISC_SET_EFFECTS.find((s) => s.id === lastDisk.setId)?.name ?? null;
    const saved = saveMyDisk(lastDisk, { name });
    setSaveNotice(saved ? '마이 디스크에 저장했습니다.' : '이미 마이 디스크에 있는 디스크입니다.');
  };

  return (
    <div className="stack">
      <Card
        title="디스크 읽기"
        subtitle="카메라·화면 공유에서는 디스크 레벨이 오를 때 자동으로 다시 읽습니다."
      >
        <ReadMethodGrid onPick={openRead} />
        <div className="grid grid-2" style={{ marginTop: 10 }}>
          <Field label="읽을 디스크 번호">
            <select
              className="select"
              value={slot}
              onChange={(e) => setSlot(Number(e.target.value))}
              aria-label="읽을 디스크 번호"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n}번
                </option>
              ))}
            </select>
          </Field>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <Toggle checked={autoScan} onChange={setAutoScan} label="레벨이 오르면 자동 인식" />
          </div>
        </div>
        <p className="field-hint" style={{ margin: 0 }}>
          자동 인식은 라이브 카메라·화면 공유에서만 동작합니다. 화면이 바뀔 때만 다시 읽고, 디스크 레벨이 오르면 새 부옵션을 확인합니다. 상세 정보가 안내선 안에 오게 해 주세요.
        </p>
      </Card>

      <Card title="강화 판단" subtitle="인식한 디스크의 유효 명중과 목표 도달 확률입니다.">
        {lastDisk ? (
          <div className="stack" style={{ gap: 8 }}>
            <ScanAnalysis disk={lastDisk} account={account} allowMaxLevel={sawBelow15} />
            <div className="row" style={{ alignItems: 'center' }}>
              <Button variant="primary" onClick={handleSaveLast}>
                마이 디스크에 저장
              </Button>
              {saveNotice ? <span className="small muted">{saveNotice}</span> : null}
            </div>
          </div>
        ) : (
          <p className="field-hint" style={{ margin: 0 }}>
            디스크를 읽으면 세트·번호·주옵션·부옵션·레벨을 인식하고, 현재 유효 옵션과 목표 명중을 기준으로 강화
            판단을 보여 줍니다.
          </p>
        )}
      </Card>

      <DiskOcrDialog
        open={ocrOpen}
        slot={slot}
        initialMethod={startMethod}
        showAutoScan
        levelChangeOnly
        autoScan={autoScan}
        onAutoScanChange={setAutoScan}
        onClose={() => setOcrOpen(false)}
        onRecognition={handleRecognition}
        onApply={(disk) => {
          if (disk.level < 15) setSawBelow15(true);
          setLastDisk(disk);
          setSaveNotice(null);
          setOcrOpen(false);
        }}
        onSaveMyDisk={saveMyDisk}
        applyLabel="이 디스크로 확률 계산"
        renderAnalysis={(disk) => (
          <ScanAnalysis disk={disk} account={account} allowMaxLevel={sawBelow15} />
        )}
      />
    </div>
  );
}
