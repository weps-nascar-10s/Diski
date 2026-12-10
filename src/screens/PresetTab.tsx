import React, { useMemo, useRef, useState } from 'react';
import { Button, Card, Chip, Field, Modal, NumberInput, Stat, Stepper } from '../components/ui';
import { CharacterCatalogPicker, EngineCatalogPicker, SetCatalogPicker } from '../components/CatalogPickers';
import DiskOcrDialog from '../components/DiskOcrDialog';
import { DISC_SET_EFFECTS } from '../lib/data/discSetEffects';
import { mainStatLabel, SUBSTATS, substatLabel, SLOT_MAIN_STATS } from '../lib/defs';
import { SIGNATURE_ENGINE_BY_CHARACTER, engineFor, normalizeDisk } from '../lib/build';
import { getCharacterImage, getDiscSetImage } from '../lib/images';
import { engineIconUrl } from '../lib/data/engineImages';
import {
  buildWithSets,
  characterById,
  defaultGoals,
  defaultValid,
  draftBuild,
  draftBuild as newDraft,
  newId,
  normalizeAccount,
  presetFromBuild,
  statsForBuild,
  type Account,
  type AccountPreset,
} from '../lib/account';
import type { DiskState, MainStatId, PresetBuild, SubstatId } from '../lib/types';

const NUM = (v: number, digits = 0) => (Number.isFinite(v) ? v : 0).toLocaleString('ko-KR', { maximumFractionDigits: digits });

const BASE_ROWS: { label: string; key: 'hp' | 'atk' | 'def' | 'impact' | 'critRate' | 'critDmg' | 'penRate' | 'penFlat' | 'anomalyMastery' | 'anomalyProficiency' | 'energyRegen'; digits: number; suffix?: string }[] = [
  { label: 'HP', key: 'hp', digits: 0 },
  { label: '공격력', key: 'atk', digits: 0 },
  { label: '방어력', key: 'def', digits: 0 },
  { label: '충격력', key: 'impact', digits: 0 },
  { label: '치명타 확률', key: 'critRate', digits: 1, suffix: '%' },
  { label: '치명타 피해', key: 'critDmg', digits: 1, suffix: '%' },
  { label: '관통률', key: 'penRate', digits: 1, suffix: '%' },
  { label: '관통 수치', key: 'penFlat', digits: 0 },
  { label: '이상 장악력', key: 'anomalyMastery', digits: 0 },
  { label: '이상 마스터리', key: 'anomalyProficiency', digits: 0 },
  { label: '에너지 자동 회복', key: 'energyRegen', digits: 2 },
];

const FIXED_MAIN: Record<number, { id: MainStatId; label: string; value: number }> = {
  1: { id: 'hpFlat', label: 'HP', value: 2200 },
  2: { id: 'atkFlat', label: '공격력', value: 316 },
  3: { id: 'defFlat', label: '방어력', value: 184 },
};

export default function PresetTab({
  account,
  onChange,
}: {
  account: Account;
  onChange: (patch: Partial<Account>) => void;
}) {
  const [charOpen, setCharOpen] = useState(false);
  const [engineOpen, setEngineOpen] = useState(false);
  const [setOpen, setSetOpen] = useState<number | null>(null);
  const [ocrSlot, setOcrSlot] = useState<number | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [presetQuery, setPresetQuery] = useState('');
  const [presetChar, setPresetChar] = useState('전체');
  const [ocrContinuous, setOcrContinuous] = useState(false);
  const [copied, setCopied] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  const build = account.draft;
  const character = characterById(build.characterId);
  const engine = engineFor(build.engineId);
  const disks = useMemo(
    () => [1, 2, 3, 4, 5, 6].map((slot) => ({ ...normalizeDisk(build.disks?.[slot - 1], slot), level: 15 })),
    [build.disks],
  );
  const total = useMemo(() => statsForBuild(build), [build]);
  const presetForBase = useMemo(() => presetFromBuild(build), [build]);
  const sameCharacterPresets = account.presets.filter((p) => p.characterId === build.characterId);
  const presetCharacters = Array.from(new Set(account.presets.map((p) => p.characterId)));
  const visiblePresets = account.presets
    .filter((p) => {
      if (presetChar !== '전체' && p.characterId !== presetChar) return false;
      const q = presetQuery.trim().toLowerCase();
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || (characterById(p.characterId)?.name ?? '').toLowerCase().includes(q);
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const updateBuild = (patch: Partial<PresetBuild>) => onChange({ draft: { ...build, ...patch } });
  const updateDisk = (slot: number, disk: DiskState) =>
    onChange({
      draft: {
        ...build,
        disks: [1, 2, 3, 4, 5, 6].map((n) => (n === slot ? disk : normalizeDisk(build.disks?.[n - 1], n))),
      },
    });

  const pickCharacter = (id: string) => {
    const hasInput =
      build.engineId != null ||
      (build.disks ?? []).some((disk) => (disk?.substats?.length ?? 0) > 0 || disk?.setId != null);
    if (build.characterId !== id && hasInput) {
      const ok = window.confirm(
        '캐릭터를 바꾸면 지금 입력한 디스크와 옵션을 지우고 새로 시작합니다. 바꿀까요?',
      );
      if (!ok) return;
    }
    const next = newDraft(id);
    const recentCharacters = [id, ...account.recentCharacters.filter((c) => c !== id)].slice(0, 8);
    onChange({
      draft: next,
      valid: defaultValid(characterById(id)?.role),
      goals: defaultGoals(),
      activePresetId: null,
      recentCharacters,
    });
  };

  const loadPreset = (preset: AccountPreset) => {
    onChange({
      draft: preset.build,
      valid: preset.valid,
      goals: preset.goals,
      activePresetId: preset.id,
    });
  };

  const deletePreset = (preset: AccountPreset) => {
    if (!window.confirm(`'${preset.name}' 프리셋을 삭제할까요?`)) return;
    onChange({
      presets: account.presets.filter((p) => p.id !== preset.id),
      activePresetId: account.activePresetId === preset.id ? null : account.activePresetId,
    });
  };

  const writePreset = (mode: 'overwrite' | 'new') => {
    const now = Date.now();
    const effective = buildWithSets(build);
    const typedName = saveName.trim();
    if (mode === 'overwrite') {
      const target =
        account.presets.find((p) => p.id === account.activePresetId && p.characterId === build.characterId) ??
        [...sameCharacterPresets].sort((a, b) => b.updatedAt - a.updatedAt)[0];
      if (target) {
        onChange({
          presets: account.presets.map((p) =>
            p.id === target.id
              ? { ...p, name: typedName || p.name, build: effective, valid: account.valid, goals: account.goals, updatedAt: now }
              : p,
          ),
          activePresetId: target.id,
          draft: effective,
        });
        setSavedAt(now);
        setSaveOpen(false);
        return;
      }
    }
    const index = sameCharacterPresets.length + 1;
    const preset: AccountPreset = {
      id: newId('preset'),
      name: typedName || (index > 1 ? `${character?.name ?? '캐릭터'} ${index}` : character?.name ?? '캐릭터'),
      characterId: build.characterId ?? '',
      build: effective,
      valid: account.valid,
      goals: account.goals,
      createdAt: now,
      updatedAt: now,
    };
    onChange({ presets: [...account.presets, preset], activePresetId: preset.id, draft: effective });
    setSavedAt(now);
    setSaveOpen(false);
  };

  const requestSave = () => {
    setSaveName(character?.name ?? '');
    if (sameCharacterPresets.length === 0) {
      writePreset('new');
      return;
    }
    setSaveOpen(true);
  };

  const renamePreset = (preset: AccountPreset) => {
    const next = window.prompt('새 프리셋 이름', preset.name);
    if (next == null) return;
    const name = next.trim().slice(0, 40);
    if (!name) return;
    onChange({
      presets: account.presets.map((p) => (p.id === preset.id ? { ...p, name, updatedAt: Date.now() } : p)),
    });
  };

  const duplicatePreset = (preset: AccountPreset) => {
    const now = Date.now();
    const copy: AccountPreset = {
      ...preset,
      id: newId('preset'),
      name: `${preset.name} 복사`,
      createdAt: now,
      updatedAt: now,
    };
    onChange({ presets: [...account.presets, copy] });
  };

  const exportBackup = () => {
    const data = JSON.stringify(
      {
        app: 'diski',
        version: 2,
        exportedAt: new Date().toISOString(),
        draft: account.draft,
        valid: account.valid,
        goals: account.goals,
        presets: account.presets,
        myDisks: account.myDisks,
        validBundles: account.validBundles,
        recentCharacters: account.recentCharacters,
      },
      null,
      2,
    );
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diski-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const next = normalizeAccount(JSON.parse(text));
      const ok = window.confirm(
        `이 파일의 프리셋 ${next.presets.length}개, 마이 디스크 ${next.myDisks.length}개로 바꿀까요? 기기에 저장된 내용은 덮어씁니다.`,
      );
      if (!ok) return;
      onChange({
        draft: next.draft,
        valid: next.valid,
        goals: next.goals,
        presets: next.presets,
        myDisks: next.myDisks,
        validBundles: next.validBundles,
        recentCharacters: next.recentCharacters,
        activePresetId: null,
      });
      setSavedAt(Date.now());
    } catch (e) {
      window.alert(`파일을 읽지 못했습니다: ${(e as Error).message}`);
    }
  };

  const copyStats = async () => {
    const lines = [`${character?.name ?? '캐릭터'}${engine ? ` · ${engine.name}` : ''}`, `Lv.60 · 코어 F · 디스크 +15`];
    for (const row of BASE_ROWS) {
      const now = (total.base[row.key] as number) ?? 0;
      lines.push(`${row.label} ${NUM(now, row.digits)}${row.suffix ?? ''}`);
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.alert('복사하지 못했습니다. 브라우저가 클립보드를 막았습니다.');
    }
  };

  const charImage = character ? getCharacterImage(character.id) : undefined;
  const engineImage = build.engineId ? engineIconUrl(build.engineId) : undefined;

  return (
    <div className="stack">
      <Card title="프리셋 안내" subtitle="이 화면은 내 계정 상태를 그대로 적는 곳입니다.">
        <div className="stack" style={{ gap: 8 }}>
          <p style={{ margin: 0 }}>
            현재 이용자분의 젠레스 존 제로 계정에서 이용자분이 선택하시는 캐릭터의 정보를 입력하면, 그 캐릭터의
            전체 스펙을 계산해 불러옵니다.
          </p>
          <p style={{ margin: 0 }}>그 스펙을 기준으로 아래 일을 할 수 있습니다.</p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>캐릭터의 현재 총스탯과 기초값을 비교합니다.</li>
            <li>계산기에서 디스크 명중 목표를 세우고, 목표에 닿았는지 확인합니다.</li>
            <li>카메라나 화면 공유로 디스크를 읽어, 1~6번 디스크 정보를 바로 채웁니다.</li>
            <li>디스크를 바꿔 끼웠을 때의 데미지를 비교해 더 좋은 쪽을 추천합니다.</li>
          </ul>
          <div className="hint-box">
            <b>고정값</b>
            <div className="small" style={{ marginTop: 4 }}>
              캐릭터 레벨 60 · 코어 스킬 F · 디스크 강화 +15 · 1~3번 주옵션 고정. 이 값은 바꿀 수 없습니다.
            </div>
          </div>
          <div className="hint-box">
            <b>HoYoLab에서 디스크 보기</b>
            <ol className="small" style={{ margin: '4px 0 0', paddingLeft: 18 }}>
              <li>HoYoLab에서 젠레스 존 제로 계정으로 로그인합니다.</li>
              <li>계정 정보에 들어가 캐릭터를 누릅니다.</li>
              <li>아래로 내리면 장착한 디스크 6개가 모두 보입니다.</li>
              <li>그 화면을 캡처하거나 화면 공유로 읽어 옵니다.</li>
            </ol>
          </div>
        </div>
      </Card>

      <Card
        title="캐릭터 · 엔진"
        subtitle={`${character?.name ?? '캐릭터 미선택'} · ${engine?.name ?? '엔진 없음'}`}
        right={
          <div className="row">
            <Button size="sm" onClick={requestSave} disabled={!build.characterId}>
              프리셋 저장
            </Button>
          </div>
        }
      >
        <div className="stack">
          <div className="grid grid-2">
            <div className="pick-card">
              <button type="button" className="pick-thumb" onClick={() => setCharOpen(true)} aria-label="캐릭터 선택">
                {charImage ? <img src={charImage} alt="" /> : <span>?</span>}
              </button>
              <div style={{ flex: 1 }}>
                <div className="small muted">캐릭터</div>
                <b>{character?.name ?? '선택하세요'}</b>
                <div className="chip-row" style={{ marginTop: 6 }}>
                  {character ? <span className="chip tiny">{character.role}</span> : null}
                  {character ? <span className="chip tiny">{character.element}</span> : null}
                  <span className="chip tiny">Lv.60 고정</span>
                </div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setCharOpen(true)}>
                변경
              </Button>
            </div>

            <div className="pick-card">
              <button type="button" className="pick-thumb" onClick={() => setEngineOpen(true)} aria-label="엔진 선택">
                {engineImage ? <img src={engineImage} alt="" /> : <span>?</span>}
              </button>
              <div style={{ flex: 1 }}>
                <div className="small muted">W-엔진</div>
                <b>{engine?.name ?? '엔진 없음'}</b>
                <div className="chip-row" style={{ marginTop: 6 }}>
                  {engine ? <span className="chip tiny">기본 공격력 {engine.baseAtk}</span> : null}
                  <span className="chip tiny">Lv.60 고정</span>
                </div>
              </div>
              <div className="row">
                <Button size="sm" variant="ghost" onClick={() => setEngineOpen(true)}>
                  변경
                </Button>
                <Button size="sm" variant="ghost" onClick={() => updateBuild({ engineId: null })} disabled={!build.engineId}>
                  없음
                </Button>
              </div>
            </div>
          </div>

          <div className="grid grid-2">
            <Field label={`캐릭터 돌파 ${build.mindscape ?? 0}돌`} hint="0돌(명함)부터 6돌까지. 확인된 돌파 효과만 반영합니다.">
              <input
                type="range"
                min={0}
                max={6}
                step={1}
                value={build.mindscape ?? 0}
                aria-label="캐릭터 돌파"
                onChange={(e) => updateBuild({ mindscape: Number(e.target.value) })}
              />
            </Field>
            <Field label={`엔진 재련 ${build.engineRank ?? 1}재`} hint="이 게임의 엔진 재련은 1~5재입니다.">
              <input
                type="range"
                min={1}
                max={5}
                step={1}
                value={build.engineRank ?? 1}
                aria-label="엔진 재련"
                onChange={(e) => updateBuild({ engineRank: Number(e.target.value) })}
              />
            </Field>
          </div>

          <div className="grid grid-2">
            <Field label="코어 스킬" hint="F는 6단계입니다. 고정값이라 바꿀 수 없습니다.">
              <div className="readonly-value">F (6단계 고정)</div>
            </Field>
            <Field label="추가 능력" hint="조건부 추가 능력은 발동 상태로 계산합니다.">
              <div className="readonly-value">발동 (고정)</div>
            </Field>
          </div>
        </div>
      </Card>

      <Card
        title="현재 총스탯"
        subtitle="입력값으로 계산한 값입니다."
        right={
          <div className="row">
            <Chip tone="ok">계산값</Chip>
            <Button size="sm" variant="ghost" onClick={() => void copyStats()}>
              {copied ? '복사됨' : '스탯 복사'}
            </Button>
          </div>
        }
      >
        <div className="stat-grid">
          <Stat label="HP" value={NUM(total.base.hp)} />
          <Stat label="공격력" value={NUM(total.base.atk)} />
          <Stat label="방어력" value={NUM(total.base.def)} />
          <Stat label="충격력" value={NUM(total.base.impact)} />
          <Stat label="치명타 확률" value={`${NUM(total.base.critRate, 1)}%`} />
          <Stat label="치명타 피해" value={`${NUM(total.base.critDmg, 1)}%`} />
          <Stat label="관통률" value={`${NUM(total.base.penRate, 1)}%`} />
          <Stat label="에너지 회복" value={NUM(total.base.energyRegen, 2)} />
        </div>
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table className="table">
            <thead>
              <tr>
                <th>스탯</th>
                <th className="num">기초</th>
                <th className="num">현재</th>
                <th className="num">증가</th>
              </tr>
            </thead>
            <tbody>
              {BASE_ROWS.map((row) => {
                const base = presetForBase.base[row.key] ?? 0;
                const now = (total.base[row.key] as number) ?? 0;
                const diff = now - base;
                return (
                  <tr key={row.key}>
                    <td>{row.label}</td>
                    <td className="num">{NUM(base, row.digits)}{row.suffix}</td>
                    <td className="num"><b>{NUM(now, row.digits)}{row.suffix}</b></td>
                    <td className="num">{diff > 0 ? '+' : ''}{NUM(diff, row.digits)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="field-hint" style={{ marginTop: 8 }}>
          퍼센트 증가는 언제나 캐릭터 기본 스탯을 기준으로 계산합니다. 중간 계산은 자르지 않고 마지막 표시에서만
          정리합니다.
        </p>
      </Card>

      <Card
        title="디스크 6개"
        subtitle="세트는 디스크마다 고릅니다. 1~3번 주옵션과 강화 +15는 고정입니다."
      >
        <div className="disk-grid">
          {disks.map((disk) => {
            const fixed = FIXED_MAIN[disk.slot];
            const setId = disk.setId;
            const setEffect = DISC_SET_EFFECTS.find((s) => s.id === setId);
            const setImage = setEffect ? getDiscSetImage(setEffect.name) : undefined;
            const used = new Set<string>([disk.mainStat, ...disk.substats.map((s) => s.id)]);
            const canAdd = disk.substats.length < 4 && SUBSTATS.some((s) => !used.has(s.id));
            return (
              <div className="disk-card" key={disk.slot}>
                <div className="row-between">
                  <strong>{disk.slot}번 디스크</strong>
                  <span className="chip tiny">+15 고정</span>
                </div>

                <div className="pick-card" style={{ padding: 6 }}>
                  <div className="pick-thumb small-thumb">
                    {setImage ? <img src={setImage} alt="" /> : <span>?</span>}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="small muted">세트</div>
                    <div className="small" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {setEffect?.name ?? '세트 없음'}
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => setSetOpen(disk.slot)}>
                    선택
                  </Button>
                </div>

                <Field label="주옵션">
                  {fixed ? (
                    <div className="readonly-value">
                      {fixed.label} {NUM(fixed.value)} (고정)
                    </div>
                  ) : (
                    <select
                      className="select"
                      value={disk.mainStat}
                      aria-label={`${disk.slot}번 주옵션`}
                      onChange={(e) => updateDisk(disk.slot, normalizeDisk({ ...disk, mainStat: e.target.value as MainStatId }, disk.slot))}
                    >
                      {SLOT_MAIN_STATS[disk.slot].map((id) => (
                        <option key={id} value={id}>
                          {mainStatLabel(id)}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>

                <div className="row-between">
                  <strong className="small">부옵션</strong>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={!canAdd}
                    onClick={() => {
                      const next = SUBSTATS.find((s) => !used.has(s.id));
                      if (!next) return;
                      updateDisk(
                        disk.slot,
                        normalizeDisk({ ...disk, substats: [...disk.substats, { id: next.id, rolls: 0 }] }, disk.slot),
                      );
                    }}
                  >
                    + 추가
                  </Button>
                </div>

                {disk.substats.length === 0 ? (
                  <p className="field-hint">부옵션이 없으면 + 추가를 누르세요.</p>
                ) : (
                  <div className="stack" style={{ gap: 6 }}>
                    {disk.substats.map((sub, index) => (
                      <div className="disk-sub-row" key={`${sub.id}-${index}`}>
                        <select
                          className="select"
                          value={sub.id}
                          aria-label={`${disk.slot}번 ${index + 1}번째 부옵션`}
                          onChange={(e) =>
                            updateDisk(
                              disk.slot,
                              normalizeDisk(
                                {
                                  ...disk,
                                  substats: disk.substats.map((s, i) => (i === index ? { ...s, id: e.target.value as SubstatId } : s)),
                                },
                                disk.slot,
                              ),
                            )
                          }
                        >
                          {SUBSTATS.filter((s) => s.id === sub.id || (!used.has(s.id) && s.id !== disk.mainStat)).map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                        <Stepper
                          ariaLabel={`${substatLabel(sub.id)} 강화 횟수`}
                          value={sub.rolls}
                          min={0}
                          max={5}
                          onChange={(rolls) =>
                            updateDisk(disk.slot, {
                              ...disk,
                              substats: disk.substats.map((s, i) => (i === index ? { ...s, rolls } : s)),
                            })
                          }
                        />
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`${disk.slot}번 ${index + 1}번째 부옵션 삭제`}
                          onClick={() => updateDisk(disk.slot, { ...disk, substats: disk.substats.filter((_, i) => i !== index) })}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="row" style={{ marginTop: 4 }}>
                  <Button size="sm" variant="ghost" onClick={() => setOcrSlot(disk.slot)}>
                    OCR로 가져오기
                  </Button>
                  <span className="small muted">부옵션 {disk.substats.length}줄</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="chip-row" style={{ marginTop: 12 }}>
          {Object.entries(buildWithSets(build).set4Id ? { 4: buildWithSets(build).set4Id } : {}).map(([k, v]) => (
            <span className="chip chip-ok" key={`set4-${k}`}>
              4세트 · {DISC_SET_EFFECTS.find((s) => s.id === v)?.name ?? v}
            </span>
          ))}
          {buildWithSets(build).set2Id ? (
            <span className="chip chip-ok">
              2세트 · {DISC_SET_EFFECTS.find((s) => s.id === buildWithSets(build).set2Id)?.name ?? ''}
            </span>
          ) : null}
        </div>
      </Card>

      <Card title="저장된 프리셋" subtitle={`${account.presets.length}개 · 같은 캐릭터는 여러 개를 저장할 수 있습니다.`}>
        {account.presets.length > 0 ? (
          <div className="grid grid-2" style={{ marginBottom: 10 }}>
            <Field label="프리셋 검색">
              <input
                className="input"
                value={presetQuery}
                onChange={(e) => setPresetQuery(e.target.value)}
                placeholder="이름으로 찾기"
                aria-label="프리셋 검색"
              />
            </Field>
            <Field label="캐릭터">
              <select
                className="select"
                value={presetChar}
                onChange={(e) => setPresetChar(e.target.value)}
                aria-label="프리셋 캐릭터 필터"
              >
                <option value="전체">전체</option>
                {presetCharacters.map((id) => (
                  <option key={id} value={id}>
                    {characterById(id)?.name ?? id}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        ) : null}
        {account.presets.length === 0 ? (
          <p className="field-hint">아직 저장한 프리셋이 없습니다. 위의 '프리셋 저장'을 누르세요.</p>
        ) : visiblePresets.length === 0 ? (
          <p className="field-hint">조건에 맞는 프리셋이 없습니다.</p>
        ) : (
          <div className="stack">
            {visiblePresets
              .map((preset) => {
                const c = characterById(preset.characterId);
                const image = c ? getCharacterImage(c.id) : undefined;
                return (
                  <div className="list-item" key={preset.id}>
                    <div className="row" style={{ width: '100%' }}>
                      <div className="pick-thumb small-thumb">{image ? <img src={image} alt="" /> : <span>?</span>}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="row-between">
                          <b>{preset.name}</b>
                          {account.activePresetId === preset.id ? <Chip tone="ok">편집 중</Chip> : null}
                        </div>
                        <div className="small muted">
                          마지막 수정 {new Date(preset.updatedAt).toLocaleString('ko-KR')}
                        </div>
                      </div>
                      <Button size="sm" variant="ghost" onClick={() => loadPreset(preset)}>
                        불러오기
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => duplicatePreset(preset)}>
                        복제
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => renamePreset(preset)}>
                        이름
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => deletePreset(preset)}>
                        삭제
                      </Button>
                    </div>
                  </div>
                );
              })}
          </div>
        )}
        <div className="row" style={{ marginTop: 10 }}>
          <Button size="sm" variant="ghost" onClick={exportBackup}>
            파일로 내보내기
          </Button>
          <Button size="sm" variant="ghost" onClick={() => importRef.current?.click()}>
            파일에서 가져오기
          </Button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={(e) => {
              void importBackup(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
        {savedAt ? <p className="field-hint">저장됨 · {new Date(savedAt).toLocaleTimeString('ko-KR')}</p> : null}
      </Card>

      <CharacterCatalogPicker
        open={charOpen}
        onClose={() => setCharOpen(false)}
        onPick={(entry) => pickCharacter(entry.id)}
        recentIds={account.recentCharacters}
      />
      <EngineCatalogPicker
        open={engineOpen}
        onClose={() => setEngineOpen(false)}
        onPick={(picked) => updateBuild({ engineId: picked.id })}
        signatureEngineId={build.characterId ? SIGNATURE_ENGINE_BY_CHARACTER[build.characterId] : undefined}
      />
      <SetCatalogPicker
        open={setOpen != null}
        onClose={() => setSetOpen(null)}
        onPick={(entry) => {
          if (setOpen == null) return;
          const disk = disks.find((d) => d.slot === setOpen);
          if (!disk) return;
          updateDisk(setOpen, normalizeDisk({ ...disk, setId: entry.id }, setOpen));
        }}
      />
      <DiskOcrDialog
        open={ocrSlot != null}
        slot={ocrSlot ?? 1}
        continuous={ocrContinuous}
        onContinuousChange={setOcrContinuous}
        onAdvance={() => setOcrSlot((cur) => (cur != null && cur < 6 ? cur + 1 : null))}
        onClose={() => setOcrSlot(null)}
        onApply={(disk) => updateDisk(disk.slot, disk)}
        onSaveMyDisk={(disk, extra) =>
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
          })
        }
      />

      <Modal
        open={saveOpen}
        title="프리셋 저장"
        onClose={() => setSaveOpen(false)}
        footer={
          <div className="row" style={{ marginLeft: 'auto' }}>
            <Button variant="ghost" onClick={() => setSaveOpen(false)}>
              취소
            </Button>
          </div>
        }
      >
        <div className="stack">
          <Field label="프리셋 이름" hint="비우면 캐릭터 이름을 씁니다. 직접 입력할 수 있습니다.">
            <div className="row">
              <input
                className="input"
                value={saveName}
                maxLength={40}
                placeholder={character?.name ?? '프리셋 이름'}
                onChange={(e) => setSaveName(e.target.value)}
                aria-label="프리셋 이름"
              />
              <Button size="sm" variant="ghost" onClick={() => setSaveName(character?.name ?? '')}>
                캐릭터 이름
              </Button>
            </div>
          </Field>
          <p style={{ margin: 0 }}>
            {character?.name ?? '이 캐릭터'} 프리셋이 이미 {sameCharacterPresets.length}개 있습니다. 어떻게 저장할까요?
          </p>
          <p className="field-hint" style={{ margin: 0 }}>
            덮어쓰기는 가장 최근에 수정한 같은 캐릭터 프리셋(또는 지금 편집 중인 프리셋)을 바꿉니다. 새로 만들기는
            이름 뒤에 번호를 붙입니다.
          </p>
          <div className="row">
            <Button onClick={() => writePreset('overwrite')}>덮어쓰기</Button>
            <Button variant="ghost" onClick={() => writePreset('new')}>
              새로 만들기
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
