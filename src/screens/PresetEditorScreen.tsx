import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Chip, Empty, Field, IssueList, Modal, NumberInput, RangeInput, Segment } from '../components/ui';
import { CharacterCatalogPicker, SetCatalogPicker, EngineCatalogPicker } from '../components/CatalogPickers';
import { fetchCharacterBaseStats, fetchEngineBaseStats, applyEngineToBase } from '../lib/nanoka';
import { BASE_STAT_FIELDS, SLOT_LABEL, SLOT_MAIN_STATS, SET_TAGS, SUBSTATS, mainStatLabel, makeSet, substatLabel } from '../lib/defs';
import { CHARACTER_ELEMENTS, CHARACTER_ROLES, findSetByName } from '../lib/catalog';
import { GUIDE_CHECKLIST, GUIDE_DISCLAIMER, guideFor, guideMainSummary, guideSetSummary, guideSubSummary } from '../lib/guides';
import { navigate } from '../lib/router';
import { copyText, downloadText } from '../lib/format';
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
  const [engineOpen, setEngineOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareText, setShareText] = useState('');

  useEffect(() => {
    const p = data.presets.find((x) => x.id === id);
    setDraft(p ? clone(p) : null);
    // id 변경 시에만 초기화 (저장 후 재설정 방지)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const guide = useMemo(() => guideFor(draft?.name ?? ''), [draft?.name]);

  const issues = useMemo(() => {
    if (!draft) return [];
    const list: { code: string; message: string }[] = [];
    if (!draft.name.trim()) list.push({ code: 'E-PRESET-001', message: '캐릭터 이름을 입력해주세요.' });
    // 기본 수치는 선택 입력이다 — 0(미입력)을 허용하고 음수만 막는다.
    if (BASE_STAT_FIELDS.some((f) => (draft.base[f.key] ?? 0) < 0))
      list.push({ code: 'E-PRESET-002', message: '기본 수치에는 0 이상의 값만 입력할 수 있습니다.' });
    if (draft.base.penRate > 100 || draft.base.critRate > 100)
      list.push({ code: 'E-PRESET-003', message: '치명타 확률·관통률은 0~100(%) 사이여야 합니다.' });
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

  const dirty = !!source && JSON.stringify(source) !== JSON.stringify(draft);
  const resetDraft = () => {
    const saved = data.presets.find((p) => p.id === id);
    if (!saved) return;
    setDraft(clone(saved));
    flash('저장된 프리셋 값으로 입력을 되돌렸습니다.');
  };

  const applyGuideSets = () => {
    if (!draft) return;
    const names = Array.from(new Set([guide.entry.sets4[0], guide.entry.sets2[0]].filter(Boolean)));
    const ids: string[] = [];
    for (const name of names) {
      const existing = data.sets.find((s) => s.name.trim().toLowerCase() === name.toLowerCase());
      if (existing) {
        ids.push(existing.id);
        continue;
      }
      const catalog = findSetByName(name);
      const s = makeSet(uid('set'), catalog?.name ?? name, catalog?.tags ?? []);
      upsertSet(s);
      ids.push(s.id);
    }
    patch({ setIds: Array.from(new Set([...draft.setIds, ...ids])) });
    flash(`추천 세트 ${names.length}개를 ④ 권장 세트에 추가했습니다.`);
  };

  const applyGuideSubs = () => {
    if (!draft) return;
    patch({ valid: [...guide.entry.subs] });
    flash('추천 부옵션을 유효 옵션으로 적용했습니다. 가중치는 기존 값을 유지합니다.');
  };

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
            variant="ghost"
            disabled={!dirty}
            title="저장된 프리셋 값으로 입력을 되돌립니다. 저장 전 변경 사항만 사라집니다."
            onClick={resetDraft}
          >
            입력 초기화
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setShareText(buildPresetPayload([draft], data.sets));
              setShareOpen(true);
            }}
          >
            내보내기
          </Button>
          <Button size="sm" variant="danger" onClick={() => setConfirmDelete(true)}>
            삭제
          </Button>
          <Button size="sm" variant="primary" onClick={save} disabled={issues.length > 0}>
            저장
          </Button>
        </div>
      </div>

      <Card title="① 기본 정보" subtitle="기초 스탯은 스탯 효율·손익분기 계산의 기준입니다. 입력한 항목만 사용합니다.">
        <div className="stack">
          <div className="banner">
            <span aria-hidden="true">ⓘ</span>
            <div>
              <b>어디서 찾나요? 게임 → 캐릭터 → 상세 → 스탯 화면입니다.</b>
              <br />
              아래 기준을 먼저 맞추세요. <b>캐릭터 60레벨 · 엔진 60레벨 · 추가 능력 F · 모든 잠재력 강화 완료.</b>
              그다음 <b>디스크를 모두 빼고</b> 표시되는 값을 넣으세요. 디스크 부옵션은 앱이 따로 더합니다.
              <br />
              모르는 항목은 비워 두세요. 0으로 저장되고 계산에서 빠집니다. 억지로 채우지 않아도 됩니다.
            </div>
          </div>
          <div className="hint-box">
            <b>입력 예시</b>
            <ul className="small" style={{ paddingLeft: 18, margin: '4px 0 0', lineHeight: 1.7 }}>
              <li>HP: 스탯 화면의 HP 숫자 (예: 7800)</li>
              <li>공격력: 디스크를 뺀 공격력 (예: 2500)</li>
              <li>치명타 확률: 보통 5 / 치명타 피해: 보통 50</li>
              <li>관통률: % 숫자만 (예: 24.5) / 에너지 자동 회복: 예: 1.2</li>
            </ul>
          </div>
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
          <div className="grid grid-2">
            <Field label="속성" hint="캐릭터 목록에서 고르면 자동으로 채워집니다. 기초 스탯 입력 항목을 고르는 데 씁니다.">
              <select
                className="select"
                value={draft.element ?? ''}
                onChange={(e) => patch({ element: e.target.value || undefined })}
                aria-label="캐릭터 속성"
              >
                <option value="">선택 안 함</option>
                {CHARACTER_ELEMENTS.map((el) => (
                  <option key={el} value={el}>
                    {el}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="역할" hint="역할에 따라 받는 기초 수치가 다릅니다. 단조는 관입 피해, 명파는 관입력을 더 받습니다.">
              <select
                className="select"
                value={draft.role ?? ''}
                onChange={(e) => patch({ role: e.target.value || undefined })}
                aria-label="캐릭터 역할"
              >
                <option value="">선택 안 함</option>
                {CHARACTER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="메모">
            <input className="input" value={draft.notes} onChange={(e) => patch({ notes: e.target.value })} placeholder="선택" />
          </Field>
          <div className="btn-row">
            <Button size="sm" variant="ghost" onClick={() => setEngineOpen(true)}>
              엔진 선택 · 기본 수치 적용
            </Button>
            <span className="field-hint">엔진 기본 수치는 캐릭터 기본 수치에 더해집니다.</span>
          </div>
          <div className="grid grid-2">
            {BASE_STAT_FIELDS.map((f) => (
              <Field key={f.key} label={f.label} hint={f.hint}>
                <NumberInput
                  value={draft.base[f.key] ?? 0}
                  min={0}
                  max={f.max}
                  step={f.step}
                  ariaLabel={f.label}
                  onChange={(v) => patchBase({ [f.key]: v } as Partial<Preset['base']>)}
                />
              </Field>
            ))}
          </div>
          {(draft.role === '단조' || draft.role === '명파') && (
            <>
              <div className="hint-box">
                <b>{draft.role} 전용 기초 수치입니다.</b> 게임 → 캐릭터 → 상세 → 스탯에서 찾으세요. 디스크를 모두 뺀 값으로
                넣고, 모르면 비워 두세요(0으로 저장).
              </div>
              <div className="grid grid-2">
                {draft.role === '단조' && (
                  <Field
                    label="관입 피해 (%)"
                    hint="스탯 화면의 관입 피해 보너스. % 숫자만 넣으세요(예: 12.5). 단조 캐릭터에만 있습니다."
                  >
                    <NumberInput
                      value={draft.base.sheerDmg ?? 0}
                      min={0}
                      max={999}
                      step={0.1}
                      ariaLabel="관입 피해"
                      onChange={(v) => patchBase({ sheerDmg: v })}
                    />
                  </Field>
                )}
                {draft.role === '명파' && (
                  <Field
                    label="관입력"
                    hint="스탯 화면의 관입력. 명파 피해의 기준 값입니다. 숫자만 넣으세요(예: 3857)."
                  >
                    <NumberInput
                      value={draft.base.impulsePower ?? 0}
                      min={0}
                      max={99999}
                      step={1}
                      ariaLabel="관입력"
                      onChange={(v) => patchBase({ impulsePower: v })}
                    />
                  </Field>
                )}
              </div>
            </>
          )}
          <p className="field-hint">
            표시되지 않은 항목(관통 수치·적 방어력 등)은 더 이상 입력받지 않습니다. 관통률은 부옵션이 아닌 별도 스탯입니다.
          </p>
        </div>
      </Card>

      <Card
        title="② 유효 옵션 + 가중치"
        subtitle="유효 체크(판정 기준)와 가중치(점수 기준)는 별개입니다. 미체크 옵션도 실질 효율은 계산기에서 안내합니다."
      >
        <div className="hint-box" style={{ marginBottom: 10 }}>
          <b>이 캐릭터에 쓸모 있는 부옵션만 체크하세요.</b> 예를 들어 공격형 캐릭터는 공격력% · 치명타 확률 ·
          치명타 피해를 체크합니다. 잘 모르면 위의 “추천 부옵션 적용” 버튼을 누르세요. 가중치는 그대로 두어도 됩니다.
        </div>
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
        title="③ 목표 명중"
        subtitle="디스크 번호 전체에 같은 목표를 지정하거나, 1~6번 디스크마다 다른 목표를 지정할 수 있습니다. 두 방식의 값은 모두 보존됩니다."
        right={<span className="chip">현재 적용: {draft.targetMode === 'uniform' ? '디스크 번호 전체' : '디스크 번호마다'}</span>}
      >
        <div className="stack">
          <div className="hint-box">
            <b>목표 명중</b>은 “이 디스크에서 쓸모 있는 부옵션이 몇 줄이면 만족인가”입니다. 보통 3~4로 두세요.
            높게 잡을수록 판정이 엄격해집니다.
          </div>
          <Segment
            ariaLabel="목표 명중 지정 방식"
            value={draft.targetMode}
            options={[
              { value: 'uniform', label: '디스크 번호 전체에 지정하기' },
              { value: 'perSlot', label: '디스크 번호마다 지정하기' },
            ]}
            onChange={(v) => setDraft((d) => (d ? withTargetMode(d, v as Preset['targetMode']) : d))}
          />

          {draft.targetMode === 'uniform' ? (
            <div className="stack">
              <RangeInput
                ariaLabel="목표 명중"
                value={draft.uniformTarget}
                min={1}
                max={9}
                onChange={(v) => setDraft((d) => (d ? withUniformTarget(d, v) : d))}
                suffix="명중"
              />
              <span className="field-hint">1~9명중 · 1~6번 모든 디스크에 동일 적용</span>
            </div>
          ) : (
            <div className="stack">
              <div className="slot-target-summary">
                <div>
                  <b>1~6번 디스크별 목표 명중</b>
                  <span className="field-hint" style={{ display: 'block' }}>
                    각 칸에 1~9 사이 정수를 직접 입력하세요. 입력한 값은 디스크 번호별로 저장됩니다.
                  </span>
                </div>
                <div className="slot-target-total">
                  합계 <b>{draft.slotTargets.reduce((a, b) => a + b, 0)}</b> · 평균{' '}
                  <b>{(draft.slotTargets.reduce((a, b) => a + b, 0) / 6).toFixed(1)}</b>
                </div>
              </div>

              <div className="row" style={{ flexWrap: 'wrap' }}>
                <span className="small muted">전체에 적용할 값</span>
                {[2, 3, 4, 5].map((v) => (
                  <Chip key={v} onClick={() => quickFill(v)} title="1~6번 전체에 적용">
                    {v}
                  </Chip>
                ))}
                <Chip onClick={() => setDraft(withAllSlotTargets(draft, 3))}>초기화(3)</Chip>
              </div>

              <div className="slot-target-grid">
                {[1, 2, 3, 4, 5, 6].map((slot) => {
                  const mainGoals = draft.slotMainGoals[slot]?.map((m) => mainStatLabel(m)).join(' · ');
                  return (
                    <div className="slot-target-card" key={slot}>
                      <div className="slot-target-head">
                        <span className="slot-target-no">{slot}번</span>
                        <span className="slot-target-kind">{slot <= 3 ? '고정 주옵션' : '주옵션 풀'}</span>
                      </div>
                      <div className="slot-target-name" title={mainGoals || '권장 주옵션 없음'}>
                        {mainGoals || '권장 주옵션 없음'}
                      </div>
                      <div className="slot-target-control">
                        <NumberInput
                          ariaLabel={`${slot}번 디스크 목표 명중`}
                          value={draft.slotTargets[slot - 1]}
                          min={1}
                          max={9}
                          step={1}
                          suffix="명중"
                          onChange={(v) => setDraft((d) => (d ? withSlotTarget(d, slot, v) : d))}
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => quickFill(draft.slotTargets[slot - 1])}
                          title={`${slot}번 값을 1~6번 전체에 적용`}
                        >
                          전체 적용
                        </Button>
                      </div>
                    </div>
                  );
                })}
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

      <Card
        title="⑥ 육성 가이드 · 디스크 추천"
        subtitle="한국어 위키·정보 사이트에서 통용되는 육성 방향을 참고해 정리했습니다. 캐릭터 이름을 바꾸면 해당 캐릭터 기준으로 갱신됩니다."
        right={<Chip tone={guide.specific ? 'ok' : 'unconfirmed'}>{guide.specific ? '캐릭터별 정리' : '역할 기반 일반 가이드'}</Chip>}
      >
        <div className="stack">
          <div className="row">
            {guide.character ? (
              <>
                <span className="chip chip-ok">{guide.character.element}</span>
                <span className="chip">{guide.character.role}</span>
                <span className="chip">{guide.character.faction}</span>
              </>
            ) : (
              <span className="chip chip-unconfirmed">카탈로그에 없는 이름 — {guide.role} 역할 기준</span>
            )}
          </div>

          <div className="grid grid-2">
            <div className="list-item">
              <strong className="small">추천 디스크 세트 (4 + 2)</strong>
              <div className="tiny muted" style={{ marginTop: 4 }}>
                {guideSetSummary(guide.entry)}
              </div>
            </div>
            <div className="list-item">
              <strong className="small">추천 주옵션</strong>
              <div className="tiny muted" style={{ marginTop: 4 }}>
                {guideMainSummary(guide.entry)}
              </div>
            </div>
            <div className="list-item">
              <strong className="small">추천 부옵션 우선순위</strong>
              <div className="chip-row" style={{ marginTop: 6 }}>
                {guide.entry.subs.map((s) => (
                  <span className="chip" key={s}>
                    {substatLabel(s)}
                  </span>
                ))}
              </div>
              <div className="tiny muted" style={{ marginTop: 4 }}>
                {guideSubSummary(guide.entry)}
              </div>
            </div>
            <div className="list-item">
              <strong className="small">육성 체크리스트</strong>
              <ul className="small" style={{ paddingLeft: 16, margin: '6px 0 0' }}>
                {GUIDE_CHECKLIST.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          </div>

          {guide.entry.notes.length > 0 && (
            <ul className="small" style={{ paddingLeft: 18, margin: 0 }}>
              {guide.entry.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}

          <div className="banner">
            <span aria-hidden="true">⚠</span>
            <div>{GUIDE_DISCLAIMER}</div>
          </div>

          <div className="btn-row">
            <Button size="sm" onClick={applyGuideSets}>
              추천 세트를 ④에 추가
            </Button>
            <Button size="sm" variant="ghost" onClick={applyGuideSubs}>
              추천 부옵션을 유효 옵션에 적용
            </Button>
            <a className="btn btn-sm btn-ghost" href={guide.sourceUrl} target="_blank" rel="noreferrer">
              한국어 위키에서 보기
            </a>
          </div>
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
        onPick={async (entry) => {
          patch({ name: entry.name, element: entry.element, role: entry.role });
          flash('기본 수치를 불러오는 중입니다…');
          try {
            const fetched = await fetchCharacterBaseStats(entry.name, entry.aliases ?? [], entry.role);
            if (fetched) {
              patchBase(fetched.base as Partial<Preset['base']>);
              flash(`기본 수치를 불러왔습니다 (${fetched.version}). 엔진을 선택해 추가하세요.`);
            } else {
              flash('캐릭터 이름을 입력했습니다. 기본 수치는 찾지 못해 직접 입력하세요.');
            }
          } catch (error) {
            flash(error instanceof Error ? `기본 수치 불러오기 실패: ${error.message}` : '기본 수치 불러오기 실패');
          }
        }}
      />

      <EngineCatalogPicker
        open={engineOpen}
        onClose={() => setEngineOpen(false)}
        onPick={async (entry) => {
          flash('엔진 기본 수치를 불러오는 중입니다…');
          try {
            const engine = await fetchEngineBaseStats(entry.id);
            setDraft((d) => (d ? { ...d, base: applyEngineToBase(d.base, engine) } : d));
            flash(`엔진 "${entry.name}" 기본 수치를 적용했습니다.`);
          } catch (error) {
            flash(error instanceof Error ? `엔진 불러오기 실패: ${error.message}` : '엔진 불러오기 실패');
          }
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
        title="프리셋 내보내기"
        onClose={() => setShareOpen(false)}
        wide
        footer={
          <>
            <Button variant="ghost" onClick={() => setShareOpen(false)}>
              닫기
            </Button>
            <Button onClick={() => downloadText('diski-net-preset.json', shareText)}>JSON 파일 저장</Button>
            <Button
              onClick={async () => {
                const ok = await copyText(shareText);
                flash(ok ? '프리셋 코드를 복사했습니다.' : '복사 실패 — 직접 선택해 복사하세요.');
              }}
            >
              코드 복사
            </Button>
          </>
        }
      >
        <textarea className="input" readOnly value={shareText} rows={10} />
      </Modal>
    </div>
  );
}
