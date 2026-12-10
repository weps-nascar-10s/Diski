import React, { useMemo } from 'react';
import { Button, Card, Chip, Field, Stat } from '../components/ui';
import { DISC_SET_EFFECTS } from '../lib/data/discSetEffects';
import { SUBSTATS, substatLabel } from '../lib/defs';
import { computeHits } from '../lib/hits';
import { normalizeDisk } from '../lib/build';
import { calcAnomaly, calcAssault, calcDanjo, calcMyeongpa } from '../lib/damage';
import { getDiscSetImage } from '../lib/images';
import {
  GOAL_MODE_LABEL,
  buildWithSets,
  characterById,
  newId,
  statsForBuild,
  type Account,
  type GoalMode,
  type MyDisk,
} from '../lib/account';
import type { DiskState, PresetBuild, SubstatId } from '../lib/types';

const NUM = (v: number, digits = 0) => (Number.isFinite(v) ? v : 0).toLocaleString('ko-KR', { maximumFractionDigits: digits });

const DEALER_ROLES = ['강공', '명파', '단조', '이상'];

interface Score {
  label: string;
  value: number;
  text: string;
}

function damageScore(build: PresetBuild, role: string): Score | null {
  const stats = statsForBuild(build);
  const base = {
    charAtk: 0,
    engineAtk: 0,
    engineAtkPct: 0,
    diskAtkPct: 0,
    diskFlatAtkLines: 0,
    atkPctBuff: 0,
    flatAtkBuff: 0,
    skillPct: 100,
    critRatePct: Math.min(100, stats.base.critRate),
    selfCritDmgPct: stats.base.critDmg,
    support1CritDmgPct: 0,
    support2CritDmgPct: 0,
    critDmgReductionPct: 0,
    assaultCritDmgPct: 0,
    gimmickCritDmgPct: 0,
    enemyDef: 952.8,
    defIncreasePct: 0,
    defDecreasePct: 0,
    penRatePct: stats.base.penRate,
    penFlat: stats.base.penFlat,
    selfDmgPct: stats.offense.dmgPct + stats.offense.elementDmg,
    support1DmgPct: 0,
    support2DmgPct: 0,
    assaultDmgPct: 0,
    otherDmgPct: 0,
    baseResPct: 0,
    resDownPct: 0,
    resIgnorePct: 0,
    baseGrompyPct: 150,
    addGrompyPct: 0,
    receivedIncreasePct: 0,
    receivedDecreasePct: 0,
    manualTownAtk: stats.base.atk,
    manualCombatAtk: stats.base.atk,
  };

  try {
    if (role === '강공') {
      const r = calcAssault(base);
      return { label: '강공 데미지 점수', value: r.damage, text: '강습전 계산기(강공) 결과' };
    }
    if (role === '명파') {
      const r = calcMyeongpa({
        ...base,
        charHp: 0,
        engineHpPct: 0,
        diskHpPct: 0,
        diskFlatHpLines: 0,
        hpPctBuff: 0,
        penBuff: 0,
        penDmgIncreasePct: 0,
        manualTownHp: stats.base.hp,
        manualCombatHp: stats.base.hp,
        manualPenetration: Math.floor(stats.base.atk * 0.3 + stats.base.hp * 0.1),
      });
      return { label: '명파 데미지 점수', value: r.damage, text: '강습전 계산기(명파) 결과' };
    }
    if (role === '단조') {
      const r = calcDanjo({
        charDef: 0,
        engineDef: 0,
        engineDefPct: 0,
        diskDefPct: 0,
        diskFlatDefLines: 0,
        defPctBuff: 0,
        flatDefBuff: 0,
        townCritPct: stats.base.critRate,
        selfCritBuffPct: 0,
        partyCritBuffPct: 0,
        assaultCritBuffPct: 0,
        townCritDmgPct: stats.base.critDmg,
        baseBreakPct: 175,
        partyBreakPct: 0,
        otherBreakPct: 0,
        sharpPct: 12,
        skillPct: 100,
        enemyDef: 952.8,
        defIncreasePct: 0,
        defDecreasePct: 0,
        penRatePct: stats.base.penRate,
        penFlat: stats.base.penFlat,
        selfDmgPct: stats.offense.dmgPct + stats.offense.elementDmg,
        support1DmgPct: 0,
        support2DmgPct: 0,
        assaultDmgPct: 0,
        otherDmgPct: 0,
        baseResPct: 0,
        resDownPct: 0,
        resIgnorePct: 0,
        baseGrompyPct: 150,
        addGrompyPct: 0,
        receivedIncreasePct: 0,
        receivedDecreasePct: 0,
        manualTownDef: stats.base.def,
        manualCombatDef: stats.base.def,
      });
      return { label: '단조 데미지 점수', value: r.damage, text: '강습전 계산기(단조) 결과' };
    }
    if (role === '이상') {
      const r = calcAnomaly({
        ...base,
        anomalyDmgMult: 1,
        assaultResDownPct: 0,
        baseMastery: stats.base.anomalyProficiency,
        selfMastery: 0,
        partyMastery: 0,
        assaultMastery: 0,
        anomalyCoefPct: 635,
        additionalMultiplier: 1,
        level: 60,
        lumenEnabled: false,
        lumenMastery: 0,
        masteryPerPoint: 0.02,
        extraVariationPct: 0,
        groggy: false,
        baseAnomalyMastery: stats.base.anomalyMastery,
        anomalyMasteryPct: 0,
        selfAnomalyMastery: 0,
        partyAnomalyMastery: 0,
        assaultAnomalyMastery: 0,
      });
      return { label: '이상 데미지 점수', value: r.damage, text: '강습전 계산기(이상) 결과' };
    }
  } catch {
    return null;
  }
  return null;
}

function myDiskState(disk: MyDisk): DiskState {
  return normalizeDisk(
    {
      slot: disk.slot,
      setId: disk.setId,
      mainStat: disk.mainStat,
      level: 15,
      initialLines: disk.initialLines,
      substats: disk.substats,
    },
    disk.slot,
  );
}

function withDisk(build: PresetBuild, source: DiskState, replacement: DiskState): PresetBuild {
  const disks = [1, 2, 3, 4, 5, 6].map((slot) => {
    if (slot === source.slot) return replacement;
    return normalizeDisk(build.disks?.[slot - 1], slot);
  });
  return buildWithSets({ ...build, disks });
}

const DIFF_ROWS: { key: 'hp' | 'atk' | 'def' | 'impact' | 'critRate' | 'critDmg' | 'penRate' | 'anomalyMastery' | 'anomalyProficiency' | 'energyRegen'; label: string; digits: number; suffix?: string }[] = [
  { key: 'hp', label: 'HP', digits: 0 },
  { key: 'atk', label: '공격력', digits: 0 },
  { key: 'def', label: '방어력', digits: 0 },
  { key: 'impact', label: '충격력', digits: 0 },
  { key: 'critRate', label: '치명타 확률', digits: 1, suffix: '%' },
  { key: 'critDmg', label: '치명타 피해', digits: 1, suffix: '%' },
  { key: 'penRate', label: '관통률', digits: 1, suffix: '%' },
  { key: 'anomalyMastery', label: '이상 장악력', digits: 0 },
  { key: 'anomalyProficiency', label: '이상 마스터리', digits: 0 },
  { key: 'energyRegen', label: '에너지 회복', digits: 2 },
];

export default function CalculatorTab({
  account,
  onChange,
}: {
  account: Account;
  onChange: (patch: Partial<Account>) => void;
}) {
  const build = account.draft;
  const character = characterById(build.characterId);
  const role = character?.role ?? '강공';
  const disks = useMemo(
    () => [1, 2, 3, 4, 5, 6].map((slot) => ({ ...normalizeDisk(build.disks?.[slot - 1], slot), level: 15 })),
    [build.disks],
  );
  const hits = useMemo(() => disks.map((disk) => computeHits(disk.substats, account.valid)), [disks, account.valid]);
  const totalHits = hits.reduce((acc, h) => acc + h.hits, 0);
  const perDiskTarget = [0, 1, 2, 3, 4, 5].map((i) =>
    account.goals.mode === 'auto' ? hits[i].hits + 1 : Math.max(1, account.goals.perDisk[i] ?? 1),
  );
  const totalTarget =
    account.goals.mode === 'auto'
      ? totalHits + 1
      : account.goals.mode === 'perDisk'
        ? perDiskTarget.reduce((a, b) => a + b, 0)
        : Math.max(1, account.goals.total || totalHits + 1);
  const totalAchieved = totalHits >= totalTarget;

  const setMode = (mode: GoalMode) => onChange({ goals: { ...account.goals, mode } });
  const setPerDisk = (index: number, value: number) =>
    onChange({
      goals: { ...account.goals, perDisk: account.goals.perDisk.map((v, i) => (i === index ? value : v)) },
    });
  const toggleValid = (id: SubstatId) =>
    onChange({
      valid: account.valid.includes(id) ? account.valid.filter((v) => v !== id) : [...account.valid, id],
    });

  const isDealer = DEALER_ROLES.includes(role);
  const [slotA, setSlotA] = React.useState(4);
  const [choiceB, setChoiceB] = React.useState('5');
  const [bundleName, setBundleName] = React.useState('');
  const diskA = disks.find((d) => d.slot === slotA) ?? disks[3];
  const myB = choiceB.startsWith('my:') ? account.myDisks.find((d) => d.id === choiceB.slice(3)) : undefined;
  const diskB = myB ? myDiskState(myB) : disks.find((d) => d.slot === Number(choiceB)) ?? disks[4];
  const bLabel = myB ? myB.name?.replace(/\s*디스크$/, '') ?? `${myB.slot}번` : `${Number(choiceB)}번`;
  const buildA = useMemo(() => withDisk(build, diskA, diskA), [build, diskA]);
  const buildB = useMemo(() => withDisk(build, diskA, diskB), [build, diskA, diskB]);
  const scoreA = useMemo(() => damageScore(buildA, role), [buildA, role]);
  const scoreB = useMemo(() => damageScore(buildB, role), [buildB, role]);
  const better = scoreA && scoreB && scoreB.value >= scoreA.value ? 'B' : 'A';
  const diffPct =
    scoreA && scoreB && scoreA.value > 0 ? Math.round(((scoreB.value - scoreA.value) / scoreA.value) * 1000) / 10 : 0;

  const applyBundle = (substats: SubstatId[]) => onChange({ valid: substats });
  const saveBundle = () => {
    const name = (bundleName.trim() || '내 유효 옵션').slice(0, 24);
    onChange({
      validBundles: [
        ...account.validBundles.filter((b) => b.name !== name),
        { id: newId('valid'), name, substats: account.valid },
      ],
    });
    setBundleName('');
  };
  const deleteBundle = (id: string) =>
    onChange({ validBundles: account.validBundles.filter((b) => b.id !== id) });

  const statsA = statsForBuild(buildA).base;
  const statsB = statsForBuild(buildB).base;

  return (
    <div className="stack">
      <Card title="명중 목표" subtitle="명중 = 0레벨에 붙은 유효 부옵 줄 수 + 유효 부옵에 붙은 강화 횟수.">
        <div className="stack">
          <Field label="유효 부옵션" hint="이 옵션이 붙으면 명중으로 셉니다. 캐릭터에 맞게 고르세요.">
            <div className="chip-row">
              {SUBSTATS.map((s) => (
                <button
                  type="button"
                  key={s.id}
                  className={`chip ${account.valid.includes(s.id) ? 'chip-ok' : ''}`}
                  onClick={() => toggleValid(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </Field>

          <Field
            label="저장한 유효 옵션 묶음"
            hint="묶음을 눌러 지금 유효 옵션을 바꿉니다. 현재 옵션을 이름을 붙여 저장할 수 있습니다."
          >
            <div className="stack" style={{ gap: 6 }}>
              {account.validBundles.length > 0 ? (
                <div className="chip-row">
                  {account.validBundles.map((bundle) => (
                    <span className="chip" key={bundle.id}>
                      <button
                        type="button"
                        className="chip"
                        style={{ border: 0, background: 'transparent', color: 'inherit', padding: 0 }}
                        onClick={() => applyBundle(bundle.substats)}
                      >
                        {bundle.name}
                      </button>
                      <button
                        type="button"
                        aria-label={`${bundle.name} 묶음 삭제`}
                        style={{ border: 0, background: 'transparent', color: 'inherit', cursor: 'pointer', padding: '0 2px' }}
                        onClick={() => deleteBundle(bundle.id)}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="field-hint" style={{ margin: 0 }}>
                  저장한 묶음이 없습니다. 아래에 이름을 적고 저장하세요.
                </p>
              )}
              <div className="row">
                <input
                  className="input"
                  value={bundleName}
                  maxLength={24}
                  placeholder="예: 딜러용"
                  onChange={(e) => setBundleName(e.target.value)}
                  aria-label="유효 옵션 묶음 이름"
                />
                <Button size="sm" variant="ghost" onClick={saveBundle}>
                  지금 옵션 저장
                </Button>
              </div>
            </div>
          </Field>

          <Field label="목표 설정 방식" hint="세 방식 중 하나를 고릅니다.">
            <div className="chip-row">
              {(['auto', 'perDisk', 'total'] as GoalMode[]).map((mode) => (
                <button
                  type="button"
                  key={mode}
                  className={`chip ${account.goals.mode === mode ? 'chip-ok' : ''}`}
                  onClick={() => setMode(mode)}
                >
                  {GOAL_MODE_LABEL[mode]}
                </button>
              ))}
            </div>
          </Field>

          {account.goals.mode === 'total' ? (
            <Field label="전체 목표 명중" hint={`현재 전체 명중은 ${totalHits}입니다.`}>
              <input
                type="number"
                className="input"
                min={1}
                max={54}
                value={account.goals.total || totalHits + 1}
                onChange={(e) => onChange({ goals: { ...account.goals, total: Number(e.target.value) } })}
              />
            </Field>
          ) : null}

          <div className="hits-summary">
            <Stat label="현재 전체 명중" value={NUM(totalHits)} />
            <Stat
              label="전체 목표"
              value={`${NUM(totalTarget)}${totalAchieved ? ' · 달성' : ''}`}
            />
            <Stat label="남은 명중" value={totalAchieved ? '0' : NUM(totalTarget - totalHits)} />
          </div>
          {totalAchieved ? <div className="banner ok">전체 목표를 달성했습니다. 목표를 1 올려 보세요.</div> : null}

          <div className="disk-grid">
            {disks.map((disk, index) => {
              const hit = hits[index];
              const target = perDiskTarget[index];
              const ok = hit.hits >= target;
              const setEffect = DISC_SET_EFFECTS.find((s) => s.id === disk.setId);
              const setImage = setEffect ? getDiscSetImage(setEffect.name) : undefined;
              return (
                <div className={`disk-card ${ok ? 'hit-ok' : ''}`} key={disk.slot}>
                  <div className="row-between">
                    <strong>{disk.slot}번</strong>
                    <Chip tone={ok ? 'ok' : 'warn'}>
                      {hit.hits} / {target}
                    </Chip>
                  </div>
                  <div className="pick-card" style={{ padding: 4 }}>
                    <div className="pick-thumb small-thumb">
                      {setImage ? <img src={setImage} alt="" /> : <span>?</span>}
                    </div>
                    <div className="small" style={{ flex: 1 }}>
                      {setEffect?.name ?? '세트 없음'}
                    </div>
                  </div>
                  <div className="small">
                    {disk.substats.length === 0
                      ? '부옵션 없음'
                      : disk.substats
                          .map((s) => `${substatLabel(s.id)} ${account.valid.includes(s.id) ? '●' : '○'}${s.rolls}`)
                          .join(' · ')}
                  </div>
                  <div className="field-hint">
                    유효 줄 {hit.validLines} + 유효 강화 {hit.validRolls} = {hit.hits}
                  </div>
                  <div className="small">
                    {hit.hits >= target
                      ? '목표를 채웠습니다.'
                      : `목표까지 +${target - hit.hits} · 강화 ${target - hit.hits}회 더 필요`}
                  </div>
                  {account.goals.mode === 'perDisk' ? (
                    <div className="row">
                      <span className="small muted">목표</span>
                      <input
                        type="number"
                        className="input"
                        style={{ width: 80 }}
                        min={1}
                        max={9}
                        value={account.goals.perDisk[index]}
                        onChange={(e) => setPerDisk(index, Number(e.target.value))}
                        aria-label={`${disk.slot}번 목표 명중`}
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      {!isDealer ? (
        <Card title="디스크 비교" subtitle={`${character?.name ?? '캐릭터'} · ${role}`}>
          <p className="field-hint" style={{ margin: 0 }}>
            디스크 비교는 딜러 포지션(강공·명파·단조·이상)만 씁니다. 이 캐릭터는 강습전 계산기 데미지 점수가 없어
            비교하지 않습니다.
          </p>
        </Card>
      ) : (
      <Card
        title="디스크 비교"
        subtitle={`${character?.name ?? '캐릭터'} · ${role} · 다른 조건은 그대로 두고 디스크만 바꿉니다.`}
      >
        <div className="stack">
          <div className="grid grid-2">
            <Field label="A 디스크">
              <select className="select" value={slotA} onChange={(e) => setSlotA(Number(e.target.value))}>
                {disks.map((d) => (
                  <option key={d.slot} value={d.slot}>
                    {d.slot}번
                  </option>
                ))}
              </select>
            </Field>
            <Field label="B 디스크" hint="A 자리에 B를 끼웠을 때와 비교합니다. 마이 디스크도 고를 수 있습니다.">
              <select className="select" value={choiceB} onChange={(e) => setChoiceB(e.target.value)}>
                {disks.map((d) => (
                  <option key={d.slot} value={String(d.slot)}>
                    {d.slot}번 (프리셋)
                  </option>
                ))}
                {account.myDisks.length > 0 ? (
                  <optgroup label="마이 디스크">
                    {account.myDisks.map((d) => (
                      <option key={d.id} value={`my:${d.id}`}>
                        {d.name ?? `${d.slot}번 디스크`} · 명중 {computeHits(d.substats, account.valid).hits}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </select>
            </Field>
          </div>

          <div className="grid grid-2">
            <div className="hint-box">
              <b>A · {slotA}번</b>
              <div className="small" style={{ marginTop: 4 }}>
                {scoreA ? `${scoreA.label}: ` : '계산 불가'}
                {scoreA ? <b>{NUM(scoreA.value)}</b> : null}
              </div>
              <div className="field-hint">{scoreA?.text ?? ''}</div>
            </div>
            <div className="hint-box">
              <b>B · {bLabel}</b>
              <div className="small" style={{ marginTop: 4 }}>
                {scoreB ? `${scoreB.label}: ` : '계산 불가'}
                {scoreB ? <b>{NUM(scoreB.value)}</b> : null}
              </div>
              <div className="field-hint">{scoreB?.text ?? ''}</div>
            </div>
          </div>

          <div className={`banner ${better === 'A' ? '' : 'ok'}`}>
            <span aria-hidden="true">{better === 'A' ? 'A' : 'B'}</span>
            <div>
              {scoreA && scoreB ? (
                <>
                  <b>
                    {better === 'A' ? `${slotA}번` : bLabel} 디스크를 추천합니다.
                  </b>{' '}
                  강습전 계산기 결과입니다. 차이는 {diffPct > 0 ? '+' : ''}
                  {diffPct}%입니다.
                </>
              ) : (
                <b>이 조합은 데미지를 계산하지 못했습니다. 디스크 값을 확인하세요.</b>
              )}
            </div>
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>스탯</th>
                  <th className="num">A</th>
                  <th className="num">B</th>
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
                      <td className="num">{NUM(a, row.digits)}{row.suffix}</td>
                      <td className="num">{NUM(b, row.digits)}{row.suffix}</td>
                      <td className="num">{diff > 0 ? '+' : ''}{NUM(diff, row.digits)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="field-hint" style={{ margin: 0 }}>
            비교 기준: 강습전 계산기와 같은 공식에 현재 스탯을 넣어 계산 · 적 방어력 952.8, 같은 스킬·같은 파티
            조건으로 계산했습니다.
          </p>
        </div>
      </Card>
      )}
    </div>
  );
}
