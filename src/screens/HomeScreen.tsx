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
          <h1 style={{ fontSize: 'clamp(44px, 9vw, 84px)', lineHeight: 1.05, letterSpacing: '-0.04em' }}>Diski</h1>
          <p style={{ fontSize: 14 }}>드라이브 디스크 강화 판단 보조 · 가상 시뮬레이션 · 인게임 데이터 미연동</p>
        </div>
      </div>

      <section className="hero-start" aria-labelledby="hero-title">
        <div className="hero-copy">
          <span className="hero-kicker">처음 오셨나요?</span>
          <h2 id="hero-title">이 순서대로만 하면 됩니다.</h2>
          <p>캐릭터를 고르고, 디스크를 읽고, 결과를 확인하세요. 지금 상태에서 필요한 단계는 하나뿐입니다.</p>
        </div>
        <div className="start-steps">
          <div className={`start-step ${!preset ? 'start-step-active' : 'start-step-done'}`}>
            <span className="start-step-no">1</span>
            <strong>캐릭터 고르기</strong>
            <p>캐릭터를 고르면 유효 옵션과 목표가 자동으로 준비됩니다.</p>
            <Button variant="primary" onClick={() => setCharOpen(true)}>캐릭터 고르기</Button>
          </div>
          <div className={`start-step ${preset && data.records.length === 0 ? 'start-step-active' : preset ? 'start-step-done' : ''}`}>
            <span className="start-step-no">2</span>
            <strong>디스크 읽기</strong>
            <p>카메라를 켜고 디스크 상세 화면을 비춥니다. 스크린샷도 됩니다.</p>
            <Button variant="primary" onClick={() => navigate('ocr')}>카메라 OCR 열기</Button>
          </div>
          <div className={`start-step ${preset && data.records.length > 0 ? 'start-step-active' : ''}`}>
            <span className="start-step-no">3</span>
            <strong>결과 확인</strong>
            <p>유효 명중·달성 확률·점수를 보고 기록을 저장합니다.</p>
            <Button variant="primary" onClick={() => navigate('calculator')}>계산기 열기</Button>
          </div>
        </div>
        <div className="hero-foot">
          <Button variant="ghost" onClick={startPreset}>빈 프리셋으로 시작</Button>
          <Button variant="ghost" onClick={() => setCharOpen(true)}>캐릭터 목록 보기</Button>
          <span className="hero-note">{!preset ? '1 / 3 단계' : data.records.length === 0 ? '2 / 3 단계' : '3 / 3 단계'}</span>
        </div>
      </section>

      <Card
        className="card-emphasis"
        title="처음이세요? 이 순서만 따라 하세요"
        subtitle="잘 모르면 버튼만 누르면 됩니다. 5단계면 카메라로 디스크를 읽고 계산까지 끝납니다."
        right={
          <Button variant="primary" size="sm" onClick={() => window.dispatchEvent(new Event('diski:open-guide'))}>
            가이드 다시 보기
          </Button>
        }
      >
        <ol className="small" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.9 }}>
          <li><b>캐릭터 프리셋</b> — 위의 “캐릭터 목록에서 시작”을 누르고 캐릭터를 고릅니다. 모르면 기본값 그대로 두세요.</li>
          <li><b>OCR 엔진</b> — 왼쪽 메뉴 “카메라 OCR”에서 “OCR 엔진 불러오기”를 한 번 누릅니다. “준비됨”이 나오면 끝입니다.</li>
          <li><b>카메라</b> — “카메라 켜기”를 누르고 권한 창에서 “허용”을 누릅니다. 후면 카메라가 기본입니다.</li>
          <li><b>촬영</b> — 게임의 디스크 상세 화면을 가이드 네모 안에 크게 맞춥니다. 밝은 곳에서 흔들리지 않게 잡으세요.</li>
          <li><b>확인·계산</b> — “감시 시작”을 누릅니다. “확인 필요” 값만 직접 고치고 “계산기에 적용”을 누릅니다.</li>
        </ol>
        <div className="hint-box" style={{ marginTop: 10 }}>
          카메라가 안 되면 “이미지 업로드”로 스크린샷을 넣어도 됩니다. OCR이 안 되면 “텍스트로 분석”에 옵션을 직접 적을 수
          있습니다. 세 방법 모두 같은 계산기를 씁니다. 인식 결과는 자동 저장되지 않습니다.
        </div>
        <div className="btn-row" style={{ marginTop: 10 }}>
          <Button variant="primary" onClick={() => navigate('ocr')}>카메라 OCR 열기</Button>
          <Button onClick={() => navigate('presets')}>프리셋 고르기</Button>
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

        <Card className="card-emphasis" title="빠른 시작">
          <div className="stack">
            <Button full variant="primary" onClick={() => navigate('calculator')}>
              계산기 — 디스크 판정
            </Button>
            <Button full variant="primary" onClick={() => navigate('damage')}>
              강습 계산기 — 데미지 비교
            </Button>
            <Button full variant="good" onClick={() => navigate('planner')}>
              플래너 — 손익분기·스탑 포인트
            </Button>
            <Button full variant="ghost" onClick={() => navigate('sim')}>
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
