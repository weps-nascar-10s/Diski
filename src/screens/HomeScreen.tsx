import React, { useState } from 'react';
import { Button, Card, Empty, Stat } from '../components/ui';
import { CharacterCatalogPicker } from '../components/CatalogPickers';
import { navigate } from '../lib/router';
import { resolveTarget } from '../lib/hits';
import { fmtDateTime } from '../lib/format';
import { makePreset, substatLabel } from '../lib/defs';
import { uid } from '../lib/util';
import { useActivePreset, useStore } from '../store/store';

export default function HomeScreen() {
  const { data, createPreset, upsertPreset, flash } = useStore();
  const preset = useActivePreset();
  const [charOpen, setCharOpen] = useState(false);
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
      <div className="page-head" style={{ paddingBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 'clamp(44px, 9vw, 84px)', lineHeight: 1.05, letterSpacing: '-0.04em' }}>Diski.Net</h1>
          <p style={{ fontSize: 14 }}>드라이브 디스크 강화 판단 보조 · 가상 시뮬레이션 · 인게임 데이터 미연동</p>
        </div>
      </div>

      <Card title="사용 가이드" subtitle="처음 사용한다면 아래 순서대로 진행하세요.">
        <ol className="small" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.8 }}>
          <li><b>프리셋 만들기</b> — 캐릭터 목록에서 캐릭터를 고르거나 빈 프리셋을 만들어 기초 스탯과 유효 부옵션을 입력합니다.</li>
          <li><b>OCR 화면</b> — 디스크 상세 화면을 캡처/카메라로 인식해 종류·슬롯·레벨·주옵션·부옵션을 자동 추출합니다.</li>
          <li><b>계산기</b> — 인식된 디스크를 판정하고 현재 가치와 강화 기대값을 확인합니다.</li>
          <li><b>플래너</b> — 손익분기·스탑 포인트를 계산해 강화 계속/중단을 결정합니다.</li>
          <li><b>시뮬레이션</b> — 수동/자동/반복 시뮬로 강화 경로를 탐색합니다.</li>
          <li><b>강화 기록</b> — 결과를 저장해 누적 통계와 목표 달성률을 추적합니다.</li>
        </ol>
        <div className="hint-box" style={{ marginTop: 10 }}>
          Windows는 게임 창 선택 → 캡처 → 실시간 감지, Android/iOS는 후면 카메라 프리뷰로 디스크 상세 화면을 인식합니다.
          인식 결과는 자동 저장되지 않으며, 계산기 적용 후 필요 시 수동으로 기록합니다.
        </div>
      </Card>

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
            desc="캐릭터 목록에서 이름을 고르면 바로 시작할 수 있습니다. 기초 수치는 비워 두어도 되고, ③ 목표 명중과 ⑥ 육성 가이드·추천 세트를 확인하면 됩니다."
            action={
              <>
                <Button variant="primary" onClick={() => setCharOpen(true)}>
                  캐릭터 목록에서 시작
                </Button>
                <Button variant="ghost" onClick={startPreset}>
                  빈 프리셋 만들기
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
            <Stat label="기초 HP / 공격력" value={`${preset.base.hp || '미입력'} / ${preset.base.atk || '미입력'}`} />
            <Stat label="기초 방어력 / 충격력" value={`${preset.base.def || '미입력'} / ${preset.base.impact || '미입력'}`} />
            <Stat label="치명타 확률 / 피해" value={`${preset.base.critRate || 0}% / ${preset.base.critDmg || 0}%`} />
            <Stat label="관통률 / 에너지 회복" value={`${preset.base.penRate || 0}% / ${preset.base.energyRegen || 0}`} />
          </div>
          <div className="chip-row" style={{ marginTop: 10 }}>
            {preset.valid.map((v) => (
              <span className="chip chip-ok" key={v}>
                유효 · {substatLabel(v)}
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
            <>
              <p className="field-hint" style={{ marginTop: 6 }}>
                최근 기록: {data.records[0].name} · {fmtDateTime(data.records[0].createdAt)}
              </p>
              <div className="btn-row" style={{ marginTop: 6 }}>
                <Button size="sm" variant="ghost" onClick={() => navigate(`records/${data.records[0].id}`)}>
                  최근 기록 열기
                </Button>
                <Button size="sm" variant="ghost" onClick={() => navigate(`records/${data.records[0].id}/replay`)} disabled={!(data.records[0].steps.length > 0 || (data.records[0].history?.length ?? 0) > 0)}>
                  재현
                </Button>
              </div>
            </>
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

      <CharacterCatalogPicker
        open={charOpen}
        onClose={() => setCharOpen(false)}
        onPick={(c) => {
          const p = makePreset(uid('pre'), c.name);
          p.notes = `${c.element} · ${c.role} · ${c.faction}`;
          upsertPreset(p);
          navigate(`presets/${p.id}`);
          flash(`"${c.name}" 프리셋을 만들었습니다. 목표 명중과 추천 세트를 확인하세요.`);
        }}
      />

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
