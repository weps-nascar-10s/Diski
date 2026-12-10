import React, { useEffect, useState } from 'react';
import { Button, Card, Chip } from '../components/ui';
import { getNanokaVersion } from '../lib/nanoka';

type IndexMap = Record<string, any>;

interface NanokaData {
  version: string;
  character: IndexMap | null;
  weapon: IndexMap | null;
  equipment: IndexMap | null;
  bangboo: IndexMap | null;
  item: IndexMap | null;
  hollow: { tpp: IndexMap; card: IndexMap; gg: IndexMap; resonium: IndexMap } | null;
  achievement: any | null;
}

const ROOT_ENTITIES: { key: keyof NanokaData; path: string }[] = [
  { key: 'character', path: 'character.json' },
  { key: 'weapon', path: 'weapon.json' },
  { key: 'equipment', path: 'equipment.json' },
  { key: 'bangboo', path: 'bangboo.json' },
];

const ELEMENT_MAP: Record<number, string> = {
  200: '물리', 201: '불', 202: '얼음', 203: '전기', 204: '바람', 205: '에테르', 300: '루멘',
};
const TYPE_MAP: Record<number, string> = {
  1: '공격', 2: '격파', 3: '이상', 4: '지원', 5: '방어', 6: '명파', 7: '단조',
};
const RANK_LABEL: Record<number, string> = {
  2: 'B', 3: 'A', 4: 'S', 5: 'SS',
};
const SUB_LABEL_KO: Record<string, string> = {
  ATK: '공격력',
  'CRIT Rate': '치명타 확률',
  'CRIT DMG': '치명타 피해',
  'Energy Regen': '에너지 자동 회복',
  HP: 'HP',
  Impact: '충격력',
  DEF: '방어력',
  'Anomaly Proficiency': '이상 마스터리',
  'PEN Ratio': '관통률',
  'Anomaly Mastery': '이상 장악력',
  '없음': '없음',
};

function countBy<T>(items: T[], keyFn: (item: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of items) {
    const k = keyFn(item);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

function BarChart({ data, title }: { data: Record<string, number>; title: string }) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...entries.map(([, v]) => v));
  return (
    <Card title={title}>
      <div className="stack">
        {entries.map(([k, v]) => (
          <div key={k} className="row-between" style={{ alignItems: 'center' }}>
            <span style={{ minWidth: 90 }}>{k}</span>
            <div style={{ flex: 1, margin: '0 10px', height: 14, background: 'rgba(255,255,255,0.08)', borderRadius: 7, overflow: 'hidden' }}>
              <div style={{ width: `${(v / max) * 100}%`, height: '100%', background: 'var(--accent, #6cf)' }} />
            </div>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function InfoAnalysisScreen() {
  const [versions, setVersions] = useState<string[]>([]);
  const [version, setVersion] = useState<string>('');
  const [data, setData] = useState<NanokaData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<string>('overview');

  useEffect(() => {
    getNanokaVersion().then((v) => {
      setVersion(v);
    }).catch((e) => setError(String(e)));
    fetch('https://static.nanoka.cc/manifest.json')
      .then((r) => r.json())
      .then((m) => {
        const avail = m?.zzz?.available ?? [];
        setVersions(avail);
        if (!version) setVersion(m?.zzz?.live ?? m?.zzz?.latest);
      })
      .catch(() => {});
  }, []);

  const loadAll = async (v: string) => {
    setLoading(true);
    setError(null);
    try {
      const result: any = { version: v };
      await Promise.all(
        ROOT_ENTITIES.map(async ({ key, path }) => {
          const res = await fetch(`https://static.nanoka.cc/zzz/${v}/${path}`);
          if (!res.ok) throw new Error(`${key} ${res.status}`);
          result[key] = await res.json();
        }),
      );
      // item (locale)
      const itemRes = await fetch(`https://static.nanoka.cc/zzz/${v}/ko/item.json`);
      result.item = itemRes.ok ? await itemRes.json() : null;
      result.hollow = null;
      result.achievement = null;
      setData(result as NanokaData);
    } catch (e: any) {
      setError(String(e?.message ?? e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (version) loadAll(version);
  }, [version]);

  const views = [
    { id: 'overview', label: '개요' },
    { id: 'characters', label: '에이전트' },
    { id: 'weapons', label: 'W-엔진' },
    { id: 'equipment', label: '디스크 세트' },
    { id: 'bangboo', label: '방부' },
    { id: 'items', label: '아이템' },
  ];

  const charEntries = data?.character ? Object.entries(data.character) : [];
  const charByElement = countBy(charEntries, ([, e]) => ELEMENT_MAP[(e as any)?.element] ?? `원소${(e as any)?.element}`);
  const charByType = countBy(charEntries, ([, e]) => TYPE_MAP[(e as any)?.type] ?? `타입${(e as any)?.type}`);
  const charByRank = countBy(charEntries, ([, e]) => RANK_LABEL[(e as any)?.rank] ?? `랭크${(e as any)?.rank}`);

  const weaponEntries = data?.weapon ? Object.entries(data.weapon) : [];
  const weaponBySub = countBy(weaponEntries, ([, e]) => SUB_LABEL_KO[(e as any)?.sub] ?? (e as any)?.sub ?? '없음');
  const weaponByRank = countBy(weaponEntries, ([, e]) => RANK_LABEL[(e as any)?.rank] ?? `랭크${(e as any)?.rank}`);

  const itemEntries = data?.item
    ? Object.entries(data.item).filter(([, e]) => {
        const name = String((e as any)?.name ?? '');
        return name.length > 0 && !name.includes('_');
      })
    : [];
  const itemByRank = countBy(itemEntries, ([, e]) => `랭크 ${(e as any)?.rank ?? '?'}`);

  return (
    <div className="stack">
      <Card className="card-emphasis" title="정보 분석 · 데이터 목록" subtitle="에이전트·W-엔진·디스크 세트·방부·아이템만 봅니다. 강습전·시유·시뮬레이션·몬스터는 이 화면에서 뺐습니다.">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div>
            <strong>버전:</strong>{' '}
            <select className="select" value={version} onChange={(e) => setVersion(e.target.value)} aria-label="Nanoka 버전">
              {(versions.length ? versions : [version]).map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
          </div>
          <Button size="sm" variant="ghost" onClick={() => version && loadAll(version)} disabled={loading}>
            {loading ? '불러오는 중...' : '새로고침'}
          </Button>
        </div>
        {error && <p className="small" style={{ color: 'var(--danger, #f66)' }}>오류: {error}</p>}
        {data && (
          <div className="row-between" style={{ flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            {[
              ['에이전트', charEntries.length],
              ['W-엔진', weaponEntries.length],
              ['디스크 세트', data.equipment ? Object.keys(data.equipment).length : 0],
              ['방부', data.bangboo ? Object.keys(data.bangboo).length : 0],
              ['아이템', itemEntries.length],
            ].map(([label, count]) => (
              <Chip key={String(label)} tone="est">{label} {count}</Chip>
            ))}
          </div>
        )}
      </Card>

      <div className="btn-row" style={{ flexWrap: 'wrap' }}>
        {views.map((v) => (
          <Button key={v.id} size="sm" variant={view === v.id ? 'primary' : 'ghost'} onClick={() => setView(v.id)}>
            {v.label}
          </Button>
        ))}
      </div>

      {loading && <Card title="불러오는 중">Nanoka 데이터를 가져오는 중입니다...</Card>}

      {!loading && data && view === 'overview' && (
        <div className="stack">
          <BarChart data={charByElement} title="에이전트 원소 분포" />
          <BarChart data={charByType} title="에이전트 전문 분포" />
          <BarChart data={charByRank} title="에이전트 랭크 분포" />
          <BarChart data={weaponBySub} title="W-엔진 보조 능력치 분포" />
          <BarChart data={weaponByRank} title="W-엔진 랭크 분포" />
        </div>
      )}

      {!loading && data && view === 'characters' && (
        <Card title={`에이전트 목록 (${charEntries.length})`}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>ID</th>
                  <th style={{ textAlign: 'left' }}>코드</th>
                  <th>랭크</th>
                  <th>전문</th>
                  <th>원소</th>
                  <th>진영</th>
                </tr>
              </thead>
              <tbody>
                {charEntries.map(([id, e]) => (
                  <tr key={id}>
                    <td>{id}</td>
                    <td>{(e as any)?.code ?? (e as any)?.en ?? ''}</td>
                    <td style={{ textAlign: 'center' }}>{RANK_LABEL[(e as any)?.rank] ?? (e as any)?.rank}</td>
                    <td style={{ textAlign: 'center' }}>{TYPE_MAP[(e as any)?.type] ?? (e as any)?.type}</td>
                    <td style={{ textAlign: 'center' }}>{ELEMENT_MAP[(e as any)?.element] ?? (e as any)?.element}</td>
                    <td style={{ textAlign: 'center' }}>{(e as any)?.camp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {!loading && data && view === 'weapons' && (
        <Card title={`W-엔진 목록 (${weaponEntries.length})`}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>ID</th>
                  <th style={{ textAlign: 'left' }}>이름</th>
                  <th>랭크</th>
                  <th>타입</th>
                  <th>보조</th>
                </tr>
              </thead>
              <tbody>
                {weaponEntries.map(([id, e]) => (
                  <tr key={id}>
                    <td>{id}</td>
                    <td>{(e as any)?.ko ?? (e as any)?.en ?? id}</td>
                    <td style={{ textAlign: 'center' }}>{RANK_LABEL[(e as any)?.rank] ?? (e as any)?.rank}</td>
                    <td style={{ textAlign: 'center' }}>{(e as any)?.type}</td>
                    <td style={{ textAlign: 'center' }}>{SUB_LABEL_KO[(e as any)?.sub] ?? (e as any)?.sub}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {!loading && data && view === 'equipment' && (
        <Card title={`디스크 세트 목록 (${data.equipment ? Object.keys(data.equipment).length : 0})`}>
          <div className="stack">
            {data.equipment && Object.entries(data.equipment).map(([id, e]) => (
              <div key={id} className="damage-line">
                <span>{id}</span>
                <strong>{(e as any)?.ko?.name ?? (e as any)?.en?.name ?? id}</strong>
                <small>{(e as any)?.ko?.desc2 ?? ''}</small>
              </div>
            ))}
          </div>
        </Card>
      )}

      {!loading && data && view === 'bangboo' && (
        <Card title={`방부 목록 (${data.bangboo ? Object.keys(data.bangboo).length : 0})`}>
          <div className="stack">
            {data.bangboo && Object.entries(data.bangboo).map(([id, e]) => (
              <div key={id} className="damage-line">
                <span>{id}</span>
                <strong>{(e as any)?.ko ?? (e as any)?.en ?? id}</strong>
                <small>{RANK_LABEL[(e as any)?.rank] ?? `랭크 ${(e as any)?.rank}`}</small>
              </div>
            ))}
          </div>
        </Card>
      )}

      {!loading && data && view === 'items' && (
        <div className="stack">
          <BarChart data={itemByRank} title="아이템 랭크 분포" />
          <Card title={`아이템 목록 (${itemEntries.length})`}>
            <div style={{ overflowX: 'auto', maxHeight: 420, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left' }}>이름</th>
                    <th>랭크</th>
                  </tr>
                </thead>
                <tbody>
                  {itemEntries.slice(0, 300).map(([id, e]) => (
                    <tr key={id}>
                      <td>{(e as any)?.name}</td>
                      <td style={{ textAlign: 'center' }}>{(e as any)?.rank}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="small muted">이름이 있는 아이템만 표시합니다. 처음 300개만 표시합니다.</p>
          </Card>
        </div>
      )}


    </div>
  );
}
