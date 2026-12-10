import React, { useState } from 'react';
import { Button, Card, Chip, Field } from '../components/ui';
import { CHARACTER_CATALOG } from '../lib/catalog';
import type { Account } from '../lib/account';

type Props = { account: Account; onChange: (next: Partial<Account>) => void };

export default function PerformanceCompareTab({ account }: Props) {
  const [charId, setCharId] = useState<string | null>(null);
  const [mode, setMode] = useState<'preset' | 'swap'>('preset');

  const dealers = CHARACTER_CATALOG.filter((c) => c.role === '강공');

  return (
    <div className="stack">
      <Card title="성능 비교" subtitle="딜러 캐릭터에 끼울 디스크 조합을 비교합니다.">
        <div className="stack" style={{ gap: 8 }}>
          <Field label="딜러 캐릭터">
            <select className="input" value={charId ?? ''} onChange={(e) => setCharId(e.target.value || null)}>
              <option value="">선택</option>
              {dealers.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
          <div className="chip-row">
            <Chip tone={mode === 'preset' ? 'ok' : undefined} onClick={() => setMode('preset')}>프리셋끼리 비교</Chip>
            <Chip tone={mode === 'swap' ? 'ok' : undefined} onClick={() => setMode('swap')}>마이디스크 교체 비교</Chip>
          </div>
          {mode === 'swap' ? (
            <p className="small muted">프리셋을 고른 뒤 마이디스크의 디스크를 해당 번호에 바꿔 끼워 비교합니다.</p>
          ) : null}
          <Button>비교 실행</Button>
        </div>
      </Card>
    </div>
  );
}
