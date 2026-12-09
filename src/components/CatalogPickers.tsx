import React, { useEffect, useMemo, useState } from 'react';
import { Button, Chip, Field, Modal } from './ui';
import { fetchEngineIndex, fetchEngineBaseStats, type NanokaEngineBase } from '../lib/nanoka';
import {
  CATALOG_NOTE,
  CHARACTER_ELEMENTS,
  CHARACTER_FACTIONS,
  CHARACTER_ROLES,
  filterCharacters,
  filterSets,
  type CharacterCatalogEntry,
  type SetCatalogEntry,
} from '../lib/catalog';

function CatalogBanner() {
  return (
    <div className="hint-box" style={{ margin: 0 }}>
      {CATALOG_NOTE}
    </div>
  );
}

export function CharacterCatalogPicker({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (entry: CharacterCatalogEntry) => void | Promise<void>;
}) {
  const [query, setQuery] = useState('');
  const [element, setElement] = useState('전체');
  const [role, setRole] = useState('전체');
  const [faction, setFaction] = useState('전체');

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setElement('전체');
    setRole('전체');
    setFaction('전체');
  }, [open]);

  const list = useMemo(() => filterCharacters({ query, element, role, faction }), [query, element, role, faction]);

  return (
    <Modal
      open={open}
      title="캐릭터 목록에서 선택"
      onClose={onClose}
      wide
      footer={
        <Button variant="ghost" onClick={onClose}>
          닫기
        </Button>
      }
    >
      <div className="stack">
        <CatalogBanner />
        <Field label="검색" hint="이름·영문 별칭으로 찾을 수 있습니다.">
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="예: 미야비, Miyabi"
            aria-label="캐릭터 목록 검색"
            autoFocus
          />
        </Field>

        <div className="chip-row" aria-label="속성 필터">
          {['전체', ...CHARACTER_ELEMENTS].map((v) => (
            <Chip key={v} active={element === v} onClick={() => setElement(v)}>
              {v}
            </Chip>
          ))}
        </div>

        <div className="grid grid-2">
          <Field label="특기">
            <select className="select" value={role} onChange={(e) => setRole(e.target.value)} aria-label="캐릭터 특기 필터">
              <option value="전체">전체</option>
              {CHARACTER_ROLES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="진영">
            <select className="select" value={faction} onChange={(e) => setFaction(e.target.value)} aria-label="캐릭터 진영 필터">
              <option value="전체">전체</option>
              {CHARACTER_FACTIONS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="row-between">
          <span className="small muted">검색 결과 {list.length}명</span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setQuery('');
              setElement('전체');
              setRole('전체');
              setFaction('전체');
            }}
          >
            필터 초기화
          </Button>
        </div>

        {list.length === 0 ? (
          <p className="field-hint">조건에 맞는 캐릭터가 없습니다. 검색어를 줄이거나 목록 밖 이름을 직접 입력하세요.</p>
        ) : (
          <div className="grid grid-2">
            {list.map((c) => (
              <button
                key={c.id}
                type="button"
                className="list-item"
                style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }}
                onClick={() => {
                  onPick(c);
                  onClose();
                }}
              >
                <div className="row-between">
                  <strong>{c.name}</strong>
                  <span className="chip tiny">{c.role}</span>
                </div>
                <div className="chip-row" style={{ marginTop: 6 }}>
                  <span className="chip">{c.element}</span>
                  <span className="chip">{c.faction}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

export function SetCatalogPicker({
  open,
  onClose,
  onPick,
  existingNames = [],
}: {
  open: boolean;
  onClose: () => void;
  onPick: (entry: SetCatalogEntry) => void;
  existingNames?: string[];
}) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('전체');
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setTag('전체');
  }, [open]);
  const list = useMemo(() => filterSets({ query, tag }), [query, tag]);
  const existing = useMemo(() => new Set(existingNames.map((n) => n.trim().toLowerCase())), [existingNames]);

  return (
    <Modal
      open={open}
      title="디스크 세트 목록에서 선택"
      onClose={onClose}
      wide
      footer={
        <Button variant="ghost" onClick={onClose}>
          닫기
        </Button>
      }
    >
      <div className="stack">
        <CatalogBanner />
        <Field label="검색" hint="이름·영문 별칭으로 찾을 수 있습니다.">
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="예: 딱따구리, Woodpecker"
            aria-label="세트 목록 검색"
            autoFocus
          />
        </Field>

        <div className="chip-row" aria-label="세트 태그 필터">
          {['전체', '공격', '치명', '이상', '생존', '관통', '에너지', '기타'].map((v) => (
            <Chip key={v} active={tag === v} onClick={() => setTag(v)}>
              {v}
            </Chip>
          ))}
        </div>

        <div className="row-between">
          <span className="small muted">검색 결과 {list.length}종</span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setQuery('');
              setTag('전체');
            }}
          >
            필터 초기화
          </Button>
        </div>

        {list.length === 0 ? (
          <p className="field-hint">조건에 맞는 세트가 없습니다. 검색어를 줄이거나 세트 이름을 직접 입력하세요.</p>
        ) : (
          <div className="grid grid-2">
            {list.map((s) => (
              <button
                key={s.id}
                type="button"
                className="list-item"
                style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }}
                onClick={() => {
                  onPick(s);
                  onClose();
                }}
              >
                <div className="row-between">
                  <strong>{s.name}</strong>
                  {existing.has(s.name.toLowerCase()) ? <span className="chip chip-ok tiny">등록됨</span> : null}
                </div>
                <div className="chip-row" style={{ marginTop: 6 }}>
                  {s.tags.map((t) => (
                    <span className="chip" key={t}>
                      {t}
                    </span>
                  ))}
                  <span className="chip chip-est tiny">태그 추정</span>
                </div>
              </button>
            ))}
          </div>
        )}

        <p className="field-hint" style={{ margin: 0 }}>
          목록에 없는 세트도 직접 입력할 수 있습니다. 카탈로그에서 고른 세트는 내 세트 목록에 이름·태그만 등록되며,
          세트 효과 수치는 저장되지 않습니다.
        </p>
      </div>
    </Modal>
  );
}

export function EngineCatalogPicker({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (entry: { id: string; name: string }) => void | Promise<void>;
}) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<{ id: string; name: string; rank: number; sub: string }[]>([]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setError(null);
    setLoading(true);
    fetchEngineIndex()
      .then(({ index }) => {
        const list = Object.entries(index).map(([id, entry]) => ({
          id,
          name: (entry?.ko || entry?.en || id) as string,
          rank: Number(entry?.rank ?? 0),
          sub: String(entry?.sub ?? ''),
        }));
        setItems(list);
      })
      .catch((e) => setError(e instanceof Error ? e.message : '엔진 목록을 불러오지 못했습니다.'))
      .finally(() => setLoading(false));
  }, [open]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => (q ? item.name.toLowerCase().includes(q) || item.sub.toLowerCase().includes(q) : true));
  }, [items, query]);

  return (
    <Modal open={open} title="엔진 목록에서 선택" onClose={onClose} wide>
      <div className="stack">
        <Field label="검색" hint="엔진 이름 또는 보조 스탯으로 찾을 수 있습니다.">
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="예: 딥씨, CRIT Rate"
            aria-label="엔진 목록 검색"
            autoFocus
          />
        </Field>
        {loading && <p className="field-hint">엔진 목록을 불러오는 중입니다…</p>}
        {error && <p className="field-error">{error}</p>}
        {!loading && !error && (
          <div className="grid grid-2">
            {list.map((item) => (
              <button
                key={item.id}
                type="button"
                className="list-item"
                style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }}
                onClick={() => {
                  onPick({ id: item.id, name: item.name });
                  onClose();
                }}
              >
                <div className="row-between">
                  <strong>{item.name}</strong>
                  <span className="chip tiny">{item.rank === 4 ? 'S' : item.rank === 3 ? 'A' : 'B'}</span>
                </div>
                <div className="chip-row" style={{ marginTop: 6 }}>
                  <span className="chip">{item.sub}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
