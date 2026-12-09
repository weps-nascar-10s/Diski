import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Chip, Field, NumberInput, Segment, Stat, Toggle } from '../components/ui';
import { mainStatLabel } from '../lib/defs';
import {
  applyDiskToAnomaly,
  applyDiskToAssault,
  applyDiskToDanjo,
  applyDiskToMyeongpa,
  applyPresetToAnomaly,
  applyPresetToAssault,
  applyPresetToDanjo,
  applyPresetToMyeongpa,
} from '../lib/damageImport';
import { useStore } from '../store/store';
import {
  ANOMALY_ATTRIBUTES,
  ANOMALY_ATTRIBUTE_BASE,
  ANOMALY_HELPER_SAMPLE,
  ANOMALY_SAMPLE_A,
  ANOMALY_SAMPLE_B,
  ASSAULT_SAMPLE,
  ASSAULT_SEASONS,
  COMPARE_SLOTS,
  DANJO_SAMPLE,
  MYEONGPA_SAMPLE,
  NANGAE_CHARACTERS,
  NANGAE_PRESETS,
  assaultBands,
  calcAnomaly,
  calcAnomalyHelper,
  calcAssault,
  calcAssaultScore,
  calcDanjo,
  calcMyeongpa,
  comparePercent,
  type AnomalyAttribute,
  type AnomalyHelperInput,
  type AnomalyInput,
  type AssaultInput,
  type AssaultMode,
  type CompareSlot,
  type DamageResult,
  type DanjoInput,
  type MyeongpaInput,
  type NanGaeCharacter,
} from '../lib/damage';

type DamageTab = 'assault' | 'myeongpa' | 'danjo' | 'anomaly' | 'season' | 'compare';

const TABS: { id: DamageTab; label: string; note: string }[] = [
  { id: 'assault', label: '강공', note: '전투 공격력·치명타·방어·그로기 약화 배율' },
  { id: 'myeongpa', label: '명파', note: '관입력·체력·관입 피해 증가' },
  { id: 'danjo', label: '단조', note: '전투 방어력·절단·예리' },
  { id: 'anomaly', label: '이상', note: '이상 마스터리·이상 계수·변이' },
  { id: 'season', label: '강습전', note: '노말·절망·시즌 보스 체력·점수' },
  { id: 'compare', label: '비교기', note: 'A/B/C/D 표기 데미지' },
];

type SlotState = Record<CompareSlot, { label: string; damage: number }>;
const DEFAULT_SLOTS: SlotState = {
  A: { label: 'A', damage: 12345 },
  B: { label: 'B', damage: 12300 },
  C: { label: 'C', damage: 12347 },
  D: { label: 'D', damage: 15000 },
};

function useStored<T extends object>(
  key: string,
  initial: T,
  normalize?: (value: T) => T,
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [state, setState] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key) ?? localStorage.getItem(key.replace(/^diski\./, 'diski.net.'));
      if (!raw) return initial;
      const merged = { ...initial, ...(JSON.parse(raw) as Partial<T>) } as T;
      return normalize ? normalize(merged) : merged;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      /* 저장 공간 부족은 앱 전체 저장에서 안내한다. */
    }
  }, [key, state]);
  return [state, setState];
}

const nf = (n: number, digits = 0): string =>
  Number.isFinite(n) ? n.toLocaleString('ko-KR', { maximumFractionDigits: digits }) : '—';

function NumField({
  label,
  value,
  onChange,
  min = 0,
  max = 2_000_000_000,
  step = 1,
  decimals = 0,
  suffix,
  hint,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  suffix?: string;
  hint?: React.ReactNode;
}) {
  return (
    <Field label={label} hint={hint}>
      <NumberInput
        value={value}
        onChange={onChange}
        min={min}
        max={max}
        step={step}
        decimals={decimals}
        suffix={suffix}
        ariaLabel={label}
      />
    </Field>
  );
}

function ResistanceField({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <Field label="기본 속성 저항">
      <select className="select" value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label="기본 속성 저항">
        <option value={-20}>약점 -20%</option>
        <option value={0}>일반 0%</option>
        <option value={20}>저항 +20%</option>
      </select>
    </Field>
  );
}

function ValueLine({ result }: { result: DamageResult }) {
  return (
    <div className="damage-breakdown">
      {result.breakdown.map((line) => (
        <div className="damage-line" key={line.label}>
          <span>{line.label}</span>
          <strong>
            {line.format === 'num' ? nf(line.value, 2) : line.format === 'pct' ? `${nf(line.value, 2)}%` : `×${line.value.toFixed(4)}`}
          </strong>
          {line.note && <small>{line.note}</small>}
        </div>
      ))}
    </div>
  );
}

function SaveToCompare({ result, onSave }: { result: DamageResult; onSave: (slot: CompareSlot) => void }) {
  return (
    <div className="compare-save">
      <span className="small muted">비교기에 저장</span>
      <div className="btn-row">
        {COMPARE_SLOTS.map((slot) => (
          <Button key={slot} size="sm" variant="ghost" onClick={() => onSave(slot)} title={`${slot} 슬롯에 ${nf(result.damage)} 저장`}>
            {slot}
          </Button>
        ))}
      </div>
    </div>
  );
}

function ResultCard({
  result,
  onSample,
  onReset,
  onSave,
  title = '계산 결과',
}: {
  result: DamageResult;
  onSample: () => void;
  onReset: () => void;
  onSave: (slot: CompareSlot) => void;
  title?: string;
}) {
  return (
    <Card
      title={title}
      subtitle={`${result.mainLabel} ${nf(result.mainValue, 3)} 기준`}
      right={<Chip tone="est">시트 수식</Chip>}
    >
      <div className="damage-result-number">{nf(result.damage)}</div>
      <p className="damage-result-sub">표기 데미지 · 올림 전 {nf(result.raw, 3)}</p>
      {result.critDamage !== undefined && (
        <div className="damage-crit-row">
          <span>
            치명타 적중 <b>{nf(result.critDamage)}</b>
          </span>
          <span>
            비치명타 <b>{nf(result.nonCritDamage ?? 0)}</b>
          </span>
          <span className="muted">
            치명타 확률 {nf(result.critRatePct ?? 0, 2)}% · 치명타 피해 {nf(result.critDmgPct ?? 0, 2)}%
          </span>
        </div>
      )}
      <ValueLine result={result} />
      <p className="damage-formula-note">{result.notes.join(' ')}</p>
      <div className="btn-row" style={{ marginTop: 10 }}>
        <Button size="sm" variant="ghost" onClick={onSample}>
          시트 샘플
        </Button>
        <Button size="sm" variant="ghost" onClick={onReset}>
          입력 초기화
        </Button>
      </div>
      <SaveToCompare result={result} onSave={onSave} />
    </Card>
  );
}

function RoleHeader({ title, note }: { title: string; note: string }) {
  return (
    <div className="damage-role-head">
      <div>
        <h2>{title}</h2>
        <p className="small muted">{note}</p>
      </div>
      <Chip tone="unconfirmed">% 입력은 계산 시 100으로 나눕니다</Chip>
    </div>
  );
}

function useDamageContext() {
  const { data } = useStore();
  return {
    activePreset: data.presets.find((p) => p.id === data.activePresetId) ?? null,
    disk: data.disk,
  };
}

function ImportBar({
  presetName,
  diskLabel,
  onPreset,
  onDisk,
}: {
  presetName?: string;
  diskLabel: string;
  onPreset: () => void;
  onDisk: () => void;
}) {
  return (
    <div className="damage-import">
      <div>
        <strong>현재 데이터 불러오기</strong>
        <p className="small muted">
          {presetName ? `활성 프리셋: ${presetName}` : '활성 프리셋 없음'} · 현재 디스크: {diskLabel}
        </p>
      </div>
      <div className="btn-row">
        <Button size="sm" variant="ghost" onClick={onPreset} disabled={!presetName}>
          활성 프리셋
        </Button>
        <Button size="sm" variant="ghost" onClick={onDisk}>
          현재 디스크 더하기
        </Button>
      </div>
    </div>
  );
}

// ============================================================
// 강공
// ============================================================

function AssaultCalculator({ onSave }: { onSave: (slot: CompareSlot, result: DamageResult, label: string) => void }) {
  const { flash } = useStore();
  const { activePreset, disk } = useDamageContext();
  const [v, setV] = useStored<AssaultInput>('diski.damage.assault.v2', ASSAULT_SAMPLE);
  const patch = (key: keyof AssaultInput, value: number) => setV((prev) => ({ ...prev, [key]: value }));
  const result = useMemo(() => calcAssault(v), [v]);

  return (
    <div className="damage-calc">
      <div className="damage-inputs">
        <ImportBar
          presetName={activePreset?.name}
          diskLabel={`${disk.slot}번 · ${mainStatLabel(disk.mainStat)}`}
          onPreset={() => {
            if (!activePreset) return;
            setV((prev) => applyPresetToAssault(prev, activePreset));
            flash(`${activePreset.name} 프리셋의 최종 공격력·치명타·관통률을 불러왔습니다.`);
          }}
          onDisk={() => {
            setV((prev) => applyDiskToAssault(prev, disk));
            flash('현재 디스크의 주옵션·부옵션 수치를 더했습니다. 이미 반영된 값이면 중복되지 않게 확인하세요.');
          }}
        />
        <RoleHeader title="강공 계산기" note="기본 공격력 → 마을 공격력 → 전투 공격력 → 스킬 계수·방어·치명타·피해 증가·저항·그로기 약화 배율·받는 피해" />
        <Card title="공격력·기초" subtitle="시트의 마을 공격력 공식: 기본 공격력×(1+엔진 공격력%+디스크 공격력%)+19×고정 공격력 줄+316">
          <div className="damage-grid">
            <NumField label="캐릭터 기초 공격력" value={v.charAtk} onChange={(n) => patch('charAtk', n)} />
            <NumField label="엔진 기본 공격력" value={v.engineAtk} onChange={(n) => patch('engineAtk', n)} />
            <NumField label="엔진 공격력%" value={v.engineAtkPct} onChange={(n) => patch('engineAtkPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="디스크 공격력%" value={v.diskAtkPct} onChange={(n) => patch('diskAtkPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="디스크 고정 공격력(줄)" value={v.diskFlatAtkLines} onChange={(n) => patch('diskFlatAtkLines', n)} min={0} max={20} hint="1줄=19" />
            <NumField label="공격력% 버프" value={v.atkPctBuff} onChange={(n) => patch('atkPctBuff', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="고정 공격력 버프" value={v.flatAtkBuff} onChange={(n) => patch('flatAtkBuff', n)} />
            <NumField label="스킬 계수" value={v.skillPct} onChange={(n) => patch('skillPct', n)} step={0.1} decimals={2} suffix="%" hint="예: 3850%" />
            <NumField label="마을 공격력 직접 입력" value={v.manualTownAtk ?? 0} onChange={(n) => patch('manualTownAtk', n)} hint="0이면 위 값으로 자동 계산" />
            <NumField label="전투 공격력 직접 입력" value={v.manualCombatAtk ?? 0} onChange={(n) => patch('manualCombatAtk', n)} hint="0이면 공격력%·고정 공격력 버프로 자동 계산" />
          </div>
        </Card>
        <Card title="치명타·버프" subtitle="치명타 계수 = 1 + (치명타 확률/100)×(치명타 피해/100). 치명타 확률 100%면 1+치명타 피해/100">
          <div className="damage-grid">
            <NumField label="치명타 확률" value={v.critRatePct} onChange={(n) => patch('critRatePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="딜러 자체 치명타 피해" value={v.selfCritDmgPct} onChange={(n) => patch('selfCritDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="서포터 1 치명타 피해 버프" value={v.support1CritDmgPct} onChange={(n) => patch('support1CritDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="서포터 2 치명타 피해 버프" value={v.support2CritDmgPct} onChange={(n) => patch('support2CritDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="치명타 피해 감소" value={v.critDmgReductionPct} onChange={(n) => patch('critDmgReductionPct', n)} step={0.1} decimals={2} suffix="%" hint="기본 0" />
            <NumField label="강습 치명타 피해 버프" value={v.assaultCritDmgPct} onChange={(n) => patch('assaultCritDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="기믹 치명타 피해 버프" value={v.gimmickCritDmgPct} onChange={(n) => patch('gimmickCritDmgPct', n)} step={0.1} decimals={2} suffix="%" />
          </div>
        </Card>
        <Card title="적 방어력·관통·피해 증가" subtitle="방어 계수 = 794/(794+유효 방어력), 유효 방어력은 0 미만으로 내려가지 않습니다.">
          <div className="damage-grid">
            <NumField label="적 방어력" value={v.enemyDef} onChange={(n) => patch('enemyDef', n)} step={0.1} decimals={2} hint="정상 952.8 · 절반 476.4 · 돼지 1588" />
            <NumField label="방어력 증가%" value={v.defIncreasePct} onChange={(n) => patch('defIncreasePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="방어력 감소%" value={v.defDecreasePct} onChange={(n) => patch('defDecreasePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="관통률" value={v.penRatePct} onChange={(n) => patch('penRatePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="관통 수치" value={v.penFlat} onChange={(n) => patch('penFlat', n)} step={0.1} decimals={2} />
            <NumField label="딜러 자체 피해 증가" value={v.selfDmgPct} onChange={(n) => patch('selfDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="서포터 1 피해 증가 버프" value={v.support1DmgPct} onChange={(n) => patch('support1DmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="서포터 2 피해 증가 버프" value={v.support2DmgPct} onChange={(n) => patch('support2DmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="강습 피해 증가 버프" value={v.assaultDmgPct} onChange={(n) => patch('assaultDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="기타 피해 증가 버프" value={v.otherDmgPct} onChange={(n) => patch('otherDmgPct', n)} step={0.1} decimals={2} suffix="%" />
          </div>
        </Card>
        <Card title="속성 저항·그로기 약화 배율·받는 피해" subtitle="저항 계수 = 1 - (기본 속성 저항 - 속성 저항 감소 - 속성 저항 무시). 그로기 약화 배율은 (기본+추가)/100.">
          <div className="damage-grid">
            <ResistanceField value={v.baseResPct} onChange={(n) => patch('baseResPct', n)} />
            <NumField label="속성 저항 감소" value={v.resDownPct} onChange={(n) => patch('resDownPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="속성 저항 무시" value={v.resIgnorePct} onChange={(n) => patch('resIgnorePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="기본 그로기 약화 배율" value={v.baseGrompyPct} onChange={(n) => patch('baseGrompyPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="추가 그로기 약화 배율" value={v.addGrompyPct} onChange={(n) => patch('addGrompyPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="받는 피해 증가" value={v.receivedIncreasePct} onChange={(n) => patch('receivedIncreasePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="받는 피해 감소" value={v.receivedDecreasePct} onChange={(n) => patch('receivedDecreasePct', n)} step={0.1} decimals={2} suffix="%" />
          </div>
        </Card>
      </div>
      <div className="damage-side">
        <ResultCard
          result={result}
          onSample={() => {
            setV(ASSAULT_SAMPLE);
            flash('강공 시트 샘플 값을 불러왔습니다.');
          }}
          onReset={() => {
            setV(ASSAULT_SAMPLE);
            flash('강공 입력을 시트 샘플로 초기화했습니다.');
          }}
          onSave={(slot) => onSave(slot, result, `강공 ${slot}`)}
        />
      </div>
    </div>
  );
}

// ============================================================
// 명파
// ============================================================

function MyeongpaCalculator({ onSave }: { onSave: (slot: CompareSlot, result: DamageResult, label: string) => void }) {
  const { flash } = useStore();
  const { activePreset, disk } = useDamageContext();
  const [v, setV] = useStored<MyeongpaInput>('diski.damage.myeongpa.v2', MYEONGPA_SAMPLE);
  const patch = (key: keyof MyeongpaInput, value: number) => setV((prev) => ({ ...prev, [key]: value }));
  const result = useMemo(() => calcMyeongpa(v), [v]);

  return (
    <div className="damage-calc">
      <div className="damage-inputs">
        <ImportBar
          presetName={activePreset?.name}
          diskLabel={`${disk.slot}번 · ${mainStatLabel(disk.mainStat)}`}
          onPreset={() => {
            if (!activePreset) return;
            setV((prev) => applyPresetToMyeongpa(prev, activePreset));
            flash(`${activePreset.name} 프리셋의 최종 공격력·체력·치명타·관통률을 불러왔습니다.`);
          }}
          onDisk={() => {
            setV((prev) => applyDiskToMyeongpa(prev, disk));
            flash('현재 디스크의 주옵션·부옵션 수치를 더했습니다. 이미 반영된 값이면 중복되지 않게 확인하세요.');
          }}
        />
        <RoleHeader title="명파 계산기" note="관입력 = 기본 관입력 + 공격력%·고정 공격력 버프의 30% + 체력% 버프의 10% + 관입력 버프" />
        <Card title="공격력" subtitle="강공과 같은 마을 공격력·전투 공격력(컴뱃) 공식을 사용합니다.">
          <div className="damage-grid">
            <NumField label="캐릭터 기초 공격력" value={v.charAtk} onChange={(n) => patch('charAtk', n)} />
            <NumField label="엔진 기본 공격력" value={v.engineAtk} onChange={(n) => patch('engineAtk', n)} />
            <NumField label="엔진 공격력%" value={v.engineAtkPct} onChange={(n) => patch('engineAtkPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="디스크 공격력%" value={v.diskAtkPct} onChange={(n) => patch('diskAtkPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="디스크 고정 공격력(줄)" value={v.diskFlatAtkLines} onChange={(n) => patch('diskFlatAtkLines', n)} max={20} hint="1줄=19" />
            <NumField label="공격력% 버프" value={v.atkPctBuff} onChange={(n) => patch('atkPctBuff', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="고정 공격력 버프" value={v.flatAtkBuff} onChange={(n) => patch('flatAtkBuff', n)} />
            <NumField label="마을 공격력 직접 입력" value={v.manualTownAtk ?? 0} onChange={(n) => patch('manualTownAtk', n)} hint="0이면 위 값으로 자동 계산" />
            <NumField label="전투 공격력 직접 입력" value={v.manualCombatAtk ?? 0} onChange={(n) => patch('manualCombatAtk', n)} hint="0이면 자동 계산" />
          </div>
        </Card>
        <Card title="체력·관입력" subtitle="마을 체력 = 기초 체력×(1+엔진 체력%+디스크 체력%)+112×고정 체력 줄+2200">
          <div className="damage-grid">
            <NumField label="캐릭터 기초 체력" value={v.charHp} onChange={(n) => patch('charHp', n)} />
            <NumField label="엔진 체력%" value={v.engineHpPct} onChange={(n) => patch('engineHpPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="디스크 체력%" value={v.diskHpPct} onChange={(n) => patch('diskHpPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="디스크 고정 체력(줄)" value={v.diskFlatHpLines} onChange={(n) => patch('diskFlatHpLines', n)} max={20} hint="1줄=112" />
            <NumField label="체력% 버프" value={v.hpPctBuff} onChange={(n) => patch('hpPctBuff', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="관입력 버프" value={v.penBuff} onChange={(n) => patch('penBuff', n)} />
            <NumField label="관입 피해 증가" value={v.penDmgIncreasePct} onChange={(n) => patch('penDmgIncreasePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="스킬 계수" value={v.skillPct} onChange={(n) => patch('skillPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="마을 체력 직접 입력" value={v.manualTownHp ?? 0} onChange={(n) => patch('manualTownHp', n)} hint="0이면 위 값으로 자동 계산" />
            <NumField label="전투 체력 직접 입력" value={v.manualCombatHp ?? 0} onChange={(n) => patch('manualCombatHp', n)} hint="0이면 마을 체력과 체력% 버프로 자동 계산" />
            <NumField label="관입력 직접 입력" value={v.manualPenetration ?? 0} onChange={(n) => patch('manualPenetration', n)} hint="0이면 시트 공식으로 자동 계산" />
          </div>
        </Card>
        <Card title="치명타·피해 증가" subtitle="치명타 피해를 합산한 뒤 치명타 확률과 곱해 기대 치명타 계수를 만듭니다.">
          <div className="damage-grid">
            <NumField label="치명타 확률" value={v.critRatePct} onChange={(n) => patch('critRatePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="딜러 자체 치명타 피해" value={v.selfCritDmgPct} onChange={(n) => patch('selfCritDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="서포터 1 치명타 피해 버프" value={v.support1CritDmgPct} onChange={(n) => patch('support1CritDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="서포터 2 치명타 피해 버프" value={v.support2CritDmgPct} onChange={(n) => patch('support2CritDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="치명타 피해 감소" value={v.critDmgReductionPct} onChange={(n) => patch('critDmgReductionPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="강습 치명타 피해 버프" value={v.assaultCritDmgPct} onChange={(n) => patch('assaultCritDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="기믹 치명타 피해 버프" value={v.gimmickCritDmgPct} onChange={(n) => patch('gimmickCritDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="딜러 자체 피해 증가" value={v.selfDmgPct} onChange={(n) => patch('selfDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="서포터 1 피해 증가 버프" value={v.support1DmgPct} onChange={(n) => patch('support1DmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="서포터 2 피해 증가 버프" value={v.support2DmgPct} onChange={(n) => patch('support2DmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="강습 피해 증가 버프" value={v.assaultDmgPct} onChange={(n) => patch('assaultDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="기타 피해 증가 버프" value={v.otherDmgPct} onChange={(n) => patch('otherDmgPct', n)} step={0.1} decimals={2} suffix="%" />
          </div>
        </Card>
        <Card title="속성 저항·그로기 약화 배율·받는 피해" subtitle="명파 시트는 적 방어력 대신 관입력·관입 피해 증가를 사용합니다.">
          <div className="damage-grid">
            <ResistanceField value={v.baseResPct} onChange={(n) => patch('baseResPct', n)} />
            <NumField label="속성 저항 감소" value={v.resDownPct} onChange={(n) => patch('resDownPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="속성 저항 무시" value={v.resIgnorePct} onChange={(n) => patch('resIgnorePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="기본 그로기 약화 배율" value={v.baseGrompyPct} onChange={(n) => patch('baseGrompyPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="추가 그로기 약화 배율" value={v.addGrompyPct} onChange={(n) => patch('addGrompyPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="받는 피해 증가" value={v.receivedIncreasePct} onChange={(n) => patch('receivedIncreasePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="받는 피해 감소" value={v.receivedDecreasePct} onChange={(n) => patch('receivedDecreasePct', n)} step={0.1} decimals={2} suffix="%" />
          </div>
        </Card>
      </div>
      <div className="damage-side">
        <ResultCard
          result={result}
          onSample={() => {
            setV(MYEONGPA_SAMPLE);
            flash('명파 시트 샘플 값을 불러왔습니다.');
          }}
          onReset={() => {
            setV(MYEONGPA_SAMPLE);
            flash('명파 입력을 시트 샘플로 초기화했습니다.');
          }}
          onSave={(slot) => onSave(slot, result, `명파 ${slot}`)}
        />
      </div>
    </div>
  );
}

// ============================================================
// 단조
// ============================================================

function DanjoCalculator({ onSave }: { onSave: (slot: CompareSlot, result: DamageResult, label: string) => void }) {
  const { flash } = useStore();
  const { activePreset, disk } = useDamageContext();
  const [v, setV] = useStored<DanjoInput>('diski.damage.danjo.v2', DANJO_SAMPLE);
  const patch = (key: keyof DanjoInput, value: number) => setV((prev) => ({ ...prev, [key]: value }));
  const result = useMemo(() => calcDanjo(v), [v]);

  return (
    <div className="damage-calc">
      <div className="damage-inputs">
        <ImportBar
          presetName={activePreset?.name}
          diskLabel={`${disk.slot}번 · ${mainStatLabel(disk.mainStat)}`}
          onPreset={() => {
            if (!activePreset) return;
            setV((prev) => applyPresetToDanjo(prev, activePreset));
            flash(`${activePreset.name} 프리셋의 최종 방어력·치명타 수치를 불러왔습니다.`);
          }}
          onDisk={() => {
            setV((prev) => applyDiskToDanjo(prev, disk));
            flash('현재 디스크의 주옵션·부옵션 수치를 더했습니다. 이미 반영된 값이면 중복되지 않게 확인하세요.');
          }}
        />
        <RoleHeader title="단조 계산기" note="마을 치명타 피해의 35%가 전투 치명타 확률에 더해지고, 100% 초과 치명타 확률은 2차 절단으로 환산됩니다." />
        <Card title="방어력" subtitle="마을 방어력 = 184 + 기초 방어력×(1+엔진 방어력%+디스크 방어력%) + 15×고정 방어력 줄">
          <div className="damage-grid">
            <NumField label="캐릭터 기초 방어력" value={v.charDef} onChange={(n) => patch('charDef', n)} />
            <NumField label="엔진 기초 방어력" value={v.engineDef} onChange={(n) => patch('engineDef', n)} />
            <NumField label="엔진 방어력%" value={v.engineDefPct} onChange={(n) => patch('engineDefPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="디스크 방어력%" value={v.diskDefPct} onChange={(n) => patch('diskDefPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="디스크 고정 방어력(줄)" value={v.diskFlatDefLines} onChange={(n) => patch('diskFlatDefLines', n)} max={20} hint="1줄=15" />
            <NumField label="방어력% 버프" value={v.defPctBuff} onChange={(n) => patch('defPctBuff', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="고정 방어력 버프" value={v.flatDefBuff} onChange={(n) => patch('flatDefBuff', n)} />
            <NumField label="마을 방어력 직접 입력" value={v.manualTownDef ?? 0} onChange={(n) => patch('manualTownDef', n)} hint="0이면 위 값으로 자동 계산" />
            <NumField label="전투 방어력 직접 입력" value={v.manualCombatDef ?? 0} onChange={(n) => patch('manualCombatDef', n)} hint="0이면 마을 방어력과 방어력% 버프로 자동 계산" />
          </div>
        </Card>
        <Card title="치명타·절단·예리" subtitle="전투 치명타 확률 = 마을 치명타 확률+자체 버프+파티+강습+0.35×마을 치명타 피해 (최대 200%)">
          <div className="damage-grid">
            <NumField label="마을 치명타 확률" value={v.townCritPct} onChange={(n) => patch('townCritPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="자체 치명타 확률 버프" value={v.selfCritBuffPct} onChange={(n) => patch('selfCritBuffPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="파티 치명타 확률 버프" value={v.partyCritBuffPct} onChange={(n) => patch('partyCritBuffPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="강습 치명타 확률 버프" value={v.assaultCritBuffPct} onChange={(n) => patch('assaultCritBuffPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="마을 치명타 피해" value={v.townCritDmgPct} onChange={(n) => patch('townCritDmgPct', n)} step={0.1} decimals={2} suffix="%" hint="35%가 치명타 확률로 환산" />
            <NumField label="기본 절단 피해" value={v.baseBreakPct} onChange={(n) => patch('baseBreakPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="파티 절단 피해 추가" value={v.partyBreakPct} onChange={(n) => patch('partyBreakPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="기타 절단 피해 추가" value={v.otherBreakPct} onChange={(n) => patch('otherBreakPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="예리 피해 증가" value={v.sharpPct} onChange={(n) => patch('sharpPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="스킬 계수" value={v.skillPct} onChange={(n) => patch('skillPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="전투 치명타 확률 직접 입력" value={v.manualCombatCrit ?? 0} onChange={(n) => patch('manualCombatCrit', n)} hint="0이면 자동 계산" />
          </div>
        </Card>
        <Card title="적 방어력·관통·피해 증가" subtitle="방어 계수는 강공과 동일하게 794 기준을 사용합니다.">
          <div className="damage-grid">
            <NumField label="적 방어력" value={v.enemyDef} onChange={(n) => patch('enemyDef', n)} step={0.1} decimals={2} />
            <NumField label="방어력 증가%" value={v.defIncreasePct} onChange={(n) => patch('defIncreasePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="방어력 감소%" value={v.defDecreasePct} onChange={(n) => patch('defDecreasePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="관통률" value={v.penRatePct} onChange={(n) => patch('penRatePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="관통 수치" value={v.penFlat} onChange={(n) => patch('penFlat', n)} step={0.1} decimals={2} />
            <NumField label="딜러 자체 피해 증가" value={v.selfDmgPct} onChange={(n) => patch('selfDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="서포터 1 피해 증가 버프" value={v.support1DmgPct} onChange={(n) => patch('support1DmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="서포터 2 피해 증가 버프" value={v.support2DmgPct} onChange={(n) => patch('support2DmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="강습 피해 증가 버프" value={v.assaultDmgPct} onChange={(n) => patch('assaultDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="기타 피해 증가 버프" value={v.otherDmgPct} onChange={(n) => patch('otherDmgPct', n)} step={0.1} decimals={2} suffix="%" />
          </div>
        </Card>
        <Card title="속성 저항·그로기 약화 배율·받는 피해" subtitle="2차 절단은 치명타 확률 100% 초과분 × 절단 피해%입니다.">
          <div className="damage-grid">
            <ResistanceField value={v.baseResPct} onChange={(n) => patch('baseResPct', n)} />
            <NumField label="속성 저항 감소" value={v.resDownPct} onChange={(n) => patch('resDownPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="속성 저항 무시" value={v.resIgnorePct} onChange={(n) => patch('resIgnorePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="기본 그로기 약화 배율" value={v.baseGrompyPct} onChange={(n) => patch('baseGrompyPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="추가 그로기 약화 배율" value={v.addGrompyPct} onChange={(n) => patch('addGrompyPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="받는 피해 증가" value={v.receivedIncreasePct} onChange={(n) => patch('receivedIncreasePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="받는 피해 감소" value={v.receivedDecreasePct} onChange={(n) => patch('receivedDecreasePct', n)} step={0.1} decimals={2} suffix="%" />
          </div>
        </Card>
      </div>
      <div className="damage-side">
        <ResultCard
          result={result}
          onSample={() => {
            setV(DANJO_SAMPLE);
            flash('단조 시트 샘플 값을 불러왔습니다.');
          }}
          onReset={() => {
            setV(DANJO_SAMPLE);
            flash('단조 입력을 시트 샘플로 초기화했습니다.');
          }}
          onSave={(slot) => onSave(slot, result, `단조 ${slot}`)}
        />
      </div>
    </div>
  );
}

// ============================================================
// 이상
// ============================================================

type AnomalyMode = 'snapshot' | 'live';
interface AnomalyState {
  A: { snapshot: AnomalyInput; live: AnomalyInput };
  B: { snapshot: AnomalyInput; live: AnomalyInput };
  side: 'A' | 'B';
  mode: AnomalyMode;
}

const DEFAULT_ANOMALY_STATE: AnomalyState = {
  A: { snapshot: ANOMALY_SAMPLE_A, live: ANOMALY_SAMPLE_A },
  B: { snapshot: ANOMALY_SAMPLE_B, live: ANOMALY_SAMPLE_B },
  side: 'A',
  mode: 'snapshot',
};

/** 구버전 저장값에 새 필드(이상 장악력 등)가 없어도 샘플 기본값으로 보완한다. */
function normalizeAnomalyState(value: AnomalyState): AnomalyState {
  const base = DEFAULT_ANOMALY_STATE;
  const side = (s: AnomalyState['A'] | undefined, fallback: AnomalyState['A']) => ({
    snapshot: { ...fallback.snapshot, ...(s?.snapshot ?? {}) },
    live: { ...fallback.live, ...(s?.live ?? {}) },
  });
  return {
    A: side(value.A, base.A),
    B: side(value.B, base.B),
    side: value.side === 'B' ? 'B' : 'A',
    mode: value.mode === 'live' ? 'live' : 'snapshot',
  };
}

function AnomalyCalculator({ onSave }: { onSave: (slot: CompareSlot, result: DamageResult, label: string) => void }) {
  const { flash } = useStore();
  const { activePreset, disk } = useDamageContext();
  const [state, setState] = useStored<AnomalyState>('diski.damage.anomaly.v2', DEFAULT_ANOMALY_STATE, normalizeAnomalyState);
  const [helper, setHelper] = useStored<AnomalyHelperInput>('diski.damage.anomaly.helper.v2', ANOMALY_HELPER_SAMPLE);
  const [helperExtraMultiplier, setHelperExtraMultiplier] = useStored<{ value: number }>('diski.damage.anomaly.extra.v2', {
    value: 1,
  });
  const current = state[state.side][state.mode];
  const patch = (key: keyof AnomalyInput, value: number | boolean) =>
    setState((prev) => ({
      ...prev,
      [prev.side]: { ...prev[prev.side], [prev.mode]: { ...prev[prev.side][prev.mode], [key]: value } },
    }));
  const helperResult = useMemo(() => calcAnomalyHelper(helper), [helper]);
  const results = useMemo(
    () => ({
      A: { snapshot: calcAnomaly(state.A.snapshot), live: calcAnomaly(state.A.live) },
      B: { snapshot: calcAnomaly(state.B.snapshot), live: calcAnomaly(state.B.live) },
    }),
    [state.A, state.B],
  );
  const result = results[state.side][state.mode];

  const copyMode = (from: AnomalyMode, to: AnomalyMode) => {
    setState((prev) => ({
      ...prev,
      [prev.side]: { ...prev[prev.side], [to]: { ...prev[prev.side][from] } },
    }));
    flash(`${from === 'snapshot' ? '스냅샷' : '실시간'} 값을 ${to === 'snapshot' ? '스냅샷' : '실시간'}에 복사했습니다.`);
  };

  return (
    <div className="damage-calc">
      <div className="damage-inputs">
        <ImportBar
          presetName={activePreset?.name}
          diskLabel={`${disk.slot}번 · ${mainStatLabel(disk.mainStat)}`}
          onPreset={() => {
            if (!activePreset) return;
            setState((prev) => ({
              ...prev,
              [prev.side]: {
                ...prev[prev.side],
                [prev.mode]: applyPresetToAnomaly(prev[prev.side][prev.mode], activePreset),
              },
            }));
            flash(`${activePreset.name} 프리셋의 공격력·이상 마스터리·이상 장악력·관통률을 불러왔습니다.`);
          }}
          onDisk={() => {
            setState((prev) => ({
              ...prev,
              [prev.side]: {
                ...prev[prev.side],
                [prev.mode]: applyDiskToAnomaly(prev[prev.side][prev.mode], disk),
              },
            }));
            flash('현재 디스크의 공격력·이상 마스터리·관통 수치를 더했습니다. 이미 반영된 값이면 중복되지 않게 확인하세요.');
          }}
        />
        <RoleHeader title="이상 계산기" note="이상 마스터리·이상 피해 증가 배율·변이 계수·그로기 약화 배율·받는 피해·이상 계수를 순서대로 곱합니다." />
        <Card title="딜러 A/B · 스냅샷/실시간" subtitle="A/B 각각 스냅샷과 실시간 값을 따로 보관합니다. 현재 선택한 조합을 편집합니다.">
          <div className="stack">
            <div className="row-between">
              <Segment
                ariaLabel="이상 딜러 선택"
                value={state.side}
                options={[
                  { value: 'A', label: '딜러 A' },
                  { value: 'B', label: '딜러 B' },
                ]}
                onChange={(side) => setState((prev) => ({ ...prev, side }))}
              />
              <Segment
                ariaLabel="스냅샷/실시간 선택"
                value={state.mode}
                options={[
                  { value: 'snapshot', label: '스냅샷' },
                  { value: 'live', label: '실시간' },
                ]}
                onChange={(mode) => setState((prev) => ({ ...prev, mode }))}
              />
            </div>
            <div className="btn-row">
              <Button size="sm" variant="ghost" onClick={() => copyMode('snapshot', 'live')}>
                스냅샷 → 실시간
              </Button>
              <Button size="sm" variant="ghost" onClick={() => copyMode('live', 'snapshot')}>
                실시간 → 스냅샷
              </Button>
              <Chip tone="unconfirmed">현재: {state.side} · {state.mode === 'snapshot' ? '스냅샷' : '실시간'}</Chip>
            </div>
            <div className="damage-compare-mini">
              {(['A', 'B'] as const).map((side) => (
                <div key={side} className="damage-mini-row">
                  <strong>{side}</strong>
                  <span className={state.side === side && state.mode === 'snapshot' ? 'active' : ''}>스냅샷 {nf(results[side].snapshot.damage)}</span>
                  <span className={state.side === side && state.mode === 'live' ? 'active' : ''}>실시간 {nf(results[side].live.damage)}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>
        <Card title="공격력·방어·관통" subtitle="공격력과 방어계수는 강공과 같은 시트 공식을 사용합니다.">
          <div className="damage-grid">
            <NumField label="캐릭터 기초 공격력" value={current.charAtk} onChange={(n) => patch('charAtk', n)} />
            <NumField label="엔진 기본 공격력" value={current.engineAtk} onChange={(n) => patch('engineAtk', n)} />
            <NumField label="엔진 공격력%" value={current.engineAtkPct} onChange={(n) => patch('engineAtkPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="디스크 공격력%" value={current.diskAtkPct} onChange={(n) => patch('diskAtkPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="디스크 고정 공격력(줄)" value={current.diskFlatAtkLines} onChange={(n) => patch('diskFlatAtkLines', n)} max={20} hint="1줄=19" />
            <NumField label="공격력% 버프" value={current.atkPctBuff} onChange={(n) => patch('atkPctBuff', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="고정 공격력 버프" value={current.flatAtkBuff} onChange={(n) => patch('flatAtkBuff', n)} />
            <NumField label="적 방어력" value={current.enemyDef} onChange={(n) => patch('enemyDef', n)} step={0.1} decimals={2} />
            <NumField label="방어력 증가%" value={current.defIncreasePct} onChange={(n) => patch('defIncreasePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="방어력 감소%" value={current.defDecreasePct} onChange={(n) => patch('defDecreasePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="관통률" value={current.penRatePct} onChange={(n) => patch('penRatePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="관통 수치" value={current.penFlat} onChange={(n) => patch('penFlat', n)} step={0.1} decimals={2} />
            <NumField label="마을 공격력 직접 입력" value={current.manualTownAtk ?? 0} onChange={(n) => patch('manualTownAtk', n)} hint="0이면 자동 계산" />
            <NumField label="전투 공격력 직접 입력" value={current.manualCombatAtk ?? 0} onChange={(n) => patch('manualCombatAtk', n)} hint="0이면 자동 계산" />
          </div>
        </Card>
        <Card title="피해 증가·이상 피해 증가·저항" subtitle="이상 피해 증가는 유형별 최종 배율(예: 풍화난개 2.443)을 사용합니다. 도우미에서 계산해 적용할 수 있습니다.">
          <div className="damage-grid">
            <NumField label="딜러 자체 피해 증가" value={current.selfDmgPct} onChange={(n) => patch('selfDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="서포터 1 피해 증가 버프" value={current.support1DmgPct} onChange={(n) => patch('support1DmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="서포터 2 피해 증가 버프" value={current.support2DmgPct} onChange={(n) => patch('support2DmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="강습 피해 증가 버프" value={current.assaultDmgPct} onChange={(n) => patch('assaultDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="기타 피해 증가 버프" value={current.otherDmgPct} onChange={(n) => patch('otherDmgPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="이상 피해 증가 배율" value={current.anomalyDmgMult} onChange={(n) => patch('anomalyDmgMult', n)} step={0.001} decimals={4} suffix="×" hint="예: 풍화난개 2.443" />
            <ResistanceField value={current.baseResPct} onChange={(n) => patch('baseResPct', n)} />
            <NumField label="속성 저항 감소" value={current.resDownPct} onChange={(n) => patch('resDownPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="속성 저항 무시" value={current.resIgnorePct} onChange={(n) => patch('resIgnorePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="강습 속성 저항 감소" value={current.assaultResDownPct ?? 0} onChange={(n) => patch('assaultResDownPct', n)} step={0.1} decimals={2} suffix="%" hint="속성 저항 감소와 합산" />
          </div>
        </Card>
        <Card title="이상 피해 유형별 추가 보너스" subtitle="해당하는 유형만 입력하세요. 최종 이상 피해 증가 배율과 별도로 합산됩니다.">
          <div className="damage-grid">
            <NumField label="이상 피해 증가" value={current.bonusAnomalyPct ?? 0} onChange={(n) => patch('bonusAnomalyPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="혼돈 피해 증가" value={current.bonusChaosPct ?? 0} onChange={(n) => patch('bonusChaosPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="강습 이상 피해 증가" value={current.bonusAssaultAnomalyPct ?? 0} onChange={(n) => patch('bonusAssaultAnomalyPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="강습 혼돈 피해 증가" value={current.bonusAssaultChaosPct ?? 0} onChange={(n) => patch('bonusAssaultChaosPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="난개 피해 증가" value={current.bonusNanGaePct ?? 0} onChange={(n) => patch('bonusNanGaePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="난류 피해 증가" value={current.bonusNanRyuPct ?? 0} onChange={(n) => patch('bonusNanRyuPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="연소 피해 증가" value={current.bonusBurnPct ?? 0} onChange={(n) => patch('bonusBurnPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="침식 피해 증가" value={current.bonusCorrosionPct ?? 0} onChange={(n) => patch('bonusCorrosionPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="감전 피해 증가" value={current.bonusShockPct ?? 0} onChange={(n) => patch('bonusShockPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="쇄빙 피해 증가" value={current.bonusShatterPct ?? 0} onChange={(n) => patch('bonusShatterPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="풍화 피해 증가" value={current.bonusWindPct ?? 0} onChange={(n) => patch('bonusWindPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="강타 피해 증가" value={current.bonusStrikePct ?? 0} onChange={(n) => patch('bonusStrikePct', n)} step={0.1} decimals={2} suffix="%" />
          </div>
        </Card>
        <Card title="이상 마스터리·이상 장악력·레벨·변이" subtitle="이상 마스터리 배율 = 이상 마스터리/100, 레벨 계수 = 1+(레벨-1)/59. 이상 장악력은 축적 효율 참고 수치입니다.">
          <div className="damage-grid">
            <NumField label="마을 이상 마스터리" value={current.baseMastery} onChange={(n) => patch('baseMastery', n)} step={0.1} decimals={2} />
            <NumField label="자체 버프 이상 마스터리" value={current.selfMastery} onChange={(n) => patch('selfMastery', n)} step={0.1} decimals={2} />
            <NumField label="파티 버프 이상 마스터리" value={current.partyMastery} onChange={(n) => patch('partyMastery', n)} step={0.1} decimals={2} />
            <NumField label="강습 버프 이상 마스터리" value={current.assaultMastery} onChange={(n) => patch('assaultMastery', n)} step={0.1} decimals={2} />
            <NumField label="공격자 레벨" value={current.level} onChange={(n) => patch('level', n)} min={1} max={80} />
            <NumField label="루멘 속성 이상 마스터리" value={current.lumenMastery} onChange={(n) => patch('lumenMastery', n)} step={0.1} decimals={2} hint="루멘 편성 시" />
            <NumField label="이상 마스터리 1pt당 증가" value={current.masteryPerPoint} onChange={(n) => patch('masteryPerPoint', n)} step={0.001} decimals={4} />
            <NumField label="추가 변이 계수" value={current.extraVariationPct} onChange={(n) => patch('extraVariationPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="기본 이상 장악력" value={current.baseAnomalyMastery ?? 0} onChange={(n) => patch('baseAnomalyMastery', n)} step={0.1} decimals={2} hint="축적 효율 참고 수치" />
            <NumField label="이상 장악력%" value={current.anomalyMasteryPct ?? 0} onChange={(n) => patch('anomalyMasteryPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="자체 버프 이상 장악력" value={current.selfAnomalyMastery ?? 0} onChange={(n) => patch('selfAnomalyMastery', n)} step={0.1} decimals={2} />
            <NumField label="파티 버프 이상 장악력" value={current.partyAnomalyMastery ?? 0} onChange={(n) => patch('partyAnomalyMastery', n)} step={0.1} decimals={2} />
            <NumField label="강습 버프 이상 장악력" value={current.assaultAnomalyMastery ?? 0} onChange={(n) => patch('assaultAnomalyMastery', n)} step={0.1} decimals={2} />
            <div className="field">
              <span className="field-label">루멘 편성</span>
              <Toggle label="루멘 편성여부" checked={current.lumenEnabled} onChange={(b) => patch('lumenEnabled', b)} />
            </div>
          </div>
        </Card>
        <Card title="그로기 약화 배율·받는 피해·이상 계수" subtitle="그로기일 때만 (기본+추가 그로기 약화 배율)/100을 적용합니다.">
          <div className="damage-grid">
            <div className="field">
              <span className="field-label">그로기 여부</span>
              <Toggle label="그로기" checked={current.groggy} onChange={(b) => patch('groggy', b)} />
            </div>
            <NumField label="기본 그로기 약화 배율" value={current.baseGrompyPct} onChange={(n) => patch('baseGrompyPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="추가 그로기 약화 배율" value={current.addGrompyPct} onChange={(n) => patch('addGrompyPct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="받는 피해 증가" value={current.receivedIncreasePct} onChange={(n) => patch('receivedIncreasePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="받는 피해 감소" value={current.receivedDecreasePct} onChange={(n) => patch('receivedDecreasePct', n)} step={0.1} decimals={2} suffix="%" />
            <NumField label="이상 계수%" value={current.anomalyCoefPct} onChange={(n) => patch('anomalyCoefPct', n)} step={0.1} decimals={2} suffix="%" hint="예: 635%" />
            <NumField label="추가 배율" value={current.additionalMultiplier} onChange={(n) => patch('additionalMultiplier', n)} step={0.01} decimals={3} suffix="×" />
          </div>
        </Card>
        <Card title="이상 계수·추가 배율 도우미" subtitle="시트의 유형별 기본 배율과 잔여시간 계수를 사용합니다. 잔여시간은 보너스를 더한 뒤 내림 처리됩니다.">
          <div className="damage-grid">
            <Field label="계산 방식">
              <select
                className="select"
                value={helper.mode}
                onChange={(e) => setHelper((prev) => ({ ...prev, mode: e.target.value as AnomalyHelperInput['mode'] }))}
                aria-label="이상 계수 계산 방식"
              >
                {['속성이상', '혼돈', '서리', '난류', '난개', '광휘'].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="속성">
              <select
                className="select"
                value={helper.attribute}
                onChange={(e) => setHelper((prev) => ({ ...prev, attribute: e.target.value as AnomalyAttribute }))}
                aria-label="이상 속성"
              >
                {ANOMALY_ATTRIBUTES.map((a) => (
                  <option key={a} value={a}>
                    {a} (기본 {ANOMALY_ATTRIBUTE_BASE[a]}%)
                  </option>
                ))}
              </select>
            </Field>
            <NumField label="잔여시간(초)" value={helper.seconds} onChange={(n) => setHelper((prev) => ({ ...prev, seconds: n }))} step={0.1} decimals={1} hint={`내림 → ${helperResult.seconds}초`} />
            <NumField label="지속시간 보너스(초)" value={helper.bonusSeconds ?? 0} onChange={(n) => setHelper((prev) => ({ ...prev, bonusSeconds: n }))} step={0.1} decimals={1} hint="버니스 +3 · 아리아 +3 · 리나 +3 · 제인 +5" />
            <NumField label="추가 계수%" value={helper.extraPct} onChange={(n) => setHelper((prev) => ({ ...prev, extraPct: n }))} step={0.1} decimals={2} suffix="%" />
            <Field label="난개 캐릭터 보정">
              <select
                className="select"
                value={helper.nanGaeCharacter ?? '직접 입력'}
                onChange={(e) => setHelper((prev) => ({ ...prev, nanGaeCharacter: e.target.value as NanGaeCharacter, mode: '난개' }))}
                aria-label="난개 캐릭터"
              >
                {NANGAE_CHARACTERS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="난개 속성">
              <select
                className="select"
                value={helper.nanGaeAttribute ?? helper.attribute}
                onChange={(e) => setHelper((prev) => ({ ...prev, nanGaeAttribute: e.target.value as AnomalyAttribute }))}
                aria-label="난개 속성"
              >
                {ANOMALY_ATTRIBUTES.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </Field>
            <NumField label="난개 이상 마스터리" value={helper.nanGaeStat ?? 0} onChange={(n) => setHelper((prev) => ({ ...prev, nanGaeStat: n }))} step={0.1} decimals={2} hint="아리아·비비안은 10pt당 보정" />
            <NumField label="난개 최종 계수%" value={helper.nanGaeCoefPct} onChange={(n) => setHelper((prev) => ({ ...prev, nanGaeCoefPct: n }))} step={0.1} decimals={3} suffix="%" hint="직접 입력 캐릭터에 사용" />
            <NumField label="광휘 기본 배율%" value={helper.glimmerBasePct ?? 0} onChange={(n) => setHelper((prev) => ({ ...prev, glimmerBasePct: n }))} step={0.1} decimals={2} suffix="%" hint="0이면 난개 최종 계수% 값을 사용" />
            <NumField label="광휘 이상 마스터리" value={helper.glimmerMastery ?? 0} onChange={(n) => setHelper((prev) => ({ ...prev, glimmerMastery: n }))} step={0.1} decimals={2} hint="1pt당 0.2%" />
            <div className="field">
              <span className="field-label">4돌 여부</span>
              <Toggle label="4돌" checked={helper.fourSet} onChange={(b) => setHelper((prev) => ({ ...prev, fourSet: b }))} />
              <span className="field-hint">시트 기준 4돌 +12%는 광휘 모드에만 적용됩니다.</span>
            </div>
            <NumField label="추가 배율" value={helperExtraMultiplier.value} onChange={(n) => setHelperExtraMultiplier({ value: n })} step={0.01} decimals={3} suffix="×" />
          </div>
          <div className="chip-row" style={{ marginTop: 8 }}>
            {NANGAE_PRESETS.map((p) => (
              <Chip
                key={p.name}
                active={
                  helper.mode === '난개' &&
                  (helper.nanGaeCharacter ?? '직접 입력') === '직접 입력' &&
                  helper.nanGaeCoefPct === p.coefficientPct
                }
                onClick={() =>
                  setHelper((prev) => ({
                    ...prev,
                    mode: '난개',
                    nanGaeCharacter: '직접 입력',
                    nanGaeCoefPct: p.coefficientPct,
                  }))
                }
              >
                {p.name} {p.coefficientPct}%
              </Chip>
            ))}
          </div>
          <div className="hint-box" style={{ marginTop: 10 }}>
            <div className="row-between">
              <span>계산 결과</span>
              <strong>{nf(helperResult.coefficientPct, 3)}% · 추가배율 ×{nf(helperExtraMultiplier.value, 3)}</strong>
            </div>
            <p className="field-hint" style={{ marginTop: 4 }}>
              {helperResult.note}
              {helperResult.fourSetBonusPct ? ` · 4돌 +${helperResult.fourSetBonusPct}%` : ''}
            </p>
            <div className="btn-row" style={{ marginTop: 8 }}>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setState((prev) => ({
                    ...prev,
                    [prev.side]: {
                      ...prev[prev.side],
                      [prev.mode]: {
                        ...prev[prev.side][prev.mode],
                        anomalyCoefPct: helperResult.coefficientPct,
                        additionalMultiplier: helperExtraMultiplier.value,
                      },
                    },
                  }));
                  flash(` ${state.side} · ${state.mode === 'snapshot' ? '스냅샷' : '실시간'}에 이상계수 ${nf(helperResult.coefficientPct, 3)}%를 적용했습니다.`);
                }}
              >
                현재 딜러에 적용
              </Button>
            </div>
          </div>
        </Card>
      </div>
      <div className="damage-side">
        <ResultCard
          result={result}
          title={`${state.side} · ${state.mode === 'snapshot' ? '스냅샷' : '실시간'} 결과`}
          onSample={() => {
            setState((prev) => ({
              ...prev,
              [prev.side]: {
                snapshot: prev.side === 'A' ? ANOMALY_SAMPLE_A : ANOMALY_SAMPLE_B,
                live: prev.side === 'A' ? ANOMALY_SAMPLE_A : ANOMALY_SAMPLE_B,
              },
            }));
            flash(`${state.side} 이상 시트 샘플을 불러왔습니다.`);
          }}
          onReset={() => {
            setState(DEFAULT_ANOMALY_STATE);
            flash('이상 입력을 시트 샘플로 초기화했습니다.');
          }}
          onSave={(slot) => onSave(slot, result, `이상 ${state.side} ${slot}`)}
        />
      </div>
    </div>
  );
}

// ============================================================
// 강습전
// ============================================================

interface AssaultModeState {
  mode: AssaultMode;
  season: number;
  bossIndex: number;
  bossHp: number;
  currentDamage: number;
  operationScore: number;
}

const DEFAULT_SEASON_STATE: AssaultModeState = {
  mode: 'normal',
  season: 12,
  bossIndex: 0,
  bossHp: ASSAULT_SEASONS[11].bosses[0].hp,
  currentDamage: 0,
  operationScore: 5000,
};

function AssaultSeasonCalculator() {
  const { flash } = useStore();
  const [v, setV] = useStored<AssaultModeState>('diski.damage.season.v2', DEFAULT_SEASON_STATE);
  const season = ASSAULT_SEASONS.find((s) => s.season === v.season) ?? ASSAULT_SEASONS[0];
  const boss = season.bosses[Math.min(v.bossIndex, season.bosses.length - 1)];
  const result = useMemo(() => calcAssaultScore(v), [v]);
  const bands = assaultBands(v.mode);

  const selectBoss = (index: number) => {
    const next = season.bosses[index];
    setV((prev) => ({ ...prev, bossIndex: index, bossHp: next?.hp ?? prev.bossHp }));
  };

  return (
    <div className="damage-calc">
      <div className="damage-inputs">
        <RoleHeader title="강습전 계산기" note="노말/절망 누적 체력% 구간표로 피해 점수를 계산하고 조작 점수를 더합니다." />
        <Card title="모드·보스" subtitle="시즌 1~12 프리셋 또는 직접 입력을 사용할 수 있습니다.">
          <div className="stack">
            <Segment
              ariaLabel="강습 모드"
              value={v.mode}
              options={[
                { value: 'normal', label: '노말' },
                { value: 'despair', label: '절망' },
              ]}
              onChange={(mode) => setV((prev) => ({ ...prev, mode }))}
            />
            <div className="grid grid-2">
              <Field label="시즌">
                <select
                  className="select"
                  value={v.season}
                  onChange={(e) => {
                    const seasonNo = Number(e.target.value);
                    const s = ASSAULT_SEASONS.find((x) => x.season === seasonNo) ?? ASSAULT_SEASONS[0];
                    setV((prev) => ({ ...prev, season: seasonNo, bossIndex: 0, bossHp: s.bosses[0].hp }));
                  }}
                  aria-label="강습 시즌"
                >
                  {ASSAULT_SEASONS.map((s) => (
                    <option key={s.season} value={s.season}>
                      시즌 {s.season}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="보스">
                <select className="select" value={v.bossIndex} onChange={(e) => selectBoss(Number(e.target.value))} aria-label="강습 보스">
                  {season.bosses.map((b, idx) => (
                    <option key={`${b.name}-${idx}`} value={idx}>
                      {b.name} · {nf(b.hp)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="damage-grid">
              <NumField
                label="보스 체력"
                value={v.bossHp}
                onChange={(n) => setV((prev) => ({ ...prev, bossHp: n }))}
                hint={
                  Math.abs(v.bossHp - boss.hp) > 0.5
                    ? `직접 입력 · ${boss.name} 프리셋 ${nf(boss.hp)}`
                    : `${boss.name} 프리셋과 동일`
                }
              />
              <NumField label="현재 딜량" value={v.currentDamage} onChange={(n) => setV((prev) => ({ ...prev, currentDamage: n }))} />
              <NumField label="조작 점수" value={v.operationScore} onChange={(n) => setV((prev) => ({ ...prev, operationScore: n }))} />
            </div>
            <div className="btn-row">
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setV({
                    mode: 'normal',
                    season: 12,
                    bossIndex: 0,
                    bossHp: 193367299,
                    currentDamage: 172881739,
                    operationScore: 5000,
                  })
                }
              >
                노말 시트 샘플
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setV({
                    mode: 'despair',
                    season: 12,
                    bossIndex: 0,
                    bossHp: 360736662,
                    currentDamage: 236794590,
                    operationScore: 5000,
                  })
                }
              >
                절망 시트 샘플
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setV(DEFAULT_SEASON_STATE);
                  flash('강습전 입력을 초기화했습니다.');
                }}
              >
                입력 초기화
              </Button>
            </div>
          </div>
        </Card>
        <Card title="점수 구간표" subtitle={`${v.mode === 'normal' ? '노말' : '절망'} · 누적 체력% 구간별 피해 점수`}>
          <div className="damage-band-table">
            {bands.map((b, idx) => (
              <div className="damage-band-row" key={b.thresholdPct}>
                <span>{(b.thresholdPct * 100).toFixed(1)}%</span>
                <strong>{nf(b.score)}</strong>
                <span className="muted">{idx === 0 ? '시작' : ''}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <div className="damage-side">
        <Card title="예상 총점" subtitle={`${v.mode === 'normal' ? '노말' : '절망'} 기준 · 10000점 만점`} right={<Chip tone="est">시트 점수표</Chip>}>
          <div className="damage-result-number">{nf(result.normalizedScore)}</div>
          <p className="damage-result-sub">종합 점수 (1~10000) · 원본 {nf(result.totalScore)}점</p>
          <div className="stat-grid" style={{ marginTop: 10 }}>
            <Stat label="깎은 체력" value={`${(result.damagePct * 100).toFixed(2)}%`} />
            <Stat label="피해 점수" value={nf(result.damageScore)} />
            <Stat label="조작 점수" value={nf(v.operationScore)} />
            <Stat label="보스 체력" value={nf(v.bossHp)} />
            <Stat label="원본 총점" value={nf(result.totalScore)} />
          </div>
          <p className="field-hint" style={{ marginTop: 10 }}>
            깎은 체력% = 현재 딜량 / 보스 체력. 피해 점수는 시트의 누적 구간표를 선형 보간하며, 구간 시작 전에는 0점입니다.
          </p>
        </Card>
      </div>
    </div>
  );
}

// ============================================================
// 비교기
// ============================================================

function DamageCompare({
  slots,
  setSlots,
}: {
  slots: SlotState;
  setSlots: React.Dispatch<React.SetStateAction<SlotState>>;
}) {
  const { flash } = useStore();
  const a = slots.A.damage;
  return (
    <div className="stack">
      <RoleHeader title="데미지 비교기" note="A를 기준으로 (표기 데미지 / A 표기 데미지) × 100을 계산합니다." />
      <Card title="A/B/C/D 슬롯" subtitle="계산기 결과의 A~D 버튼으로 저장하거나 직접 입력할 수 있습니다.">
        <div className="compare-grid">
          {COMPARE_SLOTS.map((slot) => (
            <div className="compare-card" key={slot}>
              <div className="row-between">
                <strong>{slot}</strong>
                <span className="chip">{slot === 'A' ? '기준' : `${nf(comparePercent(slots[slot].damage, a) ?? 0, 2)}%`}</span>
              </div>
              <Field label="라벨">
                <input
                  className="input"
                  value={slots[slot].label}
                  onChange={(e) => setSlots((prev) => ({ ...prev, [slot]: { ...prev[slot], label: e.target.value } }))}
                  aria-label={`${slot} 라벨`}
                />
              </Field>
              <NumField
                label="표기 데미지"
                value={slots[slot].damage}
                onChange={(n) => setSlots((prev) => ({ ...prev, [slot]: { ...prev[slot], damage: n } }))}
              />
            </div>
          ))}
        </div>
        <div className="btn-row" style={{ marginTop: 10 }}>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setSlots(DEFAULT_SLOTS);
              flash('비교기 슬롯을 시트 샘플로 초기화했습니다.');
            }}
          >
            샘플 초기화
          </Button>
        </div>
      </Card>
    </div>
  );
}

// ============================================================
// 화면
// ============================================================

export default function DamageScreen() {
  const { flash } = useStore();
  const [tab, setTab] = useState<DamageTab>('assault');
  const [slots, setSlots] = useStored<SlotState>('diski.damage.slots.v2', DEFAULT_SLOTS);
  const saveSlot = (slot: CompareSlot, result: DamageResult, label: string) => {
    setSlots((prev) => ({ ...prev, [slot]: { label, damage: result.damage } }));
    flash(`비교기 ${slot} 슬롯에 ${nf(result.damage)}을 저장했습니다. (${label})`);
  };

  const activeTab = TABS.find((t) => t.id === tab) ?? TABS[0];

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>데미지·강습 계산기</h1>
          <p>시트 기준 강공·명파·단조·이상 계산, A/B/C/D 비교, 노말/절망 강습 점수를 한 화면에서 계산합니다.</p>
        </div>
        <div className="chip-row">
          <Chip tone="unconfirmed">공식 수식 아님 · 시트 기준</Chip>
          <Chip tone="est">표기 데미지 올림</Chip>
        </div>
      </div>

      <div className="damage-summary" aria-label="현재 계산기 요약">
        <div className="damage-summary-main">
          <span className="chip">현재 탭 · {activeTab.label}</span>
          <p>{activeTab.note}</p>
        </div>
        <div className="damage-summary-slots">
          {COMPARE_SLOTS.map((slot) => (
            <span key={slot} className={slot === 'A' ? 'damage-summary-slot base' : 'damage-summary-slot'}>
              <b>{slot}</b> {nf(slots[slot].damage)}
              {slot !== 'A' && <small>{nf(comparePercent(slots[slot].damage, slots.A.damage) ?? 0, 1)}%</small>}
            </span>
          ))}
        </div>
      </div>

      <div className="damage-tabs" role="tablist" aria-label="데미지 계산기 종류">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`damage-tab ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            <strong>{t.label}</strong>
            <small>{t.note}</small>
          </button>
        ))}
      </div>

      <div className="hint-box">
        <b>{activeTab.label}</b> · {activeTab.note} · 입력값은 이 브라우저에 자동 저장됩니다. 시트 샘플은 각 계산기의
        <b> 시트 샘플</b> 버튼으로 복원할 수 있습니다.
      </div>

      {tab === 'assault' ? <AssaultCalculator onSave={saveSlot} /> : null}
      {tab === 'myeongpa' ? <MyeongpaCalculator onSave={saveSlot} /> : null}
      {tab === 'danjo' ? <DanjoCalculator onSave={saveSlot} /> : null}
      {tab === 'anomaly' ? <AnomalyCalculator onSave={saveSlot} /> : null}
      {tab === 'season' ? <AssaultSeasonCalculator /> : null}
      {tab === 'compare' ? <DamageCompare slots={slots} setSlots={setSlots} /> : null}

      <p className="footer-note">
        데미지 계산은 공유 시트의 공식과 샘플을 기준으로 하며, 인게임 공식·서버 데이터와 다를 수 있습니다. 적 방어력·속성 저항·그로기 약화 배율 등은
        사용자가 입력한 값으로 계산합니다. 표기 데미지는 최종값을 올림합니다.
      </p>
    </div>
  );
}
