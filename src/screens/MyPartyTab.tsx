import React, { useState } from 'react';
import { Button, Card, Chip, EmptyState, Field } from '../components/ui';
import { characterById, newId, type Account, type AccountPreset } from '../lib/account';
import type { Party } from '../lib/types';

export default function MyPartyTab({
  account,
  onChange,
  onNavigate,
}: {
  account: Account;
  onChange: (patch: Partial<Account>) => void;
  onNavigate?: (tab: string) => void;
}) {
  const [name, setName] = useState('');
  const [slots, setSlots] = useState<(string | null)[]>([null, null, null]);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'name'>('recent');
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const presetName = (id: string | null) => {
    if (!id) return '비어 있음';
    const p = account.presets.find((x) => x.id === id);
    if (!p) return '없는 프리셋';
    return `${characterById(p.characterId)?.name ?? '캐릭터'} · ${p.name}`;
  };

  const createParty = () => {
    if (!slots.some((s) => s)) {
      alert('최소 1명의 프리셋을 선택하세요.');
      return;
    }
    const now = Date.now();
    const party: Party = {
      id: newId('party'),
      name: name.trim() || `파티 ${account.parties.length + 1}`,
      presetIds: [...slots],
      createdAt: now,
      updatedAt: now,
    };
    onChange({ parties: [...account.parties, party] });
    setName('');
    setSlots([null, null, null]);
  };

  const deleteParty = (party: Party) => {
    if (!confirm(`"${party.name}" 파티를 삭제할까요?`)) return;
    onChange({ parties: account.parties.filter((p) => p.id !== party.id) });
  };

  const duplicateParty = (party: Party) => {
    const now = Date.now();
    const copy: Party = { ...party, id: newId('party'), name: `${party.name} 복사`, presetIds: [...party.presetIds], createdAt: now, updatedAt: now };
    onChange({ parties: [...account.parties, copy] });
  };

  const startRename = (party: Party) => {
    setRenameId(party.id);
    setRenameValue(party.name);
  };

  const saveRename = (party: Party) => {
    if (!renameValue.trim()) return;
    onChange({
      parties: account.parties.map((p) =>
        p.id === party.id ? { ...p, name: renameValue.trim(), updatedAt: Date.now() } : p,
      ),
    });
    setRenameId(null);
  };

  return (
    <div className="stack">
      <Card title="파티 만들기" subtitle="프리셋 3개를 한 파티로 묶습니다.">
        <div className="stack">
          <Field label="파티 이름">
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="예: 메인 파티"
              maxLength={40}
            />
          </Field>
          {[0, 1, 2].map((i) => (
            <Field key={i} label={`${i + 1}번 자리`}>
              <select
                className="select"
                value={slots[i] ?? ''}
                onChange={(e) => {
                  const next = [...slots];
                  next[i] = e.target.value || null;
                  setSlots(next);
                }}
              >
                <option value="">비어 있음</option>
                {account.presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {characterById(p.characterId)?.name ?? '캐릭터'} · {p.name}
                  </option>
                ))}
              </select>
            </Field>
          ))}
          <div className="row">
            <Button variant="primary" onClick={createParty} disabled={account.presets.length === 0}>
              파티 저장
            </Button>
          {account.presets.length === 0 ? (
            <p className="field-hint" style={{ margin: 0 }}>프리셋이 없어 파티를 만들 수 없습니다.</p>
          ) : null}
          {account.parties.length >= 10 ? (
            <p className="field-hint" style={{ margin: 0 }}>파티가 많습니다. 정리를 고려하세요.</p>
          ) : null}
          </div>
        </div>
      </Card>

      <Card title="저장된 파티" subtitle={`${account.parties.length}개`}>
        <div className="stack" style={{ marginBottom: 8 }}>
          <Field label="검색">
            <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="파티 이름" />
          </Field>
          <Field label="정렬">
            <select className="select" value={sortBy} onChange={(e) => setSortBy(e.target.value as 'recent' | 'name')}>
              <option value="recent">최근</option>
              <option value="name">이름</option>
            </select>
          </Field>
        </div>
        {account.parties.length === 0 ? (
          <EmptyState title="아직 저장한 파티가 없습니다." text="위에서 프리셋 3개를 묶어 저장하세요." />
        ) : (
          <div className="stack">
            {account.parties
              .filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
              .sort((a, b) => (sortBy === 'name' ? a.name.localeCompare(b.name) : b.updatedAt - a.updatedAt))
              .map((party) => (
              <div className="list-item" key={party.id}>
                <div className="row-between">
                  {renameId === party.id ? (
                    <input
                      className="input"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveRename(party);
                        if (e.key === 'Escape') setRenameId(null);
                      }}
                      maxLength={40}
                      autoFocus
                    />
                  ) : (
                    <b>{party.name}</b>
                  )}
                  <div className="row" style={{ gap: 6 }}>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onNavigate?.('synergy')}
                    >
                      시너지 보기
                    </Button>
                    {renameId === party.id ? (
                      <Button size="sm" variant="primary" onClick={() => saveRename(party)}>
                        저장
                      </Button>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => startRename(party)}>
                        이름 변경
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => duplicateParty(party)}>
                      복제
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => deleteParty(party)}>
                      삭제
                    </Button>
                  </div>
                </div>
                <div className="chip-row" style={{ marginTop: 6 }}>
                  {party.presetIds.map((id, i) => (
                    <Chip key={i}>{`${i + 1}번 · ${presetName(id)}`}</Chip>
                  ))}
                </div>
                <p className="field-hint" style={{ margin: '4px 0 0' }}>
                  멤버 {party.presetIds.filter(Boolean).length}명 · 수정 {new Date(party.updatedAt).toLocaleDateString('ko-KR')}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
