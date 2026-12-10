import React, { useMemo, useState } from 'react';
import { Button, Card, Chip, Empty, Modal, Stat } from '../components/ui';
import { BADGE_LABEL } from '../lib/badge';
import { fmt, fmtDateTime } from '../lib/format';
import { navigate } from '../lib/router';
import { ORIGIN_LABEL } from '../lib/record';
import { outcomeCounts, recommendationCorrect } from '../lib/recordStats';
import type { RecordOutcome, UpgradeRecord } from '../lib/types';
import { useStore } from '../store/store';

export default function RecordsScreen() {
  const { data, deleteRecord, flash, setRecordOutcome } = useStore();
  const [query, setQuery] = useState('');
  const [presetFilter, setPresetFilter] = useState('');
  const [slotFilter, setSlotFilter] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [goalOnly, setGoalOnly] = useState(false);
  const [sort, setSort] = useState(data.settings.defaultSort);
  const [selected, setSelected] = useState<string[]>([]);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const presetNames = useMemo(() => Array.from(new Set(data.records.map((r) => r.presetName))), [data.records]);
  const grades = useMemo(() => Array.from(new Set(data.records.map((r) => r.grade))), [data.records]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = data.records.filter((r) => {
      if (q) {
        const hay = [r.name, r.presetName, r.setName ?? '', r.notes, ...r.tags].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (presetFilter && r.presetName !== presetFilter) return false;
      if (slotFilter && r.slot !== Number(slotFilter)) return false;
      if (gradeFilter && r.grade !== gradeFilter) return false;
      if (goalOnly && !r.goalAchieved) return false;
      return true;
    });
    const sorted = [...list];
    if (sort === 'recent') sorted.sort((a, b) => b.createdAt - a.createdAt);
    if (sort === 'score') sorted.sort((a, b) => b.finalScore - a.finalScore);
    if (sort === 'hits') sorted.sort((a, b) => b.finalHits - a.finalHits);
    if (sort === 'goal') sorted.sort((a, b) => Number(b.goalAchieved) - Number(a.goalAchieved) || b.createdAt - a.createdAt);
    return sorted;
  }, [data.records, query, presetFilter, slotFilter, gradeFilter, goalOnly, sort]);

  const toggleSelect = (id: string) => {
    setSelected((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      if (cur.length >= 4) {
        flash('비교는 최대 4개까지 선택할 수 있습니다.');
        return cur;
      }
      return [...cur, id];
    });
  };

  const deleteTarget = data.records.find((r) => r.id === deleteId);

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>강화 기록</h1>
          <p>
            저장 버튼을 누른 기록만 표시됩니다 · {data.records.length}건 · 실제 결과 기록{' '}
            {outcomeCounts(data.records).recorded}건
          </p>
        </div>
        <div className="btn-row" style={{ marginLeft: 'auto' }}>
          <Button
            size="sm"
            disabled={selected.length < 2}
            onClick={() => navigate(`records/compare?ids=${selected.join(',')}`)}
          >
            선택 비교 ({selected.length}/4)
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={selected.length === 0}
            onClick={() => {
              if (!confirm(`선택한 ${selected.length}개 기록을 삭제할까요?`)) return;
              selected.forEach((id) => deleteRecord(id));
              setSelected([]);
              flash(`${selected.length}개 기록을 삭제했습니다.`);
            }}
          >
            선택 삭제 ({selected.length})
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={filtered.length === 0}
            onClick={() => {
              const header = [
                'id', 'name', 'origin', 'preset', 'profile', 'slot', 'set', 'finalHits', 'target', 'goalAchieved',
                'finalScore', 'grade', 'badge', 'seed', 'modelVersion', 'createdAt', 'tags', 'notes', 'actualOutcome',
              ];
              const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
              const lines = [header.join(',')];
              for (const r of filtered) {
                lines.push([
                  r.id, r.name, r.origin, r.presetName, r.profileName, r.slot, r.setName ?? '', r.finalHits, r.target,
                  r.goalAchieved, r.finalScore, r.grade, r.badge, r.seed, r.modelVersion,
                  new Date(r.createdAt).toISOString(), r.tags.join(';'), r.notes, r.actualOutcome ?? '',
                ].map(esc).join(','));
              }
              const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `diski-records-${new Date().toISOString().slice(0, 10)}.csv`;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(url);
              flash(`CSV 내보내기 완료 (${filtered.length}건)`);
            }}
          >
            CSV 내보내기
          </Button>
          <Button size="sm" variant="ghost" onClick={() => navigate('sim')}>
            시뮬레이션으로
          </Button>
        </div>
      </div>

      <Card title="검색 · 필터" subtitle="이름·프리셋·세트·태그·메모를 검색하고 조건으로 좁힙니다.">
        <div className="stack">
          <input
            className="input"
            value={query}
            placeholder="검색어 (기록 이름, 프리셋, 세트, 태그, 메모)"
            aria-label="기록 검색"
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
              <span className="field-label">정렬</span>
              <select className="select" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                <option value="recent">최신순</option>
                <option value="score">점수 높은순</option>
                <option value="hits">명중 높은순</option>
                <option value="goal">목표 달성 우선</option>
              </select>
            </label>
            <label className="field">
              <span className="field-label">목표 달성만</span>
              <span className="row" style={{ minHeight: 44 }}>
                <input type="checkbox" checked={goalOnly} onChange={(e) => setGoalOnly(e.target.checked)} /> 달성 기록만 보기
              </span>
            </label>
            <div className="field">
              <span className="field-label">결과</span>
              <span className="row" style={{ minHeight: 44 }}>
                <span className="chip">{filtered.length}건</span>
                <Button size="sm" variant="ghost" onClick={() => { setQuery(''); setPresetFilter(''); setSlotFilter(''); setGradeFilter(''); setGoalOnly(false); }}>
                  초기화
                </Button>
              </span>
            </div>
          </div>
        </div>
      </Card>

      {data.records.length === 0 ? (
        <Card>
          <Empty
            title="저장된 기록 0건"
            desc="기록은 자동 저장되지 않습니다. 계산기나 시뮬레이션에서 ‘기록 저장’을 눌러야 생성됩니다."
            action={
              <>
                <Button variant="primary" onClick={() => navigate('calculator')}>
                  계산기에서 저장
                </Button>
                <Button onClick={() => navigate('sim')}>시뮬레이션에서 저장</Button>
              </>
            }
          />
        </Card>
      ) : (
        <div className="stack">
          {filtered.length === 0 && (
            <Card>
              <Empty title="조건에 맞는 기록이 없습니다" desc="검색어나 필터를 조정하세요." />
            </Card>
          )}
          {filtered.map((r) => (
            <RecordRow
              key={r.id}
              record={r}
              selected={selected.includes(r.id)}
              onSelect={() => toggleSelect(r.id)}
              onDelete={() => setDeleteId(r.id)}
              onOutcome={(outcome) => setRecordOutcome(r.id, outcome)}
            />
          ))}
        </div>
      )}

      <Modal
        open={!!deleteId}
        title="기록 삭제"
        onClose={() => setDeleteId(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteId(null)}>
              취소
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (deleteId) deleteRecord(deleteId);
                setSelected((cur) => cur.filter((x) => x !== deleteId));
                setDeleteId(null);
                flash('기록을 삭제했습니다.');
              }}
            >
              삭제
            </Button>
          </>
        }
      >
        <p>
          <strong>{deleteTarget?.name}</strong> 기록을 삭제할까요? 삭제 후에는 복구할 수 없습니다(전체 백업 제외).
        </p>
      </Modal>
    </div>
  );
}

function RecordRow({
  record: r,
  selected,
  onSelect,
  onDelete,
  onOutcome,
}: {
  record: UpgradeRecord;
  selected: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onOutcome: (outcome: RecordOutcome | undefined) => void;
}) {
  const correct = recommendationCorrect(r);
  return (
    <div className="list-item">
      <div className="row-between">
        <div className="row">
          <input type="checkbox" checked={selected} onChange={onSelect} aria-label={`${r.name} 비교 선택`} />
          <strong>{r.name}</strong>
          <span className={`chip ${r.goalAchieved ? 'chip-ok' : 'chip-warn'}`}>{r.goalAchieved ? '목표 달성' : '미달'}</span>
          <span className="chip">{BADGE_LABEL[r.badge] ?? r.badge}</span>
        </div>
        <span className="tiny muted">{fmtDateTime(r.createdAt)}</span>
      </div>
      <div className="tiny muted" style={{ marginTop: 3 }}>
        {ORIGIN_LABEL[r.origin]} · {r.presetName} · {r.slot}번 · {r.setName ?? '세트 미지정'} · {r.profileName}
      </div>
      <div className="stat-grid" style={{ marginTop: 8 }}>
        <Stat label="유효 명중" value={`${r.finalHits} / ${r.target}`} tone={r.goalAchieved ? 'ok' : undefined} />
        <Stat label="복합 점수" value={`${fmt(r.finalScore, 1)} (${r.grade})`} />
        <Stat
          label={r.steps.length > 0 ? '단계' : '변경'}
          value={r.steps.length > 0 ? r.steps.filter((s) => s.action !== 'stop').length : Math.max(0, (r.history?.length ?? 0) - 1)}
          sub={r.steps.length > 0 ? '기록된 강화' : '계산기 이력'}
        />
        <Stat label="시드 / 모델" value={<span className="tiny">{r.seed || '—'}</span>} sub={r.modelVersion} />
      </div>
      {r.tags.length > 0 && (
        <div className="chip-row" style={{ marginTop: 6 }}>
          {r.tags.map((t) => (
            <span className="chip" key={t}>
              {t}
            </span>
          ))}
        </div>
      )}
      <div className="row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
        <span className="field-label">실제 결과</span>
        <Chip active={r.actualOutcome === 'keep'} onClick={() => onOutcome('keep')}>
          유지
        </Chip>
        <Chip active={r.actualOutcome === 'discard'} onClick={() => onOutcome('discard')}>
          폐기
        </Chip>
        <Chip active={!r.actualOutcome} onClick={() => onOutcome(undefined)}>
          미기록
        </Chip>
        <span className="tiny muted">
          {!r.actualOutcome
            ? '미기록 — 추천 정확도 집계 제외'
            : correct == null
              ? '보류 판정 — 정확도 제외'
              : correct
                ? '추천 적중'
                : '추천 불일치'}
        </span>
      </div>
      <div className="btn-row" style={{ marginTop: 8 }}>
        <Button size="sm" variant="primary" onClick={() => navigate(`records/${r.id}`)}>
          상세
        </Button>
        <Button
          size="sm"
          onClick={() => navigate(`records/${r.id}/replay`)}
          disabled={r.steps.length === 0 && !(r.history?.length ?? 0)}
          title={r.steps.length === 0 && !(r.history?.length ?? 0) ? '저장된 단계/변경 이력이 없습니다' : undefined}
        >
          재현
        </Button>
        <Button size="sm" variant="danger" onClick={onDelete}>
          삭제
        </Button>
      </div>
    </div>
  );
}
