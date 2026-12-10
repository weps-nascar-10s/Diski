import React, { useMemo, useState } from 'react';
import { Button, Card, Chip, Field, IssueList } from '../components/ui';
import DiskOcrDialog from '../components/DiskOcrDialog';
import { DISC_SET_EFFECTS } from '../lib/data/discSetEffects';
import { mainStatLabel, substatLabel } from '../lib/defs';
import { computeHits, validateDisk } from '../lib/hits';
import { normalizeDisk } from '../lib/build';
import { getDiscSetImage } from '../lib/images';
import { newId, type Account } from '../lib/account';
import type { DiskState } from '../lib/types';

const NUM = (v: number) => (Number.isFinite(v) ? v : 0).toLocaleString('ko-KR');

export default function MyDisksTab({
  account,
  onChange,
}: {
  account: Account;
  onChange: (patch: Partial<Account>) => void;
}) {
  const [ocrOpen, setOcrOpen] = useState(false);
  const [slot, setSlot] = useState(4);
  const [slotFilter, setSlotFilter] = useState('전체');
  const [setFilter, setSetFilter] = useState('전체');
  const [query, setQuery] = useState('');

  const disks = useMemo(
    () => [...account.myDisks].sort((a, b) => b.createdAt - a.createdAt),
    [account.myDisks],
  );

  const setOptions = useMemo(() => {
    const names = new Set<string>();
    for (const disk of account.myDisks) {
      const effect = DISC_SET_EFFECTS.find((s) => s.id === disk.setId);
      if (effect) names.add(effect.name);
    }
    return Array.from(names);
  }, [account.myDisks]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return disks.filter((disk) => {
      if (slotFilter !== '전체' && String(disk.slot) !== slotFilter) return false;
      const effect = DISC_SET_EFFECTS.find((s) => s.id === disk.setId);
      if (setFilter !== '전체' && effect?.name !== setFilter) return false;
      if (!q) return true;
      const text = [disk.name ?? '', effect?.name ?? '', mainStatLabel(disk.mainStat)].join(' ').toLowerCase();
      return text.includes(q);
    });
  }, [disks, slotFilter, setFilter, query]);

  const saveDisk = (disk: DiskState, extra: { name: string | null; values?: Record<string, number> }) => {
    onChange({
      myDisks: [
        ...account.myDisks,
        {
          id: newId('disk'),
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
        },
      ],
    });
  };

  const applyToPreset = (disk: DiskState) => {
    onChange({
      draft: {
        ...account.draft,
        disks: [1, 2, 3, 4, 5, 6].map((n) =>
          n === disk.slot
            ? { ...disk, level: 15 }
            : normalizeDisk(account.draft.disks?.[n - 1], n),
        ),
      },
    });
  };

  return (
    <div className="stack">
      <Card
        title="마이 디스크"
        subtitle="카메라나 화면 공유로 읽은 디스크를 모아 둡니다."
        right={
          <div className="row">
            <select className="select" style={{ width: 120 }} value={slot} onChange={(e) => setSlot(Number(e.target.value))} aria-label="읽을 디스크 번호">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n}번
                </option>
              ))}
            </select>
            <Button size="sm" variant="primary" onClick={() => setOcrOpen(true)}>
              카메라로 읽기
            </Button>
          </div>
        }
      >
        <div className="stack">
          <p className="field-hint" style={{ margin: 0 }}>
            읽은 디스크는 이름·주옵션·부옵션·강화 횟수와 함께 저장됩니다. 저장한 디스크는 프리셋의 같은 번호
            칸에 바로 넣을 수 있고, 계산기의 '디스크 비교'에서 B 디스크로도 고를 수 있습니다.
          </p>

          {account.myDisks.length > 0 ? (
            <div className="grid grid-2">
              <Field label="디스크 번호">
                <select
                  className="select"
                  value={slotFilter}
                  onChange={(e) => setSlotFilter(e.target.value)}
                  aria-label="디스크 번호 필터"
                >
                  <option value="전체">전체</option>
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={String(n)}>
                      {n}번
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="세트">
                <select
                  className="select"
                  value={setFilter}
                  onChange={(e) => setSetFilter(e.target.value)}
                  aria-label="디스크 세트 필터"
                >
                  <option value="전체">전체</option>
                  {setOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="찾기">
                <input
                  className="input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="이름·주옵션으로 찾기"
                  aria-label="마이 디스크 검색"
                />
              </Field>
            </div>
          ) : null}

          {disks.length === 0 ? (
            <p className="field-hint">아직 담은 디스크가 없습니다. 카메라로 읽기를 누르세요.</p>
          ) : filtered.length === 0 ? (
            <p className="field-hint">조건에 맞는 디스크가 없습니다. 필터를 바꾸세요.</p>
          ) : (
            <div className="stack">
              {filtered.map((disk) => {
                const setEffect = DISC_SET_EFFECTS.find((s) => s.id === disk.setId);
                const setImage = setEffect ? getDiscSetImage(setEffect.name) : undefined;
                const hit = computeHits(disk.substats, account.valid);
                return (
                  <div className="list-item" key={disk.id}>
                    <div className="row" style={{ width: '100%', alignItems: 'flex-start' }}>
                      <div className="pick-thumb small-thumb">
                        {setImage ? <img src={setImage} alt="" /> : <span>?</span>}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="row-between">
                          <b>{disk.name ?? setEffect?.name ?? `${disk.slot}번 디스크`}</b>
                          <div className="row">
                            <Chip>{disk.slot}번</Chip>
                            <Chip tone="ok">명중 {hit.hits}</Chip>
                          </div>
                        </div>
                        <div className="small muted" style={{ marginTop: 4 }}>
                          주옵션 {mainStatLabel(disk.mainStat)} · +15
                        </div>
                        <div className="small" style={{ marginTop: 4 }}>
                          {disk.substats.length === 0
                            ? '부옵션 없음'
                            : disk.substats
                                .map((s) => `${substatLabel(s.id)} ${s.rolls}회${disk.values?.[s.id] != null ? ` (${NUM(disk.values[s.id] ?? 0)})` : ''}`)
                                .join(' · ')}
                        </div>
                        <IssueList issues={validateDisk(normalizeDisk({ ...disk, level: 15 }, disk.slot))} />
                      </div>
                      <div className="stack" style={{ gap: 4 }}>
                        <Button size="sm" variant="good" onClick={() => applyToPreset(normalizeDisk(disk, disk.slot))}>
                          프리셋에 넣기
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onChange({ myDisks: account.myDisks.filter((d) => d.id !== disk.id) })}
                        >
                          삭제
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Card>

      <Card title="저장 방식" subtitle="읽은 값은 이 기기에 저장됩니다.">
        <Field label="저장 위치" hint="브라우저 저장소를 씁니다. 사이트 데이터를 지우면 함께 지워집니다.">
          <div className="readonly-value">이 기기 · 전체 {disks.length}개 · 보이는 {filtered.length}개</div>
        </Field>
      </Card>

      <DiskOcrDialog
        open={ocrOpen}
        slot={slot}
        onClose={() => setOcrOpen(false)}
        onApply={() => undefined}
        onSaveMyDisk={(disk, extra) => saveDisk(disk, { name: extra.name, values: extra.values as Record<string, number> | undefined })}
      />
    </div>
  );
}
