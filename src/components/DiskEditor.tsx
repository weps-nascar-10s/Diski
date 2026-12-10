import React, { useEffect, useRef, useState } from 'react';
import { SLOT_LABEL, SLOT_MAIN_STATS, mainStatLabel, substatLabel, SUBSTATS, UPGRADE_LEVELS } from '../lib/defs';
import { maxRolls, maxSubstats, totalRolls, validateDisk } from '../lib/hits';
import { describeDiskChange, optionsFor, repairDisk, setLevel, setRolls, setSubstat, slotChange } from '../lib/disk';
import type { DiskState, MainStatId, SubstatId } from '../lib/types';
import { Button, Card, Field, IssueList, Segment, Stepper } from './ui';
import { SetCatalogPicker } from './CatalogPickers';
import { SET_CATALOG } from '../lib/catalog';

export function DiskEditor({
  disk,
  onChange,
  sets,
  showSet = true,
  onEnsureSet,
  onNotice,
}: {
  disk: DiskState;
  onChange: (d: DiskState) => void;
  sets: { id: string; name: string }[];
  showSet?: boolean;
  /** 카탈로그/커스텀 세트 이름을 실제 세트로 등록하고 id를 반환한다. */
  onEnsureSet?: (name: string, tags?: string[]) => string | null;
  /** 슬롯·주옵션 변경으로 repairDisk가 자동 보정한 내용을 알린다. */
  onNotice?: (message: string) => void;
}) {
  const issues = validateDisk(disk);
  const maxSubs = maxSubstats(disk.level, disk.initialLines);
  const cap = maxRolls(disk.level, disk.initialLines);
  const change = (next: DiskState) => {
    const notes = describeDiskChange(disk, next);
    onChange(next);
    if (notes.length > 0 && onNotice) onNotice(notes.join(' · '));
  };

  const [setText, setSetText] = useState(() => sets.find((s) => s.id === disk.setId)?.name ?? '');
  const [setPickerOpen, setSetPickerOpen] = useState(false);
  const lastSetId = useRef(disk.setId);

  useEffect(() => {
    if (disk.setId !== lastSetId.current) {
      lastSetId.current = disk.setId;
      setSetText(sets.find((s) => s.id === disk.setId)?.name ?? '');
    }
  }, [disk.setId, sets]);

  const commitSet = (value: string) => {
    const name = value.trim();
    if (!name) {
      lastSetId.current = null;
      setSetText('');
      onChange({ ...disk, setId: null });
      return;
    }
    const existing = sets.find((s) => s.name.trim().toLowerCase() === name.toLowerCase());
    const catalog = SET_CATALOG.find((s) => s.name.toLowerCase() === name.toLowerCase());
    const id = existing?.id ?? onEnsureSet?.(catalog?.name ?? name, catalog?.tags ?? []) ?? null;
    lastSetId.current = id;
    setSetText(existing?.name ?? catalog?.name ?? name);
    if (id !== disk.setId) onChange({ ...disk, setId: id });
  };

  return (
    <>
      <Card
        title="디스크 입력"
        subtitle="주옵션·부옵션·강화 상태를 실제 값으로 입력합니다."
        right={<span className="chip">{totalRolls(disk.substats)} / {cap}회 배정</span>}
      >
      <div className="stack">
        <div className="hint-box">
          <b>게임의 디스크 상세 화면을 보면서 그대로 옮겨 적으세요.</b>
          <ul className="small" style={{ paddingLeft: 18, margin: '4px 0 0', lineHeight: 1.7 }}>
            <li><b>슬롯</b>: 디스크 아이콘에 적힌 번호 1~6.</li>
            <li><b>주옵션</b>: 상세 화면 맨 위의 큰 옵션.</li>
            <li><b>강화 레벨</b>: 디스크 이름 옆 +0~+15.</li>
            <li><b>최초 부옵션 줄 수</b>: 강화 전 +0에서 보이는 줄 수. 보통 3줄, 일부는 4줄.</li>
            <li><b>부옵션</b>: 아래 4줄. <b>강화 횟수</b>는 그 옵션에 붙은 횟수(0~5)입니다.</li>
            <li><b>세트</b>: 상세 화면 위쪽의 세트 이름.</li>
          </ul>
        </div>

        <Field label="슬롯" hint={`${SLOT_LABEL[disk.slot]} · 디스크 아이콘의 번호를 고르세요.`}>
          <Segment
            ariaLabel="슬롯 선택"
            value={disk.slot}
            options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: `${n}` }))}
            onChange={(n) => change(slotChange(disk, n))}
          />
        </Field>

        <div className="grid grid-2">
          <Field label="주옵션" hint={disk.slot <= 3 ? '상세 화면 맨 위의 큰 옵션입니다. 1·2·3번은 고정입니다.' : '상세 화면 맨 위의 큰 옵션을 고르세요.'}>
            <select
              className="select"
              value={disk.mainStat}
                              onChange={(e) => change(repairDisk({ ...disk, mainStat: e.target.value as MainStatId }))}
            >
              {SLOT_MAIN_STATS[disk.slot].map((id) => (
                <option key={id} value={id}>
                  {mainStatLabel(id)}
                </option>
              ))}
            </select>
          </Field>
          {showSet && (
            <Field
              label="세트"
              hint="목록에서 선택하거나 직접 입력 후 Enter/포커스 이동 시 등록됩니다. 카탈로그 태그는 추정 분류입니다."
            >
              <div className="row">
                <input
                  className="input"
                  style={{ flex: 1 }}
                  list="set-list"
                  value={setText}
                  placeholder="세트 이름"
                  aria-label="세트 이름"
                  onChange={(e) => {
                    const v = e.target.value;
                    setSetText(v);
                    const found = sets.find((s) => s.name.trim().toLowerCase() === v.trim().toLowerCase());
                    const id = found?.id ?? null;
                    lastSetId.current = id;
                    if (id !== disk.setId) onChange({ ...disk, setId: id });
                  }}
                  onBlur={() => commitSet(setText)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitSet(setText);
                    }
                  }}
                />
                <Button size="sm" variant="ghost" onClick={() => setSetPickerOpen(true)}>
                  목록
                </Button>
              </div>
              <datalist id="set-list">
                {[...sets.map((s) => s.name), ...SET_CATALOG.map((s) => s.name)]
                  .filter((name, i, arr) => arr.findIndex((x) => x.toLowerCase() === name.toLowerCase()) === i)
                  .map((name) => (
                    <option key={name} value={name} />
                  ))}
              </datalist>
            </Field>
          )}
        </div>

        <div className="grid grid-2">
          <Field label="강화 레벨" hint="디스크 이름 옆 +숫자입니다. +0~+15.">
            <Segment
              ariaLabel="강화 레벨"
              value={disk.level}
              options={UPGRADE_LEVELS.map((l) => ({ value: l, label: `+${l}` }))}
              onChange={(l) => change(setLevel(disk, l))}
            />
          </Field>
          <Field label="최초 부옵션 줄 수" hint="강화 전 +0에서 보이는 줄 수입니다. 3줄은 +3에서 4번째 옵션이 열립니다.">
            <Segment
              ariaLabel="최초 부옵션 줄 수"
              value={disk.initialLines}
              options={[
                { value: 3, label: '3줄' },
                { value: 4, label: '4줄' },
              ]}
              onChange={(n) => change(repairDisk({ ...disk, initialLines: n as 3 | 4 }))}
            />
          </Field>
        </div>

        <div className="stack">
          <div className="row-between">
            <strong className="small">부옵션 ({disk.substats.length}/{maxSubs}줄)</strong>
            {disk.initialLines === 3 && disk.level === 0 && (
              <span className="chip chip-warn">+3에서 4번째 옵션 해금 (해금 자체는 명중 아님)</span>
            )}
          </div>
          {disk.substats.map((s, i) => (
            <div className="substat-row" key={`${s.id}-${i}`}>
              <select
                className="select"
                aria-label={`${i + 1}번째 부옵션`}
                value={s.id}
                onChange={(e) => change(setSubstat(disk, i, e.target.value as SubstatId))}
              >
                {optionsFor(disk, i).map((id) => (
                  <option key={id} value={id}>
                    {substatLabel(id)}
                  </option>
                ))}
              </select>
              <span className="substat-rolls">
                <Stepper
                  ariaLabel={`${substatLabel(s.id)} 강화 횟수`}
                  value={s.rolls}
                  min={0}
                  max={5}
                  onChange={(v) => change(setRolls(disk, i, v))}
                />
              </span>
              <span className="chip tiny">{s.rolls > 0 ? `+${s.rolls}회` : '미강화'}</span>
            </div>
          ))}
          <p className="field-hint">
            <b>강화 횟수</b>는 그 옵션에 강화가 붙은 횟수입니다. 모르면 0으로 두세요. 4번째 옵션이 없는 3줄/+0
            상태에서는 3줄만 표시됩니다. 롤 배정 합계는 현재 레벨 한도({cap}회)를 넘을 수 없습니다.
          </p>
        </div>

        {issues.length > 0 && <IssueList issues={issues} />}
      </div>
      </Card>
      <SetCatalogPicker
        open={setPickerOpen}
        onClose={() => setSetPickerOpen(false)}
        existingNames={sets.map((s) => s.name)}
        onPick={(entry) => {
          const existing = sets.find((s) => s.name.trim().toLowerCase() === entry.name.toLowerCase());
          const id = existing?.id ?? onEnsureSet?.(entry.name, entry.tags) ?? null;
          lastSetId.current = id;
          setSetText(entry.name);
          onChange({ ...disk, setId: id });
        }}
      />
    </>
  );
}

export function substatOptionsLabel() {
  return SUBSTATS.map((s) => s.label).join(' · ');
}
