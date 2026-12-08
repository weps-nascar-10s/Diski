import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Chip, Empty, Field, IssueList, Modal, NumberInput, Segment, Stepper } from '../components/ui';
import { CharacterCatalogPicker, SetCatalogPicker } from '../components/CatalogPickers';
import { SLOT_LABEL, SLOT_MAIN_STATS, SET_TAGS, SUBSTATS, mainStatLabel, makeSet, substatLabel } from '../lib/defs';
import { navigate } from '../lib/router';
import { copyText } from '../lib/format';
import { buildPresetPayload } from '../lib/share';
import type { MainStatId, Preset, SubstatId } from '../lib/types';
import type { SetCatalogEntry } from '../lib/catalog';
import { uid } from '../lib/util';
import { withAllSlotTargets, withSlotTarget, withTargetMode, withUniformTarget } from '../lib/preset';
import { useStore } from '../store/store';

const clone = (p: Preset): Preset => JSON.parse(JSON.stringify(p)) as Preset;

export default function PresetEditorScreen({ id }: { id: string }) {
  const { data, upsertPreset, upsertSet, flash, deletePreset } = useStore();
  const source = data.presets.find((p) => p.id === id);
  const [draft, setDraft] = useState<Preset | null>(source ? clone(source) : null);
  const [setName, setSetName] = useState('');
  const [newTags, setNewTags] = useState<string[]>([]);
  const [charOpen, setCharOpen] = useState(false);
  const [setCatOpen, setSetCatOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareText, setShareText] = useState('');

  useEffect(() => {
    const p = data.presets.find((x) => x.id === id);
    setDraft(p ? clone(p) : null);
    // id 변경 시에만 초기화 (저장 후 재설정 방지)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const issues = useMemo(() => {
    if (!draft) return [];
    const list: { code: string; message: string }[] = [];
    if (!draft.name.trim()) list.push({ code: 'E-PRESET-001', message: '캐릭터 이름을 입력해주세요.' });
    if (draft.base.atk <= 0 || draft.base.hp <= 0 || draft.base.def <= 0)
      list.push({ code: 'E-PRESET-002', message: '기초 공격력·HP·방어력은 0보다 커야 합니다.' });
    if (draft.base.penRate < 0 || draft.base.penRate > 100)
      list.push({ code: 'E-PRESET-003', message: '기본 관통률은 0~100 사이여야 합니다.' });
    if (draft.valid.length === 0) list.push({ code: 'E-PRESET-005', message: '유효 옵션을 1개 이상 선택해주세요.' });
    if (draft.targetMode === 'perSlot' && draft.slotTargets.some((v) => !Number.isInteger(v) || v < 1 || v > 9))
      list.push({ code: 'E-PRESET-004', message: '슬롯별 목표는 1~9 사이 정수여야 합니다.' });
    return list;
  }, [draft]);

  if (!draft) {
    return (
      <Card>
        <Empty
          title="프리셋을 찾을 수 없습니다"
          desc="삭제되었거나 잘못된 주소입니다."
          action={<Button onClick={() => navigate('presets')}>프리셋 목록</Button>}
        />
      </Card>
    );
  }

  const patch = (p: Partial<Preset>) => setDraft((d) => (d ? { ...d, ...p } : d));
  const patchBase = (p: Partial<Preset['base']>) => setDraft((d) => (d ? { ...d, base: { ...d.base, ...p } } : d));
  const toggleValid = (sid: SubstatId) =>
    setDraft((d) =>
      d
        ? {
            ...d,
            valid: d.valid.includes(sid) ? d.valid.filter((x) => x !== sid) : [...d.valid, sid],
          }
        : d,
    );
  const toggleSlotGoal = (slot: number, mid: MainStatId) =>
    setDraft((d) => {
      if (!d) return d;
      const cur = d.slotMainGoals[slot] ?? [];
      const next = cur.includes(mid) ? cur.filter((x) => x !== mid) : [...cur, mid];
      return { ...d, slotMainGoals: { ...d.slotMainGoals, [slot]: next } };
    });

  const save = () => {
    if (issues.length) {
      flash('입력 오류를 먼저 해결해주세요.');
      return;
    }
    upsertPreset({ ...draft, updatedAt: Date.now() });
    flash('프리셋을 저장했습니다. 계산기·플래너 목표에 즉시 반영됩니다.');
    navigate('presets');
  };

  const addSet = () => {
    const name = setName.trim();
    if (!name) return;
    const existing = data.sets.find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      if (!draft.setIds.includes(existing.id)) patch({ setIds: [...draft.setIds, existing.id] });
    } else {
      const s = makeSet(uid('set'), name, newTags);
      upsertSet(s);
      patch({ setIds: [...draft.setIds, s.id] });
      flash(`세트 "${name}"를 새로 등록했습니다(효과 수치는 저장하지 않음).`);
    }
    setSetName('');
    setNewTags([]);
  };

  const addCatalogSet = (entry: SetCatalogEntry) => {
    if (!draft) return;
    const existing = data.sets.find((s) => s.name.trim().toLowerCase() === entry.name.toLowerCase());
    let id = existing?.id;
    if (!id) {
      const s = makeSet(uid('set'), entry.name, entry.tags);
      upsertSet(s);
      id = s.id;
    }
    if (!draft.setIds.includes(id)) {
      patch({ setIds: [...draft.setIds, id] });
      flash(
        existing
          ? `"${entry.name}" 세트를 권장 세트에 추가했습니다.`
          : `"${entry.name}" 세트를 등록하고 권장 세트에 추가했습니다(태그는 추정 분류).`,
      );
    } else {
      flash(`"${entry.name}" 세트는 이미 권장 세트에 있습니다.`);
    }
  };

  const quickFill = (v: number) => setDraft((d) => (d ? withAllSlotTargets(d, v) : d));

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>{draft.name || '프리셋 편집'}</h1>
          <p>기초 스탯 · 유효 옵션/가중치 · 슬롯별 목표 명중 · 권장 세트 · 주옵션</p>
        </div>
        <div className="btn-row" style={{ marginLeft: 'auto' }}>
          <Button size="sm" variant="ghost" onClick={() => navigate('presets')}>
            목록
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setShareText(buildPresetPayload([draft], data.sets));
              setShareOpen(true);
            }}
          >
            공유
          </Button>
          <Button size="sm" variant="danger" onClick={() => setConfirmDelete(true)}>
            삭제
          </Button>
          <Button size="sm" variant="primary" onClick={save} disabled={issues.length > 0}>
            저장
          </Button>
        </div>
      </div>

      <Card title="① 기본 정보" subtitle="기초 스탯은 스탯 효율·손익분기 계산의 기준입니다.">
        <div className="stack">
          <Field label="캐릭터 이름" hint="한국어 표기 목록에서 선택하거나 직접 입력할 수 있습니다.">
            <div className="row">
              <input
                className="input"
                style={{ flex: 1 }}
                value={draft.name}
                onChange={(e) => patch({ name: e.target.value })}
                maxLength={40}
                aria-label="캐릭터 이름"
              />
              <Button size="sm" variant="ghost" onClick={() => setCharOpen(true)}>
                목록에서 선택
              </Button>
            </div>
          </Field>
          <Field label="메모">
            <input className="input" value={draft.notes} onChange={(e) => patch({ notes: e.target.value })} placeholder="선택" />
          </Field>
          <div className="grid grid-2">
            <Field label="기초 공격력">
              <NumberInput value={draft.base.atk} min={1} max={999999} onChange={(v) => patchBase({ atk: v })} />
            </Field>
            <Field label="기초 HP">
              <NumberInput value={draft.base.hp} min={1} max={999999} onChange={(v) => patchBase({ hp: v })} />
            </Field>
            <Field label="기초 방어력">
              <NumberInput value={draft.base.def} min={1} max={999999} onChange={(v) => patchBase({ def: v })} />
            </Field>
            <Field label="기본 관통 수치" hint="관통(정수) — 관통률과 별개입니다.">
              <NumberInput value={draft.base.penFlat} min={0} max={999} onChange={(v) => patchBase({ penFlat: v })} />
            </Field>
            <Field label="기본 관통률 (%)" hint="관통률(%) — 부옵션이 아닌 별도 스탯입니다.">
              <NumberInput value={draft.base.penRate} min={0} max={100} step={0.1} onChange={(v) => patchBase({ penRate: v })} />
            </Field>
            <Field label="기본 치명타 확률 (%)">
              <NumberInput value={draft.base.critRate} min={0} max={100} step={0.1} onChange={(v) => patchBase({ critRate: v })} />
            </Field>
            <Field label="기본 치명타 피해 (%)">
              <NumberInput value={draft.base.critDmg} min={0} max={999} step={0.1} onChange={(v) => patchBase({ critDmg: v })} />
            </Field>
            <Field
              label="적 방어력 (관통 효율용)"
              hint="미확인 항목입니다. 입력하지 않으면 관통 비교를 계산하지 않습니다."
            >
              <NumberInput value={draft.base.enemyDef} min={0} max={99999} onChange={(v) => patchBase({ enemyDef: v })} />
            </Field>
          </div>
        </div>
      </Card>

      <Card
        title="② 유효 옵션 + 가중치"
        subtitle="유효 체크(판정 기준)와 가중치(점수 기준)는 별개입니다. 미체크 옵션도 실질 효율은 계산기에서 안내합니다."
      >
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>부옵션</th>
                <th>유효 체크</th>
                <th className="num">가중치 (0~10)</th>
              </tr>
            </thead>
            <tbody>
              {SUBSTATS.map((s) => (
                <tr key={s.id}>
                  <td>
                    {s.label} {s.kind === 'percent' ? <span className="chip tiny">%</span> : null}
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={draft.valid.includes(s.id)}
                      onChange={() => toggleValid(s.id)}
                      aria-label={`${s.label} 유효 옵션`}
                    />
                  </td>
                  <td className="num">
                    <NumberInput
                      value={draft.weights[s.id] ?? 0}
                      min={0}
                      max={10}
                      step={0.5}
                      onChange={(v) => patch({ weights: { ...draft.weights, [s.id]: v } })}
                      ariaLabel={`${s.label} 가중치`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {draft.valid.some((v) => (draft.weights[v] ?? 0) <= 0) && (
          <p className="field-hint" style={{ marginTop: 8 }}>
            ⚠ 유효 체크했지만 가중치가 0인 옵션이 있습니다 — 복합 점수의 가중 품질에 기여하지 않습니다.
          </p>
        )}
      </Card>

      <Card
        title="③ 목표 유효 명중"
        subtitle="전체 동일 목표와 1~6번 슬롯별 개별 목표를 토글로 전환합니다. 양쪽 값은 모두 보존됩니다."
        right={<span className="chip">현재 적용: {draft.targetMode === 'uniform' ? '전체 동일' : '슬롯별'}</span>}
      >
        <div className="stack">
          <Segment
            ariaLabel="목표 명중 모드"
            value={draft.targetMode}
            options={[
              { value: 'uniform', label: '전체 동일 목표' },
              { value: 'perSlot', label: '슬롯별 개별 설정' },
            ]}
            onChange={(v) => setDraft((d) => (d ? withTargetMode(d, v as Preset['targetMode']) : d))}
          />

          {draft.targetMode === 'uniform' ? (
            <div className="row">
              <Stepper
                ariaLabel="전체 목표 명중"
                value={draft.uniformTarget}
                min={1}
                max={9}
                onChange={(v) => setDraft((d) => (d ? withUniformTarget(d, v) : d))}
              />
              <span className="field-hint">1~9명중 · 모든 슬롯에 동일 적용</span>
            </div>
          ) : (
            <div className="stack">
              <div className="row">
                <span className="small muted">빠른 채우기</span>
                {[2, 3, 4, 5].map((v) => (
                  <Chip key={v} onClick={() => quickFill(v)} title="1~6번 전체에 적용">
                    {v}
                  </Chip>
                ))}
                <Chip onClick={() => setDraft(withAllSlotTargets(draft, 3))}>초기화(3)</Chip>
              </div>
              <div className="per-slot">
                {[1, 2, 3, 4, 5, 6].map((slot) => (
                  <div className="slot-row" key={slot}>
                    <div className="slot-name">
                      {SLOT_LABEL[slot]}
                      <small>{draft.slotMainGoals[slot]?.map((m) => mainStatLabel(m)).join(' · ') || '권장 주옵션 없음'}</small>
                    </div>
                    <div className="row">
                      <Stepper
                        ariaLabel={`${slot}번 목표 명중`}
                        value={draft.slotTargets[slot - 1]}
                        min={1}
                        max={9}
                        onChange={(v) => setDraft((d) => (d ? withSlotTarget(d, slot, v) : d))}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => quickFill(draft.slotTargets[slot - 1])}
                        title="이 값을 전체 슬롯에 적용"
                      >
                        전체
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="field-hint">
                합계 {draft.slotTargets.reduce((a, b) => a + b, 0)} · 평균{' '}
                {(draft.slotTargets.reduce((a, b) => a + b, 0) / 6).toFixed(1)}
              </div>
            </div>
          )}
        </div>
      </Card>

      <Card
        title="④ 권장 디스크 세트"
        subtitle="카탈로그 이름은 한국어 표기 확인분, 태그는 2세트 효과 기반 추정 분류입니다. 세트 효과 수치는 미확인이라 저장하지 않습니다."
        right={
          <Button size="sm" variant="ghost" onClick={() => setSetCatOpen(true)}>
            세트 목록에서 선택
          </Button>
        }
      >
        <div className="stack">
          {draft.setIds.length === 0 ? (
            <p className="field-hint">등록된 권장 세트가 없습니다. 카탈로그에서 고르거나 아래에서 직접 등록하세요.</p>
          ) : (
            <div className="stack">
              {draft.setIds.map((sid) => {
                const s = data.sets.find((x) => x.id === sid);
                if (!s) return null;
                return (
                  <div className="list-item" key={sid}>
                    <div className="row-between">
                      <strong>{s.name}</strong>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => patch({ setIds: draft.setIds.filter((x) => x !== sid) })}
                      >
                        제거
                      </Button>
                    </div>
                    <div className="chip-row">
                      {s.tags.length ? s.tags.map((t) => <span className="chip" key={t}>{t}</span>) : <span className="chip chip-unconfirmed">태그 없음</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-2">
            <Field label="세트 이름" hint="직접 등록할 이름입니다. 기존 세트는 자동완성됩니다.">
              <>
                <input
                  className="input"
                  list="preset-set-suggest"
                  value={setName}
                  onChange={(e) => setSetName(e.target.value)}
                  placeholder="예: 등록한 세트 이름"
                />
                <datalist id="preset-set-suggest">
                  {data.sets.map((s) => (
                    <option key={s.id} value={s.name} />
                  ))}
                </datalist>
              </>
            </Field>
            <Field label="태그 (신규 등록 시)">
              <div className="chip-row">
                {SET_TAGS.map((t) => (
                  <Chip
                    key={t}
                    active={newTags.includes(t)}
                    onClick={() => setNewTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]))}
                  >
                    {t}
                  </Chip>
                ))}
              </div>
            </Field>
          </div>
          <div className="btn-row">
            <Button size="sm" onClick={addSet} disabled={!setName.trim()}>
              직접 등록
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSetCatOpen(true)}>
              카탈로그에서 선택
            </Button>
          </div>
        </div>
      </Card>

      <Card title="⑤ 슬롯별 권장 주옵션" subtitle="1·2·3번은 고정입니다. 5번 속성 피해 보너스는 6종을 각각 독립으로 선택합니다.">
        <div className="stack">
          {[1, 2, 3, 4, 5, 6].map((slot) => (
            <div key={slot}>
              <div className="row-between">
                <strong className="small">{SLOT_LABEL[slot]}</strong>
                <span className="tiny muted">
                  {(draft.slotMainGoals[slot] ?? []).length
                    ? `${draft.slotMainGoals[slot].length}개 선택`
                    : '필터 꺼짐'}
                </span>
              </div>
              {slot <= 3 ? (
                <div className="chip-row">
                  <span className="chip chip-ok">{mainStatLabel(SLOT_MAIN_STATS[slot][0])} 고정</span>
                </div>
              ) : (
                <div className="chip-row">
                  {SLOT_MAIN_STATS[slot].map((mid) => (
                    <Chip
                      key={mid}
                      active={(draft.slotMainGoals[slot] ?? []).includes(mid)}
                      onClick={() => toggleSlotGoal(slot, mid)}
                    >
                      {mainStatLabel(mid)}
                    </Chip>
                  ))}
                </div>
              )}
            </div>
          ))}
          <p className="field-hint">
            선택이 0개인 슬롯은 주옵션 1차 필터가 꺼집니다(불일치로 폐기 판정하지 않음).
          </p>
        </div>
      </Card>

      {issues.length > 0 && <IssueList issues={issues} />}

      <div className="btn-row">
        <Button variant="primary" onClick={save} disabled={issues.length > 0}>
          저장
        </Button>
        <Button variant="ghost" onClick={() => navigate('presets')}>
          취소
        </Button>
      </div>

      <Modal
        open={confirmDelete}
        title="프리셋 삭제"
        onClose={() => setConfirmDelete(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              취소
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                deletePreset(draft.id);
                setConfirmDelete(false);
                navigate('presets');
                flash('프리셋을 삭제했습니다.');
              }}
            >
              삭제
            </Button>
          </>
        }
      >
        <p>
          <strong>{draft.name}</strong> 프리셋을 삭제할까요? 저장된 기록은 유지됩니다.
        </p>
      </Modal>

      <CharacterCatalogPicker
        open={charOpen}
        onClose={() => setCharOpen(false)}
        onPick={(entry) => {
          patch({ name: entry.name });
          flash(`캐릭터 이름을 "${entry.name}"로 입력했습니다. 직접 수정할 수 있습니다.`);
        }}
      />

      <SetCatalogPicker
        open={setCatOpen}
        onClose={() => setSetCatOpen(false)}
        existingNames={data.sets.map((s) => s.name)}
        onPick={addCatalogSet}
      />

      <Modal
        open={shareOpen}
        title="프리셋 JSON"
        onClose={() => setShareOpen(false)}
        wide
        footer={
          <>
            <Button variant="ghost" onClick={() => setShareOpen(false)}>
              닫기
            </Button>
            <Button
              onClick={async () => {
                const ok = await copyText(shareText);
                flash(ok ? '복사했습니다.' : '복사 실패 — 직접 선택해 복사하세요.');
              }}
            >
              복사
            </Button>
          </>
        }
      >
        <textarea className="input" readOnly value={shareText} rows={10} />
      </Modal>
    </div>
  );
}
