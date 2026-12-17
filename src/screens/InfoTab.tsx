import React from 'react';
import { Card } from '../components/ui';
import EfficiencyTable from '../components/EfficiencyTable';
import { ETHEREAL_INFO } from '../lib/data/etherealInfo';

const NUM = (v: number) => v.toLocaleString('ko-KR');

const STAT_ROWS = [
  { stat: 'HP', meaning: '체력. 0이 되면 쓰러집니다.' },
  { stat: 'ATK', meaning: '공격력. 피해 계산의 기본값입니다.' },
  { stat: 'DEF', meaning: '방어력. 받는 피해를 줄입니다.' },
  { stat: 'Impact', meaning: '그로기 수치를 채우는 속도입니다.' },
  { stat: 'CRIT Rate', meaning: '치명타 확률입니다.' },
  { stat: 'CRIT DMG', meaning: '치명타 피해 배율입니다.' },
  { stat: 'PEN', meaning: '적 방어력을 고정 수치로 무시합니다.' },
  { stat: 'PEN Ratio', meaning: '적 방어력을 비율로 무시합니다.' },
  { stat: 'Anomaly Mastery', meaning: '속성 이상 축적 속도입니다.' },
  { stat: 'Anomaly Proficiency', meaning: '속성 이상 피해량입니다.' },
  { stat: 'Energy Regen', meaning: '에너지 자동 회복 속도입니다.' },
];

const ANOMALY_ROWS = [
  { attr: '물리', effect: 'Assault: 큰 피해 + Flinch(그로기 수치 증가)' },
  { attr: '불', effect: 'Burn: 10초 동안 지속 피해' },
  { attr: '얼음', effect: 'Freeze: 행동 정지 + Shatter 피해' },
  { attr: '전기', effect: 'Shock: 공격 시 추가 전기 피해' },
  { attr: '에테르', effect: 'Corruption: 공격 시 추가 에테르 피해' },
  { attr: '바람', effect: 'Windswept: 행동 중단 + 바람 피해 증가' },
];

export default function InfoTab() {
  return (
    <div className="stack">
      <Card title="정보" subtitle="ZZZ 계산과 전투에 쓰는 참고 데이터입니다.">
        <p className="field-hint" style={{ margin: 0 }}>
          수치는 ZZZ 3.4~3.5 기준입니다. 게임 패치로 바뀌면 값을 직접 고쳐 주세요.
        </p>
      </Card>

      <EfficiencyTable />

      <Card title="에테리얼 정보" subtitle="Nanoka 기준 에테리얼 데이터입니다. (전체 목록: zzz.nanoka.cc/monster)">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>보스</th>
                <th className="num">HP (Lv.70)</th>
                <th className="num">ATK</th>
                <th className="num">방어력</th>
                <th className="num">그로기</th>
                <th className="num">이상 축적</th>
                <th>약점</th>
                <th>저항</th>
              </tr>
            </thead>
            <tbody>
              {ETHEREAL_INFO.map((boss) => (
                <tr key={boss.id}>
                  <td>{boss.name}</td>
                  <td className="num">{NUM(boss.hp)}</td>
                  <td className="num">{NUM(boss.atk)}</td>
                  <td className="num">{boss.defense}</td>
                  <td className="num">{NUM(boss.stun)}</td>
                  <td className="num">{boss.anomaly}</td>
                  <td>{boss.weakness}</td>
                  <td>{boss.resistance}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="기본 스탯 설명" subtitle="ZZZ 에이전트 스탯 의미">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>스탯</th>
                <th>의미</th>
              </tr>
            </thead>
            <tbody>
              {STAT_ROWS.map((row) => (
                <tr key={row.stat}>
                  <td>{row.stat}</td>
                  <td>{row.meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="속성 이상 효과" subtitle="각 속성 이상 발동 시 효과">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>속성</th>
                <th>효과</th>
              </tr>
            </thead>
            <tbody>
              {ANOMALY_ROWS.map((row) => (
                <tr key={row.attr}>
                  <td>{row.attr}</td>
                  <td>{row.effect}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
