import React, { useMemo } from 'react';
import { Button, Card, Chip, Field, Stat } from '../components/ui';
import { DISC_SET_EFFECTS } from '../lib/data/discSetEffects';
import { SUBSTATS, substatLabel } from '../lib/defs';
import { computeHits } from '../lib/hits';
import { normalizeDisk } from '../lib/build';
import { getDiscSetImage } from '../lib/images';
import { GOAL_MODE_LABEL, newId, type Account, type GoalMode } from '../lib/account';
import type { SubstatId } from '../lib/types';

const NUM = (v: number, digits = 0) =>
  Number.isFinite(v) ? v.toLocaleString('ko-KR', { maximumFractionDigits: digits }) : '0';

export default function CalculatorTab({
  account,
  onChange,
}: {
  account: Account;
  onChange: (patch: Partial<Account>) => void;
}) {
  const build = account.draft;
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

  const applyBundle = (substats: SubstatId[]) => onChange({ valid: substats });
  const [bundleName, setBundleName] = React.useState('');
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

  return (
    <div className="stack">
      <Card
        title="목표 명중 설정"
        subtitle="명중 = 0레벨에 붙은 유효 부옵 줄 수 + 유효 부옵에 붙은 강화 횟수. 디스크 교체 피해는 디스크 비교 탭에서 봅니다."
      >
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
            <Stat label="전체 목표" value={`${NUM(totalTarget)}${totalAchieved ? ' · 달성' : ''}`} />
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
    </div>
  );
}
