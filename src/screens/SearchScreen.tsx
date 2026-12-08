import React, { useMemo, useState } from 'react';
import { Button, Card, Empty, Stat } from '../components/ui';
import { analyze } from '../lib/prob';
import { computeScore } from '../lib/score';
import { resolveTarget } from '../lib/hits';
import { fmt, fmtDateTime } from '../lib/format';
import { navigate } from '../lib/router';
import { useActivePreset, useActiveProfile, useStore } from '../store/store';

interface Item {
  key: string;
  kind: 'current' | 'record';
  name: string;
  presetName: string;
  slot: number;
  setName: string | null;
  hits: number;
  target: number;
  goal: boolean;
  score: number;
  grade: string;
  date: number | null;
  recordId?: string;
  hasSteps?: boolean;
}

export default function SearchScreen() {
  const { data } = useStore();
  const preset = useActivePreset();
  const profile = useActiveProfile();
  const [query, setQuery] = useState('');
  const [presetFilter, setPresetFilter] = useState('');
  const [slotFilter, setSlotFilter] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [minHits, setMinHits] = useState(0);
  const [minScore, setMinScore] = useState(0);
  const [goalOnly, setGoalOnly] = useState(false);
  const [includeCurrent, setIncludeCurrent] = useState(true);
  const [sort, setSort] = useState<'score' | 'hits' | 'recent'>('score');

  const currentItem = useMemo<Item | null>(() => {
    if (!preset) return null;
    const target = resolveTarget(preset, data.disk.slot);
    const analysis = analyze({ disk: data.disk, valid: preset.valid, target });
    const score = computeScore(data.disk, preset, profile, analysis);
    return {
      key: 'current',
      kind: 'current',
      name: '현재 입력 디스크',
      presetName: preset.name,
      slot: data.disk.slot,
      setName: data.sets.find((s) => s.id === data.disk.setId)?.name ?? null,
      hits: analysis.hits,
      target,
      goal: analysis.hits >= target,
      score: score.total,
      grade: score.grade,
      date: null,
    };
  }, [preset, profile, data.disk, data.sets]);

  const recordItems = useMemo<Item[]>(
    () =>
      data.records.map((r) => ({
        key: r.id,
        kind: 'record',
        name: r.name,
        presetName: r.presetName,
        slot: r.slot,
        setName: r.setName,
        hits: r.finalHits,
        target: r.target,
        goal: r.goalAchieved,
        score: r.finalScore,
        grade: r.grade,
        date: r.createdAt,
        recordId: r.id,
        hasSteps: r.steps.length > 0 || (r.history?.length ?? 0) > 0,
      })),
    [data.records],
  );

  const items = useMemo(() => {
    const all = [...(includeCurrent && currentItem ? [currentItem] : []), ...recordItems];
    const q = query.trim().toLowerCase();
    const filtered = all.filter((it) => {
      if (q && !`${it.name} ${it.presetName} ${it.setName ?? ''}`.toLowerCase().includes(q)) return false;
      if (presetFilter && it.presetName !== presetFilter) return false;
      if (slotFilter && it.slot !== Number(slotFilter)) return false;
      if (gradeFilter && it.grade !== gradeFilter) return false;
      if (it.hits < minHits) return false;
      if (it.score < minScore) return false;
      if (goalOnly && !it.goal) return false;
      return true;
    });
    if (sort === 'score') filtered.sort((a, b) => b.score - a.score);
    if (sort === 'hits') filtered.sort((a, b) => b.hits - a.hits);
    if (sort === 'recent') filtered.sort((a, b) => (b.date ?? Date.now()) - (a.date ?? Date.now()));
    return filtered;
  }, [includeCurrent, currentItem, recordItems, query, presetFilter, slotFilter, gradeFilter, minHits, minScore, goalOnly, sort]);

  const presetNames = Array.from(new Set(recordItems.map((r) => r.presetName)));
  const grades = Array.from(new Set(recordItems.map((r) => r.grade)));

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>목표별 디스크 검색</h1>
          <p>현재 입력 디스크와 저장 기록을 다중 조건으로 검색·정렬합니다.</p>
        </div>
      </div>

      <Card title="검색 조건">
        <div className="stack">
          <input
            className="input"
            value={query}
            placeholder="이름·프리셋·세트 검색"
            aria-label="디스크 검색"
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="grid grid-3">
            <label className="field">
              <span className="field-label">프리셋</span>
              <select className="select" value={presetFilter} onChange={(e) => setPresetFilter(e.target.value)}>
                <option value="">전체</option>
                {presetNames.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">슬롯</span>
              <select className="select" value={slotFilter} onChange={(e) => setSlotFilter(e.target.value)}>
                <option value="">전체</option>
                {[1, 2, 3, 4, 5, 6].map((s) => (
                  <option key={s} value={s}>
                    {s}번
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">등급</span>
              <select className="select" value={gradeFilter} onChange={(e) => setGradeFilter(e.target.value)}>
                <option value="">전체</option>
                {grades.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">최소 유효 명중</span>
              <input
                className="input"
                type="number"
                min={0}
                max={9}
                value={minHits}
                onChange={(e) => setMinHits(Math.max(0, Number(e.target.value) || 0))}
              />
            </label>
            <label className="field">
              <span className="field-label">최소 복합 점수</span>
              <input
                className="input"
                type="number"
                min={0}
                max={100}
                value={minScore}
                onChange={(e) => setMinScore(Math.max(0, Number(e.target.value) || 0))}
              />
            </label>
            <label className="field">
              <span className="field-label">정렬</span>
              <select className="select" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                <option value="score">점수 높은순</option>
                <option value="hits">명중 높은순</option>
                <option value="recent">최신순</option>
              </select>
            </label>
          </div>
          <div className="row">
            <label className="chip clickable">
              <input type="checkbox" checked={includeCurrent} onChange={(e) => setIncludeCurrent(e.target.checked)} /> 현재 입력 디스크 포함
            </label>
            <label className="chip clickable">
              <input type="checkbox" checked={goalOnly} onChange={(e) => setGoalOnly(e.target.checked)} /> 목표 달성만
            </label>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setQuery('');
                setPresetFilter('');
                setSlotFilter('');
                setGradeFilter('');
                setMinHits(0);
                setMinScore(0);
                setGoalOnly(false);
              }}
            >
              조건 초기화
            </Button>
          </div>
        </div>
      </Card>

      {items.length === 0 ? (
        <Card>
          <Empty
            title="조건에 맞는 디스크가 없습니다"
            desc={
              data.records.length === 0 && !currentItem
                ? '프리셋과 디스크를 먼저 입력하고, 시뮬레이션 기록을 저장하면 검색 대상이 생깁니다.'
                : '조건을 완화하거나 현재 입력 디스크 포함을 켜보세요.'
            }
            action={
              <>
                <Button onClick={() => navigate('calculator')}>계산기</Button>
                <Button onClick={() => navigate('records')}>기록 목록</Button>
              </>
            }
          />
        </Card>
      ) : (
        <Card title={`검색 결과 ${items.length}건`} subtitle="현재 디스크의 점수는 현재 활성 프리셋·프로필 기준입니다.">
          <div className="stack">
            {items.map((it) => (
              <div className="list-item" key={it.key}>
                <div className="row-between">
                  <div className="row">
                    <strong>{it.name}</strong>
                    {it.kind === 'current' && <span className="chip chip-ok">현재 입력</span>}
                    {it.goal && <span className="chip chip-ok">목표 달성</span>}
                    <span className="chip">{it.grade}</span>
                  </div>
                  <span className="tiny muted">{it.date ? fmtDateTime(it.date) : '편집 중'}</span>
                </div>
                <div className="stat-grid" style={{ marginTop: 8 }}>
                  <Stat label="유효 명중" value={`${it.hits} / ${it.target}`} />
                  <Stat label="복합 점수" value={fmt(it.score, 1)} />
                  <Stat label="슬롯 / 세트" value={`${it.slot}번`} sub={it.setName ?? '세트 미지정'} />
                  <Stat label="프리셋" value={<span className="tiny">{it.presetName}</span>} />
                </div>
                <div className="btn-row" style={{ marginTop: 8 }}>
                  {it.kind === 'current' ? (
                    <Button size="sm" variant="primary" onClick={() => navigate('calculator')}>
                      계산기에서 열기
                    </Button>
                  ) : (
                    <>
                      <Button size="sm" variant="primary" onClick={() => navigate(`records/${it.recordId}`)}>
                        기록 상세
                      </Button>
                      <Button size="sm" onClick={() => navigate(`records/${it.recordId}/replay`)} disabled={!it.hasSteps}>
                        재현
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
