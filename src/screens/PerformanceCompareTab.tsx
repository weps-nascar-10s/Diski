import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Chip, Field } from '../components/ui';
import EfficiencyTable from '../components/EfficiencyTable';
import DamageSteps from '../components/DamageSteps';
import SkillContributionCard from '../components/SkillContributionCard';
import BuildOptimizerCard from '../components/BuildOptimizerCard';
import { DISC_SET_EFFECTS } from '../lib/data/discSetEffects';
import { mainStatLabel, substatLabel } from '../lib/defs';
import { normalizeDisk } from '../lib/build';
import { buildWithSets, characterById, statsForBuild, type Account, type AccountPreset } from '../lib/account';
import { substatCountIssue } from '../lib/recognition';
import { ASSAULT_DEFENSES, NANOKA_ASSAULT_BOSSES } from '../lib/data/assaultBosses';
import {
  DEALER_ROLES,
  damageForBuild,
  diskSignature,
  isDealerRole,
  myDiskState,
  replacePresetDisk,
  roleOfPreset,
} from '../lib/diskCompare';
import { useToast } from '../lib/toast';
import type { DiskState, PresetBuild, SubstatId } from '../lib/types';

const NUM = (v: number, digits = 0) =>
  Number.isFinite(v) ? v.toLocaleString('ko-KR', { maximumFractionDigits: digits }) : '0';

type StatKey =
  | 'hp'
  | 'atk'
  | 'def'
  | 'impact'
  | 'critRate'
  | 'critDmg'
  | 'penRate'
  | 'penFlat'
  | 'anomalyMastery'
  | 'anomalyProficiency'
  | 'energyRegen';

const DIFF_ROWS: { key: StatKey; label: string; digits: number; suffix?: string }[] = [
  { key: 'hp', label: 'HP', digits: 0 },
  { key: 'atk', label: '공격력', digits: 0 },
  { key: 'def', label: '방어력', digits: 0 },
  { key: 'impact', label: '충격력', digits: 0 },
  { key: 'critRate', label: '치명타 확률', digits: 1, suffix: '%' },
  { key: 'critDmg', label: '치명타 피해', digits: 1, suffix: '%' },
  { key: 'penRate', label: '관통률', digits: 1, suffix: '%' },
  { key: 'penFlat', label: '관통 수치', digits: 0 },
  { key: 'anomalyMastery', label: '이상 장악력', digits: 0 },
  { key: 'anomalyProficiency', label: '이상 마스터리', digits: 0 },
  { key: 'energyRegen', label: '에너지 회복', digits: 2 },
];

export interface CompareViewState {
  presetId: string;
  slot: number;
  replacementId: string;
  enemyDef: number;
}

interface PresetOption {
  id: string;
  name: string;
  characterName: string;
  role: string;
  build: PresetBuild;
  valid: SubstatId[];
}

const roleOrder = (role: string) => {
  const index = (DEALER_ROLES as readonly string[]).indexOf(role);
  return index < 0 ? DEALER_ROLES.length : index;
};

function presetOptions(account: Account): PresetOption[] {
  const options: PresetOption[] = [];
  const draftRole = roleOfPreset(account.draft);
  const draftCharacter = characterById(account.draft.characterId);
  if (isDealerRole(draftRole) && draftCharacter) {
    options.push({
      id: '__draft__',
      name: '현재 편집 중',
      characterName: draftCharacter.name,
      role: draftRole,
      build: account.draft,
      valid: account.valid,
    });
  }
  for (const preset of account.presets as AccountPreset[]) {
    const character = characterById(preset.characterId);
    const role = character?.role;
    if (!character || !isDealerRole(role)) continue;
    options.push({
      id: preset.id,
      name: preset.name,
      characterName: character.name,
      role,
      build: preset.build,
      valid: preset.valid,
    });
  }
  return options.sort((a, b) => roleOrder(a.role) - roleOrder(b.role) || a.characterName.localeCompare(b.characterName, 'ko'));
}

function diskDescription(disk: DiskState | null): string {
  if (!disk) return '디스크 없음';
  const set = DISC_SET_EFFECTS.find((s) => s.id === disk.setId)?.name ?? '세트 없음';
  const subs = disk.substats.length
    ? disk.substats.map((s) => `${substatLabel(s.id)} ${s.rolls}`).join(' · ')
    : '부옵션 없음';
  return `${set} · +${disk.level} · ${mainStatLabel(disk.mainStat)} · ${subs}`;
}

function winnerLabel(kind: 'A' | 'B' | 'same'): string {
  if (kind === 'same') return '=';
  return kind;
}

export default function PerformanceCompareTab({
  account,
  initialDiskId,
  initialState,
  onStateChange,
  onApplyBuild,
}: {
  account: Account;
  initialDiskId?: string | null;
  initialState?: CompareViewState | null;
  onStateChange?: (state: CompareViewState) => void;
  onApplyBuild?: (presetId: string, nextBuild: PresetBuild, label: string) => void;
}) {
  const options = useMemo(() => presetOptions(account), [account]);
  const [presetId, setPresetId] = useState<string>(initialState?.presetId ?? '__draft__');
  const [slot, setSlot] = useState(initialState?.slot ?? 4);
  const [replacementId, setReplacementId] = useState(initialState?.replacementId ?? '');
  const [enemyDef, setEnemyDef] = useState(initialState?.enemyDef ?? 952.8);
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  const [multiMode, setMultiMode] = useState(false);
  const [multiRepl, setMultiRepl] = useState<Record<number, string>>({});

  const selected = options.find((option) => option.id === presetId) ?? options[0] ?? null;
  const candidates = useMemo(
    () => account.myDisks.filter((disk) => disk.slot === slot).sort((a, b) => b.createdAt - a.createdAt),
    [account.myDisks, slot],
  );
  const replacement = candidates.find((disk) => disk.id === replacementId) ?? null;

  useEffect(() => {
    if (options.length > 0 && !options.some((option) => option.id === presetId)) {
      setPresetId(options[0].id);
    }
  }, [options, presetId]);

  useEffect(() => {
    onStateChange?.({ presetId, slot, replacementId, enemyDef });
  }, [presetId, slot, replacementId, enemyDef, onStateChange]);

  useEffect(() => {
    if (!initialDiskId) return;
    const disk = account.myDisks.find((item) => item.id === initialDiskId);
    if (!disk) return;
    setSlot(disk.slot);
    setReplacementId(disk.id);
  }, [initialDiskId, account.myDisks]);

  useEffect(() => {
    if (candidates.length > 0 && !candidates.some((disk) => disk.id === replacementId)) {
      setReplacementId(candidates[0].id);
    }
    if (candidates.length === 0 && replacementId) {
      setReplacementId('');
    }
  }, [candidates, replacementId]);

  const build = useMemo(() => (selected ? buildWithSets(selected.build) : null), [selected]);
  const character = selected ? characterById(selected.build.characterId) : null;
  const role = selected ? roleOfPreset(selected.build) : undefined;
  const baseDisk = build ? normalizeDisk(build.disks?.[slot - 1], slot) : null;
  const replacementIssue = replacement
    ? substatCountIssue(replacement.level, replacement.substats.length)
    : null;
  const newBuild = useMemo(
    () =>
      build && replacement && !replacementIssue
        ? replacePresetDisk(build, myDiskState(replacement))
        : null,
    [build, replacement, replacementIssue],
  );
  const newDisk = newBuild ? normalizeDisk(newBuild.disks?.[slot - 1], slot) : null;
  const multiNewBuild = useMemo(() => {
    if (!multiMode || !build) return null;
    let nb = build;
    let any = false;
    for (let s = 1; s <= 6; s++) {
      const id = multiRepl[s];
      if (!id) continue;
      const disk = account.myDisks.find((d) => d.id === id);
      if (!disk || disk.slot !== s) continue;
      if (substatCountIssue(disk.level, disk.substats.length)) continue;
      nb = replacePresetDisk(nb, myDiskState(disk));
      any = true;
    }
    return any ? nb : build;
  }, [multiMode, build, multiRepl, account.myDisks]);
  const activeNewBuild = multiMode ? (build ? (multiNewBuild ?? build) : null) : newBuild;
  const baseDamage = useMemo(
    () => (build ? damageForBuild(build, role, enemyDef) : null),
    [build, role, enemyDef],
  );
  const newDamage = useMemo(
    () => (activeNewBuild ? damageForBuild(activeNewBuild, role, enemyDef) : null),
    [activeNewBuild, role, enemyDef],
  );
  const sameDisk = !multiMode && baseDisk && newDisk ? diskSignature(baseDisk) === diskSignature(newDisk) : false;
  const diffPct =
    baseDamage && newDamage && baseDamage.raw > 0
      ? ((newDamage.raw - baseDamage.raw) / baseDamage.raw) * 100
      : 0;
  const winner: 'A' | 'B' | 'same' =
    !baseDamage || !newDamage
      ? 'same'
      : sameDisk
        ? 'same'
        : newDamage.raw >= baseDamage.raw
          ? 'B'
          : 'A';
  const statsA = useMemo(() => (build ? statsForBuild(build).base : null), [build]);
  const statsB = useMemo(
    () => (activeNewBuild ? statsForBuild(activeNewBuild).base : null),
    [activeNewBuild],
  );

  const copyResult = async () => {
    if (!selected || !character || !role || !baseDamage || !newDamage || !statsA || !statsB) return;
    if (!multiMode && (!baseDisk || !newDisk)) return;
    const lines = [
      'Diski 디스크 비교',
      `프리셋: [${role}] ${character.name} · ${selected.name}`,
      `적 방어력: ${enemyDef}`,
      `A 원본 ${slot}번: ${diskDescription(baseDisk)}`,
      `A ${baseDamage.label}: ${NUM(baseDamage.damage)}`,
      `B 마이 ${slot}번: ${diskDescription(newDisk)}`,
      `B ${newDamage.label}: ${NUM(newDamage.damage)}`,
      winner === 'same'
        ? '결과: = (같은 디스크)'
        : `결과: ${winner} 우세 (${diffPct > 0 ? '+' : ''}${diffPct.toFixed(2)}%)`,
      '',
      '실제 전투 스탯',
      ...DIFF_ROWS.map((row) => {
        const a = statsA[row.key] ?? 0;
        const b = statsB[row.key] ?? 0;
        const diff = b - a;
        return `${row.label}: A ${NUM(a, row.digits)}${row.suffix ?? ''} / B ${NUM(b, row.digits)}${
          row.suffix ?? ''
        } / 차이 ${diff > 0 ? '+' : ''}${NUM(diff, row.digits)}${row.suffix ?? ''}`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.show('복사하지 못했습니다. 브라우저가 클립보드를 막았습니다.', 'error');
    }
  };

  return (
    <div className="stack">
      <Card
        title="디스크 비교"
        subtitle="프리셋의 디스크 하나를 바꿔 피해를 비교합니다."
      >
        {options.length === 0 ? (
          <div className="stack">
            <p className="field-hint" style={{ margin: 0 }}>
              비교할 딜러 프리셋이 없습니다. 프리셋 탭에서 캐릭터를 고르고 저장하세요. 딜러는 단조·강공·명파·이상입니다.
            </p>
            <div className="chip-row">
              {DEALER_ROLES.map((roleName) => (
                <Chip key={roleName}>{roleName}</Chip>
              ))}
            </div>
          </div>
        ) : (
          <div className="stack">
            <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
              <Button
                size="sm"
                variant={multiMode ? 'primary' : 'ghost'}
                onClick={() => setMultiMode((v) => !v)}
              >
                {multiMode ? '여러 개 바꾸기 모드 (켜짐)' : '디스크 여러 개 바꿔서 비교하기'}
              </Button>
              <span className="field-hint" style={{ margin: 0, alignSelf: 'center' }}>
                여러 슬롯을 한 번에 바꿔 비교합니다. 고르지 않은 슬롯은 원본 그대로 둡니다.
              </span>
            </div>

            {!multiMode ? (
              <>
            <div className="grid grid-2">
              <Field label="비교할 프리셋" hint="비교할 캐릭터를 고르세요.">
                <select className="select" value={selected?.id ?? ''} onChange={(e) => setPresetId(e.target.value)}>
                  {options.map((option) => (
                    <option key={option.id} value={option.id}>
                      [{option.role}] {option.characterName} · {option.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="바꿀 디스크 번호" hint="같은 번호만 고를 수 있습니다.">
                <select className="select" value={slot} onChange={(e) => setSlot(Number(e.target.value))}>
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n}번
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="grid grid-2">
              <Field label="교체할 마이 디스크" hint="바꿀 디스크를 고르세요.">
                {candidates.length > 0 ? (
                  <select className="select" value={replacement?.id ?? ''} onChange={(e) => setReplacementId(e.target.value)}>
                    {candidates.map((disk) => (
                      <option key={disk.id} value={disk.id}>
                        {disk.name ?? `${disk.slot}번 디스크`} · {mainStatLabel(disk.mainStat)} · +{disk.level}
                        {substatCountIssue(disk.level, disk.substats.length) ? ' · 부옵션 확인 필요' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="readonly-value">이 번호의 마이 디스크가 없습니다.</div>
                )}
              </Field>
              <Field label="적 방어력" hint="기본 952.8">
                <select className="select" value={enemyDef} onChange={(e) => setEnemyDef(Number(e.target.value))}>
                  {ASSAULT_DEFENSES.map((def) => (
                    <option key={def} value={def}>
                      {def}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            {character && role ? (
              <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                <Chip tone="ok">{role}</Chip>
                <span className="small muted">
                  {character.name} · {selected?.name} · 적 방어력 {enemyDef}
                </span>
              </div>
            ) : null}

            {replacementIssue ? (
              <div className="warn-box" role="alert">
                <b>{replacementIssue}</b>
                <div className="small" style={{ marginTop: 4 }}>
                  부옵션 4개인 디스크를 고르거나, 마이 디스크 탭에서 다시 읽어 주세요.
                </div>
              </div>
            ) : null}

            {!replacement || replacementIssue ? (
              <div className="warn-box">
                <b>{replacement ? '이 마이 디스크로는 비교할 수 없습니다.' : '비교할 마이 디스크가 없습니다.'}</b>
                <div className="small" style={{ marginTop: 4 }}>
                  마이 디스크 탭에서 {slot}번 디스크를 읽어 저장한 뒤 다시 고르세요.
                </div>
              </div>
            ) : baseDamage && newDamage && statsA && statsB && baseDisk && newDisk ? (
              <>
                <div className="grid grid-2">
                  <div className="hint-box">
                    <div className="row-between">
                      <b>A · 원본 프리셋 {slot}번</b>
                      <Chip>{winner === 'A' ? '우세' : winner === 'B' ? '열세' : '='}</Chip>
                    </div>
                    <div className="small" style={{ marginTop: 4 }}>
                      {baseDamage.label}: <b>{NUM(baseDamage.damage)}</b>
                    </div>
                    <div className="field-hint">{diskDescription(baseDisk)}</div>
                  </div>
                  <div className="hint-box">
                    <div className="row-between">
                      <b>B · 마이 디스크 {slot}번</b>
                      <Chip tone={winner === 'B' ? 'ok' : undefined}>
                        {winner === 'B' ? '우세' : winner === 'A' ? '열세' : '='}
                      </Chip>
                    </div>
                    <div className="small" style={{ marginTop: 4 }}>
                      {newDamage.label}: <b>{NUM(newDamage.damage)}</b>
                    </div>
                    <div className="field-hint">{diskDescription(newDisk)}</div>
                  </div>
                </div>

                <div className={`banner ${winner === 'B' ? 'ok' : ''}`}>
                  <span aria-hidden="true">{winnerLabel(winner)}</span>
                  <div>
                    {winner === 'same' ? (
                      <>
                        <b>두 디스크의 실제 스탯과 피해가 같습니다.</b>{' '}
                        주옵션·부옵션·강화 횟수가 같아 교체 효과가 없습니다.
                      </>
                    ) : (
                      <>
                        <b>{winner === 'B' ? 'B 마이 디스크' : 'A 원본 디스크'}가 우세합니다.</b>{' '}
                        강습전 피해 지수(상대적 피해량) 차이는 {diffPct > 0 ? '+' : ''}
                        {diffPct.toFixed(2)}%입니다. 강습전 점수 자체의 차이가 아니라, 같은 조건에서 디스크 교체로 인한 피해량 차이입니다.
                      </>
                    )}
                  </div>
                </div>
                <div className="row" style={{ justifyContent: 'flex-end' }}>
                  <Button size="sm" variant="ghost" onClick={() => void copyResult()}>
                    {copied ? '복사됨' : '결과 복사'}
                  </Button>
                </div>

                <div className="grid grid-2">
                  <div className="hint-box">
                    <b>A 원본</b>
                    <div className="field-hint">{diskDescription(baseDisk)}</div>
                  </div>
                  <div className="hint-box">
                    <b>B 교체 후</b>
                    <div className="field-hint">{diskDescription(newDisk)}</div>
                  </div>
                </div>

                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>실제 전투 스탯</th>
                        <th className="num">A 원본</th>
                        <th className="num">B 교체</th>
                        <th className="num">차이</th>
                      </tr>
                    </thead>
                    <tbody>
                      {DIFF_ROWS.map((row) => {
                        const a = statsA[row.key] ?? 0;
                        const b = statsB[row.key] ?? 0;
                        const diff = b - a;
                        return (
                          <tr key={row.key}>
                            <td>{row.label}</td>
                            <td className="num">
                              {NUM(a, row.digits)}
                              {row.suffix}
                            </td>
                            <td className="num">
                              {NUM(b, row.digits)}
                              {row.suffix}
                            </td>
                            <td className="num">
                              {diff > 0 ? '+' : ''}
                              {NUM(diff, row.digits)}
                              {row.suffix}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <DamageSteps base={baseDamage.result} next={newDamage.result} nextLabel="B 교체 후" />
                <p className="field-hint" style={{ margin: 0 }}>
                  피해 지수는 기존 강습전 계산기와 같은 공식에 프리셋의 현재 전투 스탯을 넣고, 스킬 계수·파티 버프는
                  양쪽에 같은 값으로 둔 상대값입니다. 그래서 두 값의 차이는 디스크 교체 효과만 반영합니다.
                </p>
              </>
            ) : (
              <div className="warn-box">
                <b>이 조합의 피해를 계산하지 못했습니다.</b>
                <div className="small" style={{ marginTop: 4 }}>
                  프리셋의 캐릭터·디스크 값과 교체 디스크를 확인하세요.
                </div>
              </div>
            )}
              </>
            ) : null}
            {multiMode ? (
              <div className="stack">
                <div className="grid grid-2">
                  <Field label="비교할 프리셋" hint="비교할 캐릭터를 고르세요.">
                    <select className="select" value={selected?.id ?? ''} onChange={(e) => setPresetId(e.target.value)}>
                      {options.map((option) => (
                        <option key={option.id} value={option.id}>
                          [{option.role}] {option.characterName} · {option.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="적 방어력" hint="기본 952.8">
                    <select className="select" value={enemyDef} onChange={(e) => setEnemyDef(Number(e.target.value))}>
                      {ASSAULT_DEFENSES.map((def) => (
                        <option key={def} value={def}>
                          {def}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                {character && role ? (
                  <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                    <Chip tone="ok">{role}</Chip>
                    <span className="small muted">
                      {character.name} · {selected?.name} · 적 방어력 {enemyDef}
                    </span>
                  </div>
                ) : null}
                {[1, 2, 3, 4, 5, 6].map((s) => {
                  const myDisksForSlot = account.myDisks.filter((d) => d.slot === s);
                  const chosenId = multiRepl[s] ?? '';
                  const chosenDisk = chosenId ? account.myDisks.find((d) => d.id === chosenId) : null;
                  const issue = chosenDisk ? substatCountIssue(chosenDisk.level, chosenDisk.substats.length) : null;
                  return (
                    <div className="row" key={s} style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ width: 36, fontWeight: 600 }}>{s}번</span>
                      <select
                        className="select"
                        style={{ flex: 1, minWidth: 200 }}
                        value={chosenId}
                        onChange={(e) => setMultiRepl((prev) => ({ ...prev, [s]: e.target.value }))}
                      >
                        <option value="">변경 안 함</option>
                        {myDisksForSlot.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name ?? `${d.slot}번 디스크`} · {mainStatLabel(d.mainStat)} · +{d.level}
                            {substatCountIssue(d.level, d.substats.length) ? ' · 부옵션 확인 필요' : ''}
                          </option>
                        ))}
                      </select>
                      {issue ? <span className="small" style={{ color: '#dc2626' }}>부옵션 확인 필요</span> : null}
                    </div>
                  );
                })}
                {activeNewBuild && baseDamage && newDamage && statsA && statsB ? (
                  <>
                    <div className={`banner ${winner === 'B' ? 'ok' : ''}`}>
                      <span aria-hidden="true">{winnerLabel(winner)}</span>
                      <div>
                        {winner === 'same' ? (
                          <>
                            <b>바뀐 디스크가 없어 두 쪽이 같습니다.</b>{' '}
                            하나 이상 슬롯을 바꾸면 차이를 볼 수 있습니다.
                          </>
                        ) : (
                          <>
                            <b>{winner === 'B' ? 'B 마이 디스크 조합' : 'A 원본 조합'}이 우세합니다.</b>{' '}
                            강습전 피해 지수(상대적 피해량) 차이는 {diffPct > 0 ? '+' : ''}
                            {diffPct.toFixed(2)}%입니다. 강습전 점수 자체의 차이가 아니라, 디스크 교체로 인한 피해량 차이입니다.
                          </>
                        )}
                      </div>
                    </div>
                    <div className="row" style={{ justifyContent: 'flex-end' }}>
                      <Button size="sm" variant="ghost" onClick={() => void copyResult()}>
                        {copied ? '복사됨' : '결과 복사'}
                      </Button>
                    </div>
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>실제 전투 스탯</th>
                            <th className="num">A 원본</th>
                            <th className="num">B 교체</th>
                            <th className="num">차이</th>
                          </tr>
                        </thead>
                        <tbody>
                          {DIFF_ROWS.map((row) => {
                            const a = statsA[row.key] ?? 0;
                            const b = statsB[row.key] ?? 0;
                            const diff = b - a;
                            return (
                              <tr key={row.key}>
                                <td>{row.label}</td>
                                <td className="num">
                                  {NUM(a, row.digits)}
                                  {row.suffix}
                                </td>
                                <td className="num">
                                  {NUM(b, row.digits)}
                                  {row.suffix}
                                </td>
                                <td className="num">
                                  {diff > 0 ? '+' : ''}
                                  {NUM(diff, row.digits)}
                                  {row.suffix}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <DamageSteps base={baseDamage.result} next={newDamage.result} nextLabel="B 교체 후" />
                  </>
                ) : (
                  <div className="warn-box">
                    <b>프리셋과 바꿀 디스크를 확인하세요.</b>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}
      </Card>

      {selected && build && role && isDealerRole(role) && baseDamage ? (
        <>
          <SkillContributionCard
            role={role}
            characterName={selected.characterName}
            presetName={selected.name}
            baseRaw={baseDamage.raw}
            nextRaw={newDamage && activeNewBuild && activeNewBuild !== build ? newDamage.raw : null}
            nextLabel="B 교체 후"
          />
          <BuildOptimizerCard
            key={selected.id}
            build={build}
            role={role}
            characterName={selected.characterName}
            presetName={selected.name}
            presetId={selected.id}
            enemyDef={enemyDef}
            validSubstats={selected.valid}
            onApply={onApplyBuild}
          />
        </>
      ) : null}

      <Card title="강습전 보스 참고" subtitle="Lv.70 강습전 보스 값입니다.">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>보스</th>
                <th className="num">HP</th>
                <th className="num">방어력</th>
              </tr>
            </thead>
            <tbody>
              {NANOKA_ASSAULT_BOSSES.map((boss) => (
                <tr key={boss.id}>
                  <td>{boss.name}</td>
                  <td className="num">{NUM(boss.hp)}</td>
                  <td className="num">{boss.defense}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <EfficiencyTable
        key={enemyDef}
        defaultEnemyDef={enemyDef}
        buildPenFlat={build ? statsForBuild(build).base.penFlat : undefined}
        buildDefShred={build && build.defShred ? build.defShred : undefined}
      />
    </div>
  );
}
