import React, { useMemo, useState } from 'react';
import { Button, Card, Field } from './ui';
import {
  DEF_SHRED_STEPS,
  EFFICIENCY_DEFENSES,
  PEN_STEPS,
  defenseEfficiencyPoint,
  efficiencyTable,
  formatEfficiency,
} from '../lib/efficiency';

const NUM = (v: number, digits = 0) =>
  Number.isFinite(v) ? v.toLocaleString('ko-KR', { maximumFractionDigits: digits }) : '0';

export default function EfficiencyTable({ defaultEnemyDef = 952.8 }: { defaultEnemyDef?: number }) {
  const [enemyDef, setEnemyDef] = useState(defaultEnemyDef);
  const [defShred, setDefShred] = useState(0);
  const [penFlat, setPenFlat] = useState(36);
  const table = useMemo(() => efficiencyTable(enemyDef), [enemyDef]);
  const point = useMemo(() => defenseEfficiencyPoint(enemyDef, defShred, penFlat), [enemyDef, defShred, penFlat]);

  return (
    <Card
      title="관통·방깎 효율"
      subtitle="같은 방깎 상태에서 관통 9를 더 넣었을 때의 피해 비율입니다. 100.00%면 이미 방어력이 0이라 더 늘어도 피해가 늘지 않습니다."
    >
      <div className="stack">
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          {EFFICIENCY_DEFENSES.map((def) => (
            <Button
              key={def}
              size="sm"
              variant={Math.abs(enemyDef - def) < 0.01 ? 'primary' : 'ghost'}
              onClick={() => setEnemyDef(def)}
            >
              적 방어력 {def}
            </Button>
          ))}
          <span className="field-hint" style={{ margin: 0, alignSelf: 'center' }}>
            공유받은 표와 같은 794 기준입니다.
          </span>
        </div>

        <div className="grid grid-2">
          <Field label="방어력 감소 %" hint="적 방어력을 깎는 파티 버프·디스크 효과를 합쳐 넣으세요.">
            <input
              type="number"
              className="input"
              min={0}
              max={95}
              step={1}
              value={defShred}
              onChange={(e) => setDefShred(Math.max(0, Math.min(95, Number(e.target.value) || 0)))}
            />
          </Field>
          <Field label="관통 수치" hint="관통률%가 아니라 고정 관통 수치입니다.">
            <input
              type="number"
              className="input"
              min={0}
              max={200}
              step={1}
              value={penFlat}
              onChange={(e) => setPenFlat(Math.max(0, Number(e.target.value) || 0))}
            />
          </Field>
        </div>

        <div className="hint-box">
          <div className="small">
            유효 방어력 <b>{NUM(point.effectiveDef, 1)}</b> · 방어 계수{' '}
            <b>{point.multiplier.toFixed(4)}</b> · 방깎·관통 없음 대비{' '}
            <b>{point.relativeToBaseline.toFixed(2)}%</b>
          </div>
          <p className="field-hint" style={{ margin: '4px 0 0' }}>
            표의 숫자는 누적 피해가 아니라 <b>관통 9를 더 넣었을 때 직전 구간보다 얼마나 세지는지</b>입니다. 예를 들어
            952.8 방어력에서 방깎 0%, 관통 0→9는 100.52%이므로 피해가 0.52% 늘어납니다. 방깎이 커질수록 관통의 효율이
            달라지고, 유효 방어력이 0이 되면 100.00%가 됩니다.
          </p>
        </div>

        <div className="table-wrap">
          <table className="table efficiency-table">
            <thead>
              <tr>
                <th>방깎% \ 관통</th>
                {PEN_STEPS.slice(0, -1).map((from, index) => (
                  <th className="num" key={from}>
                    {from}→{PEN_STEPS[index + 1]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DEF_SHRED_STEPS.map((shred) => {
                const row = table.find((r) => r.defShredPct === shred);
                return (
                  <tr key={shred}>
                    <td>{shred}%</td>
                    {row?.cells.map((cell) => (
                      <td className="num" key={`${cell.penFrom}-${cell.penTo}`}>
                        {formatEfficiency(cell.value)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="field-hint" style={{ margin: 0 }}>
          방어력 952.8·476.4 표는 공유받은 두 이미지와 같은 값으로 검증했습니다. 적 방어력 1588은 방어력이 높은 보스용
          선택지입니다.
        </p>
      </div>
    </Card>
  );
}
