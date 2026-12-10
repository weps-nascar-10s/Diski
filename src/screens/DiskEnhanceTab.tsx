import React, { useState } from 'react';
import { Button, Card, Chip } from '../components/ui';
import DiskOcrDialog from '../components/DiskOcrDialog';
import type { Account } from '../lib/account';

type Props = { account: Account; onChange: (next: Partial<Account>) => void };

export default function DiskEnhanceTab({ account }: Props) {
  const [ocrOpen, setOcrOpen] = useState(false);
  const [lastDisk, setLastDisk] = useState<string | null>(null);

  return (
    <div className="stack">
      <Card title="강화도우미" subtitle="카메라로 디스크를 읽어 강화할지 추천받습니다.">
        <div className="stack" style={{ gap: 8 }}>
          <p style={{ margin: 0 }} className="small muted">
            디스크 강화 추천은 목표 명중 횟수를 3가지 방법으로 정할 수 있습니다.
          </p>
          <div className="chip-row">
            <Chip tone="ok">1. 계산기 목표값</Chip>
            <Chip tone="ok">2. 직접 입력</Chip>
            <Chip tone="ok">3. 자동 추천</Chip>
          </div>
          <Button onClick={() => setOcrOpen(true)}>카메라로 디스크 읽기</Button>
          {lastDisk ? <p className="small muted">마지막 인식: {lastDisk}</p> : null}
        </div>
      </Card>
      <DiskOcrDialog
        open={ocrOpen}
        slot={1}
        onClose={() => setOcrOpen(false)}
        onApply={(disk: any) => {
          setLastDisk(disk ? `${disk.slot}번 디스크` : null);
          setOcrOpen(false);
        }}
      />
    </div>
  );
}
