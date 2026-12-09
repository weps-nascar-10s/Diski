import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Chip, Field } from '../components/ui';
import { getNanokaVersion } from '../lib/nanoka';

type IndexMap = Record<string, any>;

interface NanokaData {
  version: string;
  character: IndexMap | null;
  weapon: IndexMap | null;
  equipment: IndexMap | null;
  bangboo: IndexMap | null;
  monster: IndexMap | null;
  boss: IndexMap | null;
  shiyu: IndexMap | null;
  simul: IndexMap | null;
  item: IndexMap | null;
  hollow: { tpp: IndexMap; card: IndexMap; gg: IndexMap; resonium: IndexMap } | null;
  achievement: any | null;
}

const ROOT_ENTITIES: { key: keyof NanokaData; path: string }[] = [
  { key: 'character', path: 'character.json' },
  { key: 'weapon', path: 'weapon.json' },
  { key: 'equipment', path: 'equipment.json' },
  { key: 'bangboo', path: 'bangboo.json' },
  { key: 'monster', path: 'monster.json' },
  { key: 'boss', path: 'boss.json' },
  { key: 'shiyu', path: 'shiyu.json' },
  { key: 'simul', path: 'simul.json' },
];

const ELEMENT_MAP: Record<number, string> = {
  200: '물리', 201: '화', 202: '빙', 203: '전기', 204: '바람', 205: '에테르',
};
const TYPE_MAP: Record<number, string> = {
  1: '공격', 2: '스턴', 3: '이상', 4: '지원', 5: '방어',
};
const RANK_LABEL: Record<number, string> = {
  2: 'B', 3: 'A', 4: 'S', 5: 'SS',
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

function bossStageHp(detail: any): { stage: string; hp: number; rank: string }[] {
  const out: { stage: string; hp: number; rank: string }[] = [];
  const modes = detail?.modes ?? [];
  for (const m of modes) {
    const zones = m?.zone ?? {};
    for (const [zid, z] of Object.entries(zones)) {
      const rooms = (z as any)?.layer_room ?? {};
      for (const [rid, room] of Object.entries(rooms)) {
        const ml = (room as any)?.monster_list ?? {};
        for (const [vid, mon] of Object.entries(ml)) {
          const hp = (mon as any)?.stats?.hp;
          if (typeof hp === 'number') {
            out.push({
              stage: `${(z as any)?.name ?? zid} · ${(mon as any)?.name ?? vid}`,
              hp,
              rank: `S ${(z as any)?.s_rank_goal ?? ''} / A ${(z as any)?.a_rank_goal ?? ''}`,
            });
          }
        }
      }
    }
  }
  return out;
}

function maxBossHp(detail: any): number {
  const stages = bossStageHp(detail);
  return stages.reduce((m, s) => Math.max(m, s.hp), 0);
}

export default function InfoAnalysisScreen() {
  const [versions, setVersions] = useState<string[]>([]);
  const [version, setVersion] = useState<string>('');
  const [data, setData] = useState<NanokaData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<string>('overview');
  const [bossDetails, setBossDetails] = useState<Record<string, any>>({});
  const [selectedBoss, setSelectedBoss] = useState<string | null>(null);
  const [bossLoading, setBossLoading] = useState(false);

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
      // hollow
      const [tpp, card, gg, reso] = await Promise.all([
        fetch(`https://static.nanoka.cc/zzz/${v}/ko/hollow/tpp.json`),
        fetch(`https://static.nanoka.cc/zzz/${v}/ko/hollow/card.json`),
        fetch(`https://static.nanoka.cc/zzz/${v}/ko/hollow/gg.json`),
        fetch(`https://static.nanoka.cc/zzz/${v}/ko/hollow/resonium.json`),
      ]);
      result.hollow = {
        tpp: tpp.ok ? await tpp.json() : {},
        card: card.ok ? await card.json() : {},
        gg: gg.ok ? await gg.json() : {},
        resonium: reso.ok ? await reso.json() : {},
      };
      // achievement
      const achRes = await fetch(`https://static.nanoka.cc/zzz/${v}/ko/achievement/achievement.json`);
      result.achievement = achRes.ok ? await achRes.json() : null;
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

  // background fetch boss details for HP chart
  useEffect(() => {
    if (!data?.boss) return;
    const ids = Object.keys(data.boss);
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        ids.map(async (id) => {
          try {
            const res = await fetch(`https://static.nanoka.cc/zzz/${version}/ko/boss/${id}.json`);
            if (!res.ok) return [id, null] as const;
            return [id, await res.json()] as const;
          } catch {
            return [id, null] as const;
          }
        }),
      );
      if (cancelled) return;
      setBossDetails((prev) => {
        const next = { ...prev };
        for (const [id, d] of entries) if (d) next[id] = d;
        return next;
      });
    })();
    return () => { cancelled = true; };
  }, [data?.boss, version]);

  const loadBossDetail = async (id: string) => {
    setSelectedBoss(id);
    if (bossDetails[id]) return;
    setBossLoading(true);
    try {
      const res = await fetch(`https://static.nanoka.cc/zzz/${version}/ko/boss/${id}.json`);
      if (res.ok) {
        const d = await res.json();
        setBossDetails((prev) => ({ ...prev, [id]: d }));
      }
    } catch {}
    setBossLoading(false);
  };

  const views = [
    { id: 'overview', label: '개요' },
    { id: 'characters', label: '에이전트' },
    { id: 'weapons', label: 'W-엔진' },
    { id: 'equipment', label: '디스크 세트' },
    { id: 'bangboo', label: '방부' },
    { id: 'monsters', label: '몬스터' },
    { id: 'assault', label: '강습전 분석' },
    { id: 'shiyu', label: '시유 디펜스' },
    { id: 'simul', label: '시뮬레이션' },
    { id: 'items', label: '아이템' },
    { id: 'hollow', label: '할로우 제로' },
    { id: 'achievements', label: '업적' },
  ];

  const charEntries = data?.character ? Object.entries(data.character) : [];
  const charByElement = countBy(charEntries, ([, e]) => ELEMENT_MAP[(e as any)?.element] ?? `원소${(e as any)?.element}`);
  const charByType = countBy(charEntries, ([, e]) => TYPE_MAP[(e as any)?.type] ?? `타입${(e as any)?.type}`);
  const charByRank = countBy(charEntries, ([, e]) => RANK_LABEL[(e as any)?.rank] ?? `랭크${(e as any)?.rank}`);

  const weaponEntries = data?.weapon ? Object.entries(data.weapon) : [];
  const weaponBySub = countBy(weaponEntries, ([, e]) => (e as any)?.sub ?? '없음');
  const weaponByRank = countBy(weaponEntries, ([, e]) => RANK_LABEL[(e as any)?.rank] ?? `랭크${(e as any)?.rank}`);

  const monsterEntries = data?.monster ? Object.entries(data.monster) : [];
  const monsterByRarity = countBy(monsterEntries, ([, e]) => `레어도 ${(e as any)?.rarity ?? '?'}`);
  const monsterByGroup = countBy(monsterEntries, ([, e]) => `그룹 ${(e as any)?.group ?? '?'}`);

  const itemEntries = data?.item ? Object.entries(data.item) : [];
  const itemByClass = countBy(itemEntries, ([, e]) => `클래스 ${(e as any)?.class ?? '?'}`);
  const itemByRank = countBy(itemEntries, ([, e]) => `랭크 ${(e as any)?.rank ?? '?'}`);

  const bossEntries = data?.boss ? Object.entries(data.boss) : [];
  const sortedBosses = [...bossEntries].sort((a, b) => {
    const ta = (a[1] as any)?.live_begin ?? (a[1] as any)?.begin ?? '';
    const tb = (b[1] as any)?.live_begin ?? (b[1] as any)?.begin ?? '';
    return String(ta).localeCompare(String(tb));
  });

  const bossHpChart: Record<string, number> = {};
  for (const [id, d] of Object.entries(bossDetails)) {
    const hp = maxBossHp(d);
    if (hp > 0) {
      const begin = (data?.boss?.[id] as any)?.live_begin ?? id;
      bossHpChart[`${id} (${String(begin).slice(0, 10)})`] = hp;
    }
  }

  const nf = (n: number) => Number.isFinite(n) ? n.toLocaleString('ko-KR') : '—';

  return (
    <div className="stack">
      <Card title="정보 분석 (Nanoka 데이터)" subtitle="zzz.nanoka.cc 정적 데이터를 가져와 분석합니다.">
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
              ['몬스터', monsterEntries.length],
              ['강습 시즌', bossEntries.length],
              ['시유 노드', data.shiyu ? Object.keys(data.shiyu).length : 0],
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
                    <td style={{ textAlign: 'center' }}>{(e as any)?.sub}</td>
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
                <small>랭크 {(e as any)?.rank}</small>
              </div>
            ))}
          </div>
        </Card>
      )}

      {!loading && data && view === 'monsters' && (
        <div className="stack">
          <BarChart data={monsterByRarity} title="몬스터 레어도 분포" />
          <BarChart data={monsterByGroup} title="몬스터 그룹 분포" />
          <Card title={`몬스터 목록 (${monsterEntries.length})`}>
            <div style={{ overflowX: 'auto', maxHeight: 400, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left' }}>ID</th>
                    <th style={{ textAlign: 'left' }}>이름</th>
                    <th>레어도</th>
                    <th>그룹</th>
                  </tr>
                </thead>
                <tbody>
                  {monsterEntries.map(([id, e]) => (
                    <tr key={id}>
                      <td>{id}</td>
                      <td>{(e as any)?.en ?? id}</td>
                      <td style={{ textAlign: 'center' }}>{(e as any)?.rarity}</td>
                      <td style={{ textAlign: 'center' }}>{(e as any)?.group}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {!loading && data && view === 'assault' && (
        <div className="stack">
          <Card title="강습전 시즌 분석" subtitle={`총 ${bossEntries.length}개 시즌. 시즌별 보스 체력은 Nanoka 보스 상세에서 가져옵니다.`}>
            <BarChart data={bossHpChart} title="시즌별 최대 보스 체력" />
            <p className="small muted">보스 상세가 모두 불러와지면 그래프가 채워집니다 ({Object.keys(bossDetails).length}/{bossEntries.length}).</p>
          </Card>
          <Card title="시즌 목록">
            <div style={{ overflowX: 'auto', maxHeight: 320, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left' }}>ID</th>
                    <th>시작</th>
                    <th>종료</th>
                    <th>타입</th>
                    <th>상세</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedBosses.map(([id, e]) => (
                    <tr key={id}>
                      <td>{id}</td>
                      <td style={{ textAlign: 'center' }}>{String((e as any)?.live_begin ?? (e as any)?.begin ?? '').slice(0, 10)}</td>
                      <td style={{ textAlign: 'center' }}>{String((e as any)?.live_end ?? (e as any)?.end ?? '').slice(0, 10)}</td>
                      <td style={{ textAlign: 'center' }}>{(e as any)?.zone_type}</td>
                      <td style={{ textAlign: 'center' }}>
                        <Button size="sm" variant="ghost" onClick={() => loadBossDetail(id)}>보기</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          {selectedBoss && (
            <Card title={`시즌 ${selectedBoss} 상세`} subtitle={bossLoading ? '불러오는 중...' : ''}>
              {bossDetails[selectedBoss] ? (
                <div className="stack">
                  {bossStageHp(bossDetails[selectedBoss]).map((s, i) => (
                    <div key={i} className="damage-line">
                      <span>{s.stage}</span>
                      <strong>HP {nf(s.hp)}</strong>
                      <small>{s.rank}</small>
                    </div>
                  ))}
                  {(bossDetails[selectedBoss]?.boss_adjust) && (
                    <details>
                      <summary>보스 조정 계수 (boss_adjust)</summary>
                      <pre style={{ fontSize: 11, maxHeight: 200, overflow: 'auto' }}>
                        {JSON.stringify(bossDetails[selectedBoss].boss_adjust, null, 2)}
                      </pre>
                    </details>
                  )}
                </div>
              ) : (
                <p className="small muted">상세 데이터가 없습니다.</p>
              )}
            </Card>
          )}
        </div>
      )}

      {!loading && data && view === 'shiyu' && (
        <div className="stack">
          <Card title={`시유 디펜스 노드 (${data.shiyu ? Object.keys(data.shiyu).length : 0})`}>
            <div style={{ overflowX: 'auto', maxHeight: 400, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left' }}>ID</th>
                    <th>타입(sort)</th>
                    <th>시작</th>
                    <th>종료</th>
                    <th>이름</th>
                  </tr>
                </thead>
                <tbody>
                  {data.shiyu && Object.entries(data.shiyu).map(([id, e]) => (
                    <tr key={id}>
                      <td>{id}</td>
                      <td style={{ textAlign: 'center' }}>{(e as any)?.sort}</td>
                      <td style={{ textAlign: 'center' }}>{String((e as any)?.live_begin ?? (e as any)?.begin ?? '').slice(0, 10)}</td>
                      <td style={{ textAlign: 'center' }}>{String((e as any)?.live_end ?? (e as any)?.end ?? '').slice(0, 10)}</td>
                      <td>{(e as any)?.ko ?? (e as any)?.en ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {!loading && data && view === 'simul' && (
        <Card title="시뮬레이션 (Combat Review)">
          <div className="stack">
            {data.simul && Object.entries(data.simul).map(([id, e]) => (
              <div key={id} className="damage-line">
                <span>ID {id}</span>
                <strong>종료 {(e as any)?.end ?? ''}</strong>
              </div>
            ))}
          </div>
        </Card>
      )}

      {!loading && data && view === 'items' && (
        <div className="stack">
          <BarChart data={itemByClass} title="아이템 클래스 분포" />
          <BarChart data={itemByRank} title="아이템 랭크 분포" />
          <Card title={`아이템 목록 (일부, ${itemEntries.length})`}>
            <div style={{ overflowX: 'auto', maxHeight: 320, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left' }}>ID</th>
                    <th style={{ textAlign: 'left' }}>이름</th>
                    <th>랭크</th>
                    <th>클래스</th>
                  </tr>
                </thead>
                <tbody>
                  {itemEntries.slice(0, 200).map(([id, e]) => (
                    <tr key={id}>
                      <td>{id}</td>
                      <td>{(e as any)?.name ?? id}</td>
                      <td style={{ textAlign: 'center' }}>{(e as any)?.rank}</td>
                      <td style={{ textAlign: 'center' }}>{(e as any)?.class}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="small muted">처음 200개만 표시합니다.</p>
          </Card>
        </div>
      )}

      {!loading && data && view === 'hollow' && (
        <div className="stack">
          <Card title="할로우 제로 데이터">
            <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <Chip tone="est">TPP {Object.keys(data.hollow?.tpp ?? {}).length}</Chip>
              <Chip tone="est">카드 {Object.keys(data.hollow?.card ?? {}).length}</Chip>
              <Chip tone="est">GG {Object.keys(data.hollow?.gg ?? {}).length}</Chip>
              <Chip tone="est">레조니움 {Object.keys(data.hollow?.resonium ?? {}).length}</Chip>
            </div>
          </Card>
        </div>
      )}

      {!loading && data && view === 'achievements' && (
        <Card title="업적 카테고리">
          <div className="stack">
            {data.achievement?.category && Object.entries(data.achievement.category).map(([id, c]: any) => (
              <div key={id} className="damage-line">
                <span>{id}</span>
                <strong>{c?.name}</strong>
                <small>그룹 {Object.keys(c?.group ?? {}).length}개</small>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
