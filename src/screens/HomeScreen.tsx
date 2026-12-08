import React from 'react';
import { Button, Card, Empty, Stat } from '../components/ui';
import { navigate } from '../lib/router';
import { resolveTarget } from '../lib/hits';
import { fmtDateTime } from '../lib/format';
import { useActivePreset, useStore } from '../store/store';

export default function HomeScreen() {
  const { data, createPreset, flash } = useStore();
  const preset = useActivePreset();
  const bestScore = data.records.length ? Math.max(...data.records.map((r) => r.finalScore)) : 0;
  const goalRate = data.records.length
    ? data.records.filter((r) => r.goalAchieved).length / data.records.length
    : 0;

  const startPreset = () => {
    const p = createPreset();
    navigate(`presets/${p.id}`);
    flash('프리셋을 만들었습니다. 이름과 기초 스탯을 입력하세요.');
  };

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Diski.net</h1>
          <p>드라이브 디스크 강화 판단 보조 · 가상 시뮬레이션 · 인게임 데이터 미연동</p>
        </div>
      </div>

      <div className="banner">
        <span aria-hidden="true">⚠</span>
        <div>
          <b>확률·기대값은 추정 모델입니다.</b> 부옵션 등장/롤 배정 가중치와 관통·방어 피해 공식은 공식 확인되지 않아
          균등 가정 및 파라미터 모델을 사용합니다. 결과를 실제 게임 공식 통계로 해석하지 마세요. 세트 효과 수치는 저장하지
          않습니다(미확인).
        </div>
      </div>

      {!preset ? (
        <Card title="시작하기" subtitle="프리셋을 먼저 만들면 계산기·플래너·시뮬레이션이 목표 명중을 자동으로 사용합니다.">
          <Empty
            title="아직 캐릭터 프리셋이 없습니다"
            desc="캐릭터 이름, 기초 스탯, 유효 옵션, 슬롯별 목표 유효 명중을 설정하세요."
            action={
              <>
                <Button variant="primary" onClick={startPreset}>
                  새 프리셋 만들기
                </Button>
                <Button variant="ghost" onClick={() => navigate('presets')}>
                  프리셋 화면으로
                </Button>
              </>
            }
          />
        </Card>
      ) : (
        <Card
          title={`활성 프리셋 · ${preset.name}`}
          subtitle={
            preset.targetMode === 'uniform'
              ? `목표 유효 명중: 전체 동일 ${preset.uniformTarget}`
              : `목표 유효 명중(슬롯별): ${preset.slotTargets.join(' · ')}`
          }
          right={
            <>
              <Button size="sm" onClick={() => navigate(`presets/${preset.id}`)}>
                수정
              </Button>
              <Button size="sm" variant="primary" onClick={() => navigate('calculator')}>
                계산기로
              </Button>
            </>
          }
        >
          <div className="stat-grid">
            <Stat label="기초 공격력" value={preset.base.atk} />
            <Stat label="기초 HP" value={preset.base.hp} />
            <Stat label="기초 방어력" value={preset.base.def} />
            <Stat label="기본 관통 / 관통률" value={`${preset.base.penFlat} / ${preset.base.penRate}%`} />
          </div>
          <div className="chip-row" style={{ marginTop: 10 }}>
            {preset.valid.map((v) => (
              <span className="chip chip-ok" key={v}>
                유효 · {v === 'critRate' ? '치확' : v === 'critDmg' ? '치피' : v === 'atkPct' ? '공%' : v === 'atkFlat' ? '공격' : v === 'hpPct' ? 'HP%' : v === 'hpFlat' ? 'HP' : v === 'defPct' ? '방%' : v === 'defFlat' ? '방어' : v === 'anomalyMastery' ? '이상마' : '관통'}
              </span>
            ))}
          </div>
          <div className="hint-box" style={{ marginTop: 10 }}>
            슬롯 선택 시 적용 목표: 1번 {resolveTarget(preset, 1)} · 2번 {resolveTarget(preset, 2)} · 3번{' '}
            {resolveTarget(preset, 3)} · 4번 {resolveTarget(preset, 4)} · 5번 {resolveTarget(preset, 5)} · 6번{' '}
            {resolveTarget(preset, 6)}
          </div>
        </Card>
      )}

      <div className="grid grid-2">
        <Card title="현재 요약">
          <div className="stat-grid">
            <Stat label="프리셋" value={data.presets.length} />
            <Stat label="저장 기록" value={data.records.length} sub="수동 저장만" />
            <Stat label="누적 시뮬" value={data.meta.totalSimRuns} sub="회차" />
            <Stat label="최고 점수" value={bestScore ? bestScore.toFixed(1) : '데이터 없음'} tone={bestScore ? 'ok' : 'muted'} />
          </div>
          <div className="kv" style={{ marginTop: 8 }}>
            <span>저장 기록 목표 달성률</span>
            <span>{data.records.length ? `${(goalRate * 100).toFixed(1)}%` : '데이터 없음'}</span>
          </div>
          {data.records[0] && (
            <p className="field-hint" style={{ marginTop: 6 }}>
              최근 기록: {data.records[0].name} · {fmtDateTime(data.records[0].createdAt)}
            </p>
          )}
        </Card>

        <Card title="빠른 시작">
          <div className="stack">
            <Button full onClick={() => navigate('calculator')}>
              계산기 — 디스크 판정
            </Button>
            <Button full onClick={() => navigate('planner')}>
              플래너 — 손익분기·스탑 포인트
            </Button>
            <Button full onClick={() => navigate('sim')}>
              시뮬레이션 — 수동/자동/반복
            </Button>
            <Button full variant="ghost" onClick={() => navigate('records')}>
              강화 기록 · 재현
            </Button>
          </div>
        </Card>
      </div>

      <Card title="데이터 안내">
        <ul className="small" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.7 }}>
          <li>모든 데이터는 이 기기의 브라우저 저장소에만 저장됩니다(서버 전송 없음).</li>
          <li>기기 변경 시 설정 → 데이터의 전체 백업(JSON)이 유일한 이전 경로입니다.</li>
          <li>강화 기록은 저장 버튼을 누를 때만 생성됩니다(자동 저장 없음).</li>
        </ul>
      </Card>
    </div>
  );
}
