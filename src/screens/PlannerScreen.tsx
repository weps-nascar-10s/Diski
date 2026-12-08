import React, { useMemo } from 'react';
import { BadgePill, Button, Card, Chip, Disclosure, Empty, Stat } from '../components/ui';
import { ContextBar } from '../components/ContextBar';
import { analyze } from '../lib/prob';
import { buildPlan } from '../lib/planner';
import { assess } from '../lib/badge';
import { computeScore } from '../lib/score';
import { resolveTarget } from '../lib/hits';
import { withTargetForSlot } from '../lib/preset';
import { fmt, pct } from '../lib/format';
import { navigate } from '../lib/router';
import { useActivePreset, useActiveProfile, useStore } from '../store/store';

export default function PlannerScreen() {
  const { data, update, flash } = useStore();
  const preset = useActivePreset();
  const profile = useActiveProfile();
  const disk = data.disk;
  const activeTarget = preset ? resolveTarget(preset, disk.slot) : 3;
  const analysis = useMemo(
    () => analyze({ disk, valid: preset?.valid ?? [], target: activeTarget }),
    [disk, preset, activeTarget],
  );
  const score = useMemo(
    () => (preset ? computeScore(disk, preset, profile, analysis) : null),
    [disk, preset, profile, analysis],
  );
  const plan = useMemo(
    () => (preset && score ? buildPlan(disk, preset, profile, analysis) : null),
    [disk, preset, profile, analysis, score],
  );
  const badge = useMemo(
    () => (preset ? assess(disk, preset, analysis) : null),
    [disk, preset, analysis],
  );

  if (!preset || !plan || !score || !badge) {
    return (
      <div className="stack">
        <div className="page-head">
          <div>
            <h1>목표 달성 · 손익분기 플래너</h1>
            <p>남은 강화 기회와 목표 명중으로 계속/중단 판단 근거를 계산합니다.</p>
          </div>
        </div>
        <Card>
          <Empty
            title="프리셋이 필요합니다"
            desc="플래너는 프리셋의 슬롯별 목표 유효 명중과 평가 프로필을 기준으로 동작합니다."
            action={
              <Button variant="primary" onClick={() => navigate('presets')}>
                프리셋 만들기
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  const be = plan.breakEven;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>목표 달성 · 손익분기 플래너</h1>
          <p>남은 강화 기회와 목표 명중으로 계속/중단 판단 근거를 계산합니다 · 프로필 {profile.name}</p>
        </div>
        <div className="row" style={{ marginLeft: 'auto' }}>
          <Button size="sm" onClick={() => navigate('calculator')}>
            디스크 수정
          </Button>
          <Button size="sm" variant="primary" onClick={() => navigate('sim')}>
            시뮬레이션 연계
          </Button>
        </div>
      </div>

      <ContextBar />

      <div className="stat-grid">
        <Stat label="현재 유효 명중" value={`${analysis.hits} / ${analysis.target}`} tone={analysis.hits >= analysis.target ? 'ok' : undefined} />
        <Stat label="남은 필요 명중" value={analysis.needMore} />
        <Stat label="남은 강화 기회" value={`${analysis.eventsLeft}회`} sub={analysis.unlockPending ? '해금 1회 포함' : '롤 이벤트'} />
        <Stat label="이론상 최대" value={`${analysis.maxReachable}명중`} sub="전부 명중 가정" />
        <Stat label="기대 유효 명중" value={fmt(analysis.expectedHits)} sub="추정" />
        <Stat
          label="실패 허용 여유"
          value={plan.missBudget == null ? '이미 달성' : `${plan.missBudget}회`}
          sub={plan.missBudget == null ? '목표 도달' : '이 횟수까지 빗나가도 가능'}
          tone={plan.missBudget === 0 ? 'warn' : undefined}
        />
        <Stat label="달성 확률" value={pct(analysis.successProb)} tone={analysis.successProb >= 0.4 ? 'ok' : analysis.successProb > 0 ? 'warn' : 'bad'} />
        <Stat label="복합 점수" value={`${score.total} (${score.grade})`} sub="현재 상태" />
      </div>

      <div className="grid grid-2">
        <Card title="강화 판정" subtitle="1차 필터 → 목표 달성 → 확률 구간 순서로 판정합니다.">
          <div className="stack">
            <BadgePill badge={badge} big />
            <div className="row">
              <Chip tone="est">확률은 추정 모델</Chip>
              <Chip tone="unconfirmed">세트 효과 미확인</Chip>
            </div>
          </div>
        </Card>

        <Card
          title="계속 강화할 가치가 있나요?"
          subtitle="목표를 달성했을 때의 점수와 실패했을 때의 점수 사이에서, 현재 점수가 어디에 있는지로 ‘계속할 가치가 있는 최소 확률’을 계산합니다."
        >
          <div className="stack">
            <div className="kv">
              <span>현재 점수</span>
              <span>{fmt(be.vNow)}</span>
            </div>
            <div className="kv">
              <span>목표 달성 시 점수</span>
              <span>{fmt(be.vOk)}</span>
            </div>
            <div className="kv">
              <span>실패 시 점수</span>
              <span>{fmt(be.vBad)}</span>
            </div>
            <div className="kv">
              <span>계속할 가치가 있는 최소 확률</span>
              <span>{be.pStar == null ? '계산 불가' : pct(be.pStar)}</span>
            </div>
            <div className="kv">
              <span>현재 목표 달성 확률(추정)</span>
              <span>{pct(be.p)}</span>
            </div>
            <div className={`badge-pill ${be.verdict === 'continue' ? 'badge-good' : 'badge-warn'}`}>
              <div className="badge-verdict">{be.verdict === 'continue' ? '계속 강화할 근거가 있습니다' : '중단·임시 착용을 검토하세요'}</div>
              <div className="badge-prob">
                현재 확률 {pct(be.p)} · 기준 확률 {be.pStar == null ? '—' : pct(be.pStar)} · 차이{' '}
                {be.pStar == null ? '—' : `${(be.gap * 100).toFixed(1)}%p`}
              </div>
            </div>
            <p className="small muted">{be.note}</p>
          </div>
        </Card>
      </div>

      <Card title="단계별 스탑 포인트" subtitle="+3/+6/+9/+12/+15 각 시점에서 계속·임시 착용·보관·폐기를 검토할 근거입니다.">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>단계</th>
                <th className="num">남은 이벤트</th>
                <th className="num">최소 필요 명중</th>
                <th>판단</th>
                <th>근거</th>
              </tr>
            </thead>
            <tbody>
              {plan.stopPoints.map((sp) => (
                <tr key={sp.level}>
                  <td>+{sp.level}</td>
                  <td className="num">{sp.eventsLeft}</td>
                  <td className="num">{sp.minHitsNeeded}</td>
                  <td>
                    <span className={`chip ${sp.verdict === 'achieved' ? 'chip-ok' : sp.verdict === 'impossible' ? 'chip-bad' : 'chip-warn'}`}>
                      {sp.verdict === 'achieved' ? '목표 달성 · 중단 가능' : sp.verdict === 'impossible' ? '도달 불가 · 폐기 검토' : '계속/임시 착용 검토'}
                    </span>
                  </td>
                  <td className="tiny muted">{sp.advice}</td>
                </tr>
              ))}
              {plan.stopPoints.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">
                    이미 +15입니다. 추가 강화 단계가 없습니다.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="hint-box" style={{ marginTop: 8 }}>
          ‘최소 필요 명중’은 해당 단계까지 남은 이벤트를 모두 명중했을 때 목표에 도달하기 위한 현재 명중 하한입니다.
          보관/폐기 판단은 세트·주옵션 1차 필터와 실전 조합을 함께 고려하세요.
        </div>
      </Card>

      <div className="stack">
        <Card title="목표 명중 기준 비교" subtitle="목표를 바꾸면 달성 확률과 손익분기가 어떻게 달라지는지 비교합니다.">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>목표</th>
                  <th className="num">달성 확률</th>
                  <th className="num">기준 확률</th>
                  <th>판단</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {plan.targetComparison.map((t) => (
                  <tr key={t.target}>
                    <td>
                      {t.target}명중 {t.achieved && <span className="chip tiny chip-ok">달성</span>}
                    </td>
                    <td className="num">{pct(t.successProb)}</td>
                    <td className="num">{t.pStar == null ? '—' : pct(t.pStar)}</td>
                    <td>
                      <span className={`chip ${t.verdict === 'continue' ? 'chip-ok' : 'chip-warn'}`}>
                        {t.verdict === 'continue' ? '계속' : '중단'}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="chip clickable"
                        onClick={() => {
                          update((cur) => ({
                            ...cur,
                            presets: cur.presets.map((p) =>
                              p.id === preset.id ? withTargetForSlot(p, disk.slot, t.target) : p,
                            ),
                          }));
                          flash(`목표 명중을 ${t.target}명중으로 변경했습니다(프리셋에 저장).`);
                        }}
                      >
                        적용
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="field-hint" style={{ marginTop: 6 }}>
            ‘적용’은 현재 슬롯의 프리셋 목표를 바꾸며, 상단 ‘현재 기준’ 바·계산기·시뮬레이션에 함께 반영됩니다.
          </p>
        </Card>
      </div>

      <Card title="판단 노트">
        <ul className="small" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.75 }}>
          {plan.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
          <li>
            남은 이벤트 {analysis.eventsLeft}회 · 이론상 최대 {analysis.maxReachable}명중 · 목표 {analysis.target}명중
            {analysis.maxReachable < analysis.target ? ' → 현재 상태로는 목표 도달이 불가능합니다.' : ' → 도달 가능성이 남아 있습니다.'}
          </li>
        </ul>
      </Card>

      <Disclosure summary="이 플래너의 계산 가정과 한계">
        <ul className="small" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.7 }}>
          <li>
            계속할 가치가 있는 최소 확률 = (현재 점수 − 실패 시 점수) ÷ (목표 달성 시 점수 − 실패 시 점수). 점수는 선택한 평가
            프로필의 복합 점수입니다.
          </li>
          <li>기준 확률을 계산할 수 없으면(분모가 0 이하) 중단으로 표시하며, 0으로 나누지 않습니다.</li>
          <li>달성 확률은 부옵션 균등 가정의 추정 DP 모델(prob-dp@1.0)입니다.</li>
          <li>세트 효과·관통 피해 공식은 미확인이라 점수에 반영하지 않습니다.</li>
          <li>보관/폐기 판단은 점수 외에 실제 캐릭터 조합·다른 슬롯 상황을 함께 고려해야 합니다.</li>
        </ul>
      </Disclosure>
    </div>
  );
}
