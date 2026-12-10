import React, { useState } from 'react';
import { Button, Card, Empty, Field, Modal } from '../components/ui';
import { CharacterCatalogPicker } from '../components/CatalogPickers';
import { buildPresetPayload, parsePresetPayload } from '../lib/share';
import { copyText, downloadText, fmtDateTime, readTextFile } from '../lib/format';
import { navigate } from '../lib/router';
import { makePreset, substatLabel } from '../lib/defs';
import { resolveTarget } from '../lib/hits';
import type { DiscSet, Preset } from '../lib/types';
import { uid, uniqueName } from '../lib/util';
import { useStore } from '../store/store';

type Preview = { presets: Preset[]; sets: DiscSet[]; warnings: string[] };

export default function PresetsScreen() {
  const { data, createPreset, deletePreset, duplicatePreset, update, flash, upsertSet, upsertPreset } = useStore();
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [exportText, setExportText] = useState('');
  const [importText, setImportText] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [choices, setChoices] = useState<Record<string, 'overwrite' | 'new'>>({});
  const [charOpen, setCharOpen] = useState(false);

  const openShare = (preset?: Preset) => {
    const list = preset ? [preset] : data.presets;
    setExportText(buildPresetPayload(list, data.sets));
    setImportText('');
    setPreview(null);
    setChoices({});
    setShareOpen(true);
  };

  const doPreview = (text: string) => {
    const res = parsePresetPayload(text);
    if (!res.ok) {
      flash(res.error ?? '가져오기 실패');
      setPreview(null);
      return;
    }
    const nextChoices: Record<string, 'overwrite' | 'new'> = {};
    for (const p of res.presets) {
      nextChoices[p.name] = data.presets.some((x) => x.name.trim().toLowerCase() === p.name.trim().toLowerCase())
        ? 'overwrite'
        : 'new';
    }
    setChoices(nextChoices);
    setPreview({ presets: res.presets, sets: res.sets, warnings: res.warnings });
  };

  const applyImport = () => {
    if (!preview) return;
    update((cur) => {
      const sets = [...cur.sets];
      const idMap = new Map<string, string>();
      for (const s of preview.sets) {
        const existing = sets.find((x) => x.name.trim().toLowerCase() === s.name.trim().toLowerCase());
        if (existing) {
          idMap.set(s.id, existing.id);
        } else {
          sets.push(s);
          idMap.set(s.id, s.id);
        }
      }
      const presets = [...cur.presets];
      for (const p of preview.presets) {
        const existing = presets.find((x) => x.name.trim().toLowerCase() === p.name.trim().toLowerCase());
        const mode = choices[p.name] ?? 'new';
        const mapped: Preset = {
          ...p,
          setIds: p.setIds.map((id) => idMap.get(id)).filter((x): x is string => !!x),
        };
        if (existing && mode === 'overwrite') {
          const idx = presets.findIndex((x) => x.id === existing.id);
          presets[idx] = { ...mapped, id: existing.id, createdAt: existing.createdAt, updatedAt: Date.now() };
        } else if (existing) {
          presets.push({
            ...mapped,
            name: uniqueName(p.name.trim(), (n) => presets.some((x) => x.name.trim().toLowerCase() === n.toLowerCase())),
          });
        } else {
          presets.push({ ...mapped, name: p.name.trim() });
        }
      }
      return { ...cur, presets, sets };
    });
    flash(`${preview.presets.length}개 프리셋을 가져왔습니다.`);
    setShareOpen(false);
    setPreview(null);
  };

  const deleteTarget = data.presets.find((p) => p.id === deleteId);

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>프리셋</h1>
          <p>캐릭터별 기초 스탯·유효 옵션·슬롯 목표 명중을 관리합니다.</p>
        </div>
        <div className="btn-row" style={{ marginLeft: 'auto' }}>
          <Button size="sm" onClick={() => openShare()}>
            내보내기 / 가져오기
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              const p = createPreset();
              navigate(`presets/${p.id}`);
            }}
          >
            + 새 프리셋
          </Button>
        </div>
      </div>

      {data.presets.length === 0 ? (
        <Card>
          <Empty
            title="아직 프리셋이 없습니다"
            desc="캐릭터 목록에서 이름을 고르면 프리셋이 바로 만들어집니다. ① 기본 수치 10개는 비워 두어도 되고, ③ 목표 명중과 ⑥ 육성 가이드·추천 세트를 확인하면 계산기·플래너·시뮬을 쓸 수 있습니다."
            action={
              <>
                <Button variant="primary" onClick={() => setCharOpen(true)}>
                  캐릭터 목록에서 시작
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    const p = createPreset();
                    navigate(`presets/${p.id}`);
                  }}
                >
                  빈 프리셋 만들기
                </Button>
              </>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-2">
          {data.presets.map((p) => (
            <div className="preset-card" key={p.id}>
              <div className="row-between">
                <h3>
                  {p.name}{' '}
                  {data.activePresetId === p.id && <span className="chip chip-ok">활성</span>}
                </h3>
                <span className="tiny muted">{fmtDateTime(p.updatedAt)}</span>
              </div>
              <div className="tiny muted">
                기초 HP {p.base.hp || '—'} · 공격력 {p.base.atk || '—'} · 방어력 {p.base.def || '—'} · 치명타 확률 {p.base.critRate || 0}% · 치명타 피해{' '}
                {p.base.critDmg || 0}% · 관통률 {p.base.penRate || 0}%
              </div>
              <div className="chip-row">
                {p.valid.length ? (
                  p.valid.map((v) => (
                    <span className="chip" key={v}>
                      {substatLabel(v)}
                    </span>
                  ))
                ) : (
                  <span className="chip chip-warn">유효 옵션 없음</span>
                )}
              </div>
              <div className="tiny muted">
                목표 명중:{' '}
                {p.targetMode === 'uniform'
                  ? `전체 ${p.uniformTarget}`
                  : [1, 2, 3, 4, 5, 6].map((s) => `${s}:${resolveTarget(p, s)}`).join(' · ')}
              </div>
              <div className="tiny muted">권장 세트 {p.setIds.length}개</div>
              <div className="btn-row">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    update((cur) => ({
                      ...cur,
                      activePresetId: p.id,
                      // 세트 미지정 상태에서만 프리셋의 첫 권장 세트를 적용한다(기존 입력 덮어쓰기 방지).
                      disk: cur.disk.setId ? cur.disk : { ...cur.disk, setId: p.setIds[0] ?? null },
                    }));
                    navigate('calculator');
                  }}
                >
                  불러오기
                </Button>
                <Button size="sm" onClick={() => navigate(`presets/${p.id}`)}>
                  수정
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    duplicatePreset(p.id);
                    flash('프리셋을 복제했습니다.');
                  }}
                >
                  복제
                </Button>
                <Button size="sm" variant="ghost" onClick={() => openShare(p)}>
                  공유
                </Button>
                <Button size="sm" variant="danger" onClick={() => setDeleteId(p.id)}>
                  삭제
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <CharacterCatalogPicker
        open={charOpen}
        onClose={() => setCharOpen(false)}
        onPick={(c) => {
          const p = makePreset(uid('pre'), c.name);
          p.notes = `${c.element} · ${c.role} · ${c.faction}`;
          upsertPreset(p);
          navigate(`presets/${p.id}`);
        }}
      />

      <Modal
        open={shareOpen}
        title="프리셋 내보내기 / 가져오기"
        onClose={() => setShareOpen(false)}
        wide
        footer={
          <>
            <Button variant="ghost" onClick={() => setShareOpen(false)}>
              닫기
            </Button>
            {preview && (
              <Button variant="primary" onClick={applyImport}>
                {preview.presets.length}개 가져오기
              </Button>
            )}
          </>
        }
      >
        <div className="stack">
          <Field label="내보내기 (JSON 코드)" hint="코드를 복사하거나 파일로 저장할 수 있습니다. 동일 스키마입니다.">
            <textarea className="input" readOnly value={exportText} rows={7} />
          </Field>
          <div className="btn-row">
            <Button
              size="sm"
              onClick={async () => {
                const ok = await copyText(exportText);
                flash(ok ? '코드를 복사했습니다.' : '복사에 실패했습니다. 직접 선택해 복사하세요.');
              }}
            >
              코드 복사
            </Button>
            <Button size="sm" onClick={() => downloadText('diski-net-presets.json', exportText)}>
              JSON 파일 저장
            </Button>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border)' }} />

          <Field label="가져오기" hint="JSON 코드를 붙여넣거나 파일을 선택하세요. 가져오기 전에 미리보기를 확인합니다.">
            <textarea
              className="input"
              value={importText}
              rows={6}
              placeholder='{"format":"diski.net/preset","version":1,...}'
              onChange={(e) => setImportText(e.target.value)}
            />
          </Field>
          <div className="btn-row">
            <Button size="sm" onClick={() => doPreview(importText)} disabled={!importText.trim()}>
              미리보기
            </Button>
            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
              파일 선택
              <input
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const text = await readTextFile(f);
                    setImportText(text);
                    doPreview(text);
                  } catch (err) {
                    flash((err as Error).message);
                  }
                }}
              />
            </label>
          </div>

          {preview && (
            <div className="stack">
              <div className="banner">
                <span aria-hidden="true">⚠</span>
                <div>
                  가져오기 미리보기 — 프리셋 {preview.presets.length}개, 세트 {preview.sets.length}개. 이름이 같은 프리셋은
                  아래에서 덮어쓰기/새 프리셋을 선택하세요.
                </div>
              </div>
              {preview.warnings.length > 0 && (
                <ul className="small" style={{ paddingLeft: 18, margin: 0 }}>
                  {preview.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
              {preview.presets.map((p) => {
                const conflict = data.presets.some((x) => x.name.trim().toLowerCase() === p.name.trim().toLowerCase());
                return (
                  <div className="list-item" key={p.name}>
                    <div className="row-between">
                      <strong>{p.name}</strong>
                      {conflict ? <span className="chip chip-warn">이름 충돌</span> : <span className="chip chip-ok">신규</span>}
                    </div>
                    <div className="tiny muted">
                      기초 공 {p.base.atk} · HP {p.base.hp} · 방 {p.base.def} · 유효 {p.valid.length}개 · 목표{' '}
                      {p.targetMode === 'uniform' ? `전체 ${p.uniformTarget}` : p.slotTargets.join('/')}
                    </div>
                    {conflict && (
                      <div className="btn-row">
                        <label className="chip clickable">
                          <input
                            type="radio"
                            name={`conflict-${p.name}`}
                            checked={(choices[p.name] ?? 'overwrite') === 'overwrite'}
                            onChange={() => setChoices((c) => ({ ...c, [p.name]: 'overwrite' }))}
                          />{' '}
                          덮어쓰기
                        </label>
                        <label className="chip clickable">
                          <input
                            type="radio"
                            name={`conflict-${p.name}`}
                            checked={choices[p.name] === 'new'}
                            onChange={() => setChoices((c) => ({ ...c, [p.name]: 'new' }))}
                          />{' '}
                          새 프리셋으로
                        </label>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={!!deleteId}
        title="프리셋 삭제"
        onClose={() => setDeleteId(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteId(null)}>
              취소
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (deleteId) deletePreset(deleteId);
                setDeleteId(null);
                flash('프리셋을 삭제했습니다. 저장된 기록은 유지됩니다.');
              }}
            >
              삭제
            </Button>
          </>
        }
      >
        <p>
          <strong>{deleteTarget?.name}</strong> 프리셋을 삭제할까요? 저장된 강화 기록은 삭제되지 않으며, 기록의 프리셋 이름은
          스냅샷으로 유지됩니다.
        </p>
      </Modal>
    </div>
  );
}
