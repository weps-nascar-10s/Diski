import React, { useMemo, useState } from 'react';
import { Button, Card, Chip, Empty, Field, Modal } from '../components/ui';
import { SetCatalogPicker } from '../components/CatalogPickers';
import { SET_TAGS, makeSet } from '../lib/defs';
import { pct } from '../lib/format';
import { uid } from '../lib/util';
import type { Axis, DiscSet, Preset, StatVector } from '../lib/types';
import type { SetCatalogEntry } from '../lib/catalog';
import { useStore } from '../store/store';

const AXES: { key: Axis; label: string }[] = [
  { key: 'atk', label: '공격' },
  { key: 'crit', label: '치명' },
  { key: 'anomaly', label: '이상' },
  { key: 'survival', label: '생존' },
  { key: 'composite', label: '관통/복합' },
];

const TAG_AXIS: Record<string, Axis> = {
  공격: 'atk',
  치명: 'crit',
  이상: 'anomaly',
  생존: 'survival',
  관통: 'composite',
  에너지: 'composite',
};

function setVector(s: DiscSet): StatVector {
  const v: StatVector = { atk: 0, crit: 0, anomaly: 0, survival: 0, composite: 0 };
  for (const t of s.tags) {
    const a = TAG_AXIS[t];
    if (a) v[a] += 1;
  }
  return v;
}

function cos(a: StatVector, b: StatVector): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const k of AXES.map((x) => x.key)) {
    dot += a[k] * b[k];
    na += a[k] * a[k];
    nb += b[k] * b[k];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function presetVector(preset: Preset): StatVector {
  const v: StatVector = { atk: 0, crit: 0, anomaly: 0, survival: 0, composite: 0 };
  const weights = preset.weights;
  for (const [id, w] of Object.entries(weights) as [keyof typeof weights, number][]) {
    const meta = {
      critRate: 'crit',
      critDmg: 'crit',
      atkPct: 'atk',
      atkFlat: 'atk',
      hpPct: 'survival',
      hpFlat: 'survival',
      defPct: 'survival',
      defFlat: 'survival',
      anomalyMastery: 'anomaly',
      penFlat: 'composite',
    }[id] as Axis;
    v[meta] += w > 0 ? w : preset.valid.includes(id) ? 1 : 0;
  }
  return v;
}

interface Combo {
  a: DiscSet;
  b: DiscSet;
  score: number;
  per: { set: DiscSet; affinity: number }[];
}

export default function SetsScreen() {
  const { data, upsertSet, deleteSet, flash } = useStore();
  const [editing, setEditing] = useState<DiscSet | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [form, setForm] = useState({ name: '', tags: [] as string[], note: '' });
  const [deleteTarget, setDeleteTarget] = useState<DiscSet | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [formCatalogOpen, setFormCatalogOpen] = useState(false);
  const [mode, setMode] = useState<'preset' | 'custom'>('preset');
  const [custom, setCustom] = useState<StatVector>({ atk: 3, crit: 3, anomaly: 1, survival: 1, composite: 2 });
  const [presetId, setPresetId] = useState(data.activePresetId ?? data.presets[0]?.id ?? '');

  const preset = data.presets.find((p) => p.id === presetId) ?? data.presets[0] ?? null;
  const importance = useMemo<StatVector>(() => (mode === 'preset' && preset ? presetVector(preset) : custom), [mode, preset, custom]);

  const combos = useMemo<Combo[]>(() => {
    if (data.sets.length < 2) return [];
    const list: Combo[] = [];
    for (const a of data.sets) {
      for (const b of data.sets) {
        if (a.id === b.id) continue;
        const aa = cos(setVector(a), importance);
        const ab = cos(setVector(b), importance);
        // 4세트 + 2세트 구성 가정(4세트 비중 2/3). 세트 효과 수치는 미확인이라 태그 적합도만 사용한다.
        const score = (aa * 2 + ab) / 3 * 100;
        list.push({ a, b, score, per: [{ set: a, affinity: aa }, { set: b, affinity: ab }] });
      }
    }
    list.sort((x, y) => y.score - x.score);
    return list.slice(0, 6);
  }, [data.sets, importance]);

  const best = combos[0]?.score ?? 0;

  const addCatalog = (entry: SetCatalogEntry) => {
    const existing = data.sets.find((s) => s.name.trim().toLowerCase() === entry.name.toLowerCase());
    if (existing) {
      flash(`"${entry.name}" 세트는 이미 등록되어 있습니다.`);
      return;
    }
    upsertSet(makeSet(uid('set'), entry.name, entry.tags));
    flash(`"${entry.name}" 세트를 등록했습니다. 태그는 2세트 효과 기반 추정 분류입니다.`);
  };

  const openNew = () => {
    setIsNew(true);
    setEditing(null);
    setForm({ name: '', tags: [], note: '' });
  };
  const openEdit = (s: DiscSet) => {
    setIsNew(false);
    setEditing(s);
    setForm({ name: s.name, tags: [...s.tags], note: s.note });
  };
  const saveForm = () => {
    const name = form.name.trim();
    if (!name) {
      flash('세트 이름을 입력하세요.');
      return;
    }
    if (isNew) {
      upsertSet(makeSet(uid('set'), name, form.tags));
      flash(`세트 "${name}"를 등록했습니다. 효과 수치는 미확인이라 저장하지 않습니다.`);
    } else if (editing) {
      upsertSet({ ...editing, name, tags: form.tags, note: form.note });
      flash('세트를 수정했습니다.');
    }
    setEditing(null);
    setIsNew(false);
  };

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>세트 · 추천</h1>
          <p>
            세트 이름·태그만 관리합니다. 카탈로그 이름은 한국어 표기 확인분이며, 태그는 2세트 효과 기반 추정 분류입니다. 세트
            효과 수치는 미확인이라 임의 생성하지 않습니다.
          </p>
        </div>
        <div className="btn-row" style={{ marginLeft: 'auto' }}>
          <Button size="sm" variant="ghost" onClick={() => setCatalogOpen(true)}>
            카탈로그에서 추가
          </Button>
          <Button size="sm" variant="primary" onClick={openNew}>
            + 세트 등록
          </Button>
        </div>
      </div>

      {data.sets.length === 0 ? (
        <Card>
          <Empty
            title="등록된 세트 0개"
            desc="카탈로그에서 고르거나 직접 등록하세요. 태그를 지정하면 프리셋 추천·세트 조합 적합도 계산에 사용됩니다. 효과 수치는 저장하지 않습니다."
            action={
              <div className="btn-row">
                <Button variant="primary" onClick={() => setCatalogOpen(true)}>
                  카탈로그에서 추가
                </Button>
                <Button variant="ghost" onClick={openNew}>
                  직접 등록
                </Button>
              </div>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-2">
          {data.sets.map((s) => (
            <div className="list-item" key={s.id}>
              <div className="row-between">
                <strong>{s.name}</strong>
                <div className="btn-row">
                  <Button size="sm" variant="ghost" onClick={() => openEdit(s)}>
                    수정
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setDeleteTarget(s)}>
                    삭제
                  </Button>
                </div>
              </div>
              <div className="chip-row" style={{ marginTop: 6 }}>
                {s.tags.length ? s.tags.map((t) => <span className="chip" key={t}>{t}</span>) : <span className="chip chip-unconfirmed">태그 없음 → 적합도 0</span>}
              </div>
              {s.note && <p className="field-hint" style={{ marginTop: 6 }}>{s.note}</p>}
              <div className="tiny muted" style={{ marginTop: 6 }}>
                사용 프리셋: {data.presets.filter((p) => p.setIds.includes(s.id)).map((p) => p.name).join(', ') || '없음'}
              </div>
            </div>
          ))}
        </div>
      )}

      <Card
        title="세트 조합 추천 (4 + 2)"
        subtitle="태그 적합도 기반 추정입니다. 세트 효과 수치·발동 조건은 미확인이라 점수에 반영하지 않습니다."
        right={<Chip tone="est">추정</Chip>}
      >
        <div className="stack">
          <div className="row">
            <Chip active={mode === 'preset'} onClick={() => setMode('preset')}>
              프리셋 기반
            </Chip>
            <Chip active={mode === 'custom'} onClick={() => setMode('custom')}>
              사용자 지정 중요도
            </Chip>
            {mode === 'preset' && (
              <select className="select" style={{ width: 'auto' }} value={preset?.id ?? ''} onChange={(e) => setPresetId(e.target.value)}>
                {data.presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {mode === 'custom' && (
            <div className="grid grid-3">
              {AXES.map((a) => (
                <Field key={a.key} label={a.label}>
                  <input
                    type="range"
                    min={0}
                    max={5}
                    step={1}
                    value={custom[a.key]}
                    aria-label={`${a.label} 중요도`}
                    onChange={(e) => setCustom({ ...custom, [a.key]: Number(e.target.value) })}
                  />
                  <span className="tiny muted">{custom[a.key]} / 5</span>
                </Field>
              ))}
            </div>
          )}

          {mode === 'preset' && !preset && <p className="field-hint">프리셋이 없습니다. 프리셋을 만들거나 사용자 지정 모드를 사용하세요.</p>}

          {Object.values(importance).every((v) => v <= 0) && (
            <div className="banner">
              <b>중요도가 모두 0입니다.</b> 프리셋 가중치를 설정하거나 사용자 지정 중요도를 올려야 추천이 계산됩니다.
            </div>
          )}

          {data.sets.length < 2 ? (
            <Empty title="세트가 2개 이상 필요합니다" desc="4세트 + 2세트 조합을 계산하려면 서로 다른 세트를 2개 이상 등록하세요." />
          ) : combos.length === 0 || Object.values(importance).every((v) => v <= 0) ? (
            <p className="field-hint">추천을 계산할 수 없습니다. 중요도와 세트 태그를 확인하세요.</p>
          ) : (
            <div className="stack">
              {combos.map((c, idx) => (
                <div className="list-item" key={`${c.a.id}-${c.b.id}`}>
                  <div className="row-between">
                    <strong>
                      {idx === 0 ? '★ ' : ''}4세트 {c.a.name} + 2세트 {c.b.name}
                    </strong>
                    <span className="chip">{c.score.toFixed(1)}점</span>
                  </div>
                  <div className="bar-track" style={{ marginTop: 6 }}>
                    <div className="bar-fill" style={{ width: `${Math.max(0, c.score)}%` }} />
                  </div>
                  <div className="kv" style={{ marginTop: 6 }}>
                    <span>1순위 대비</span>
                    <span>{idx === 0 ? '기준' : `−${(best - c.score).toFixed(1)}점`}</span>
                  </div>
                  <div className="chip-row" style={{ marginTop: 6 }}>
                    {c.per.map((p) => (
                      <span className="chip" key={p.set.id}>
                        {p.set.name} 적합도 {pct(p.affinity, 0)}
                      </span>
                    ))}
                  </div>
                  <p className="field-hint">
                    근거: 4세트 {c.a.name} 태그 [{c.a.tags.join(', ') || '없음'}] · 2세트 {c.b.name} 태그 [{c.b.tags.join(', ') || '없음'}] 를
                    중요도 벡터({AXES.map((a) => `${a.label} ${importance[a.key]}`).join(', ')})와 코사인 비교했습니다. 세트 효과 실제 수치는
                    반영되지 않았습니다.
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="hint-box">
            추천은 “어떤 태그를 가진 세트를 우선 검토할지”를 정하는 보조 지표입니다. 실제 4세트/2세트 발동 조건과 수치는
            게임에서 직접 확인해야 하며, 이 화면은 그 값을 추정하지 않습니다.
          </div>
        </div>
      </Card>

      <Modal
        open={isNew || !!editing}
        title={isNew ? '세트 등록' : '세트 수정'}
        onClose={() => {
          setIsNew(false);
          setEditing(null);
        }}
        footer={
          <>
            <Button variant="ghost" onClick={() => { setIsNew(false); setEditing(null); }}>
              취소
            </Button>
            <Button variant="primary" onClick={saveForm}>
              저장
            </Button>
          </>
        }
      >
        <div className="stack">
          <Field label="세트 이름" hint="한국어 세트 목록에서 골라 이름·태그를 채우거나 직접 입력할 수 있습니다.">
            <div className="row">
              <input
                className="input"
                style={{ flex: 1 }}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                maxLength={50}
                aria-label="세트 이름"
              />
              <Button size="sm" variant="ghost" onClick={() => setFormCatalogOpen(true)}>
                목록에서 선택
              </Button>
            </div>
          </Field>
          <Field label="태그" hint="태그는 추천 적합도 계산에만 사용됩니다. 세트 효과 수치는 저장하지 않습니다.">
            <div className="chip-row">
              {SET_TAGS.map((t) => (
                <Chip
                  key={t}
                  active={form.tags.includes(t)}
                  onClick={() => setForm({ ...form, tags: form.tags.includes(t) ? form.tags.filter((x) => x !== t) : [...form.tags, t] })}
                >
                  {t}
                </Chip>
              ))}
            </div>
          </Field>
          <Field label="메모">
            <input className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="선택" />
          </Field>
        </div>
      </Modal>

      <SetCatalogPicker
        open={catalogOpen}
        onClose={() => setCatalogOpen(false)}
        existingNames={data.sets.map((s) => s.name)}
        onPick={addCatalog}
      />

      <SetCatalogPicker
        open={formCatalogOpen}
        onClose={() => setFormCatalogOpen(false)}
        existingNames={data.sets.map((s) => s.name)}
        onPick={(entry) => {
          setForm((f) => ({ ...f, name: entry.name, tags: [...entry.tags] }));
          flash('세트 이름과 추정 태그를 채웠습니다. 저장 전에 직접 수정할 수 있습니다.');
        }}
      />

      <Modal
        open={!!deleteTarget}
        title="세트 삭제"
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              취소
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (deleteTarget) deleteSet(deleteTarget.id);
                setDeleteTarget(null);
                flash('세트를 삭제했습니다. 프리셋·디스크의 참조도 함께 정리됩니다.');
              }}
            >
              삭제
            </Button>
          </>
        }
      >
        <p>
          <strong>{deleteTarget?.name}</strong> 세트를 삭제할까요? 이 세트를 참조하던 프리셋과 현재 디스크의 세트 지정이
          해제됩니다.
        </p>
      </Modal>
    </div>
  );
}
