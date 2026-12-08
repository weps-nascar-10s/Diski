import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgePill,
  Button,
  Card,
  Chip,
  Disclosure,
  Empty,
  IssueList,
  Progress,
  Segment,
  Stat,
} from '../components/ui';
import { DiskEditor } from '../components/DiskEditor';
import { StopRulesEditor } from '../components/StopRules';
import { SaveRecordModal } from '../components/SaveRecordModal';
import { analyze } from '../lib/prob';
import { assess } from '../lib/badge';
import { computeScore } from '../lib/score';
import { resolveTarget, validateDisk } from '../lib/hits';
import { MODEL_VERSION, substatLabel } from '../lib/defs';
import { evaluateStop, randomSeed, resolveEvent, runBatch, simStateIssues } from '../lib/sim';
import { buildRecord } from '../lib/record';
import { fmt, pct } from '../lib/format';
import { navigate } from '../lib/router';
import type { BatchSummary, DiskState, SimStep } from '../lib/types';
import { useActivePreset, useActiveProfile, useStore } from '../store/store';

const STOP_LABEL: Record<string, string> = {
  impossible: '목표 도달 불가',
  goalReached: '목표 달성',
  levelAtLeast: '레벨 도달',
  failStreak: '연속 빗나감',
  successBelow: '확률 기준 미만',
  expectedBelowTarget: '기대 명중 목표 미달',
};

function diskFromSteps(start: DiskState, sts: SimStep[]): DiskState {
  let d: DiskState = { ...start, substats: start.substats.map((s) => ({ ...s })) };
  for (const st of sts) {
    if (st.action === 'stop') continue;
    if (st.action === 'unlock' && st.substatId) {
      d = { ...d, level: st.level, substats: [...d.substats, { id: st.substatId, rolls: 0 }] };
    } else if (st.action === 'roll' && st.substatId) {
      const idx = d.substats.findIndex((s) => s.id === st.substatId);
      d = {
        ...d,
        level: st.level,
        substats: d.substats.map((s, i) => (i === idx ? { ...s, rolls: s.rolls + 1 } : s)),
      };
    }
  }
  return d;
}

export default function SimScreen() {
  const { data, setDisk, saveRecord, bumpSimRuns, update, flash, ensureSet } = useStore();
  const preset = useActivePreset();
  const profile = useActiveProfile();
  const configDisk = data.disk;

  const [targetOverride, setTargetOverride] = useState<number | null>(null);
  const [seed, setSeed] = useState<number>(() => randomSeed());
  const [repeat, setRepeat] = useState<100 | 1000 | 10000>(data.settings.defaultRepeat);
  const [simDisk, setSimDisk] = useState<DiskState>(configDisk);
  const [steps, setSteps] = useState<SimStep[]>([]);
  const [status, setStatus] = useState<'idle' | 'auto' | 'done'>('idle');
  const [failStreak, setFailStreak] = useState(0);
  const [batch, setBatch] = useState<BatchSummary | null>(null);
  const [batching, setBatching] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saveCtx, setSaveCtx] = useState<{ steps: SimStep[]; disk: DiskState; seed: number; initial: DiskState } | null>(null);
  const rngRef = useRef<(() => number) | null>(null);
  const abortRef = useRef(false);
  const stepRef = useRef<() => void>(() => {});

  const target = preset ? resolveTarget(preset, configDisk.slot, targetOverride) : 3;

  const resetSession = (d: DiskState) => {
    setSimDisk({ ...d, substats: d.substats.map((s) => ({ ...s })) });
    setSteps([]);
    setFailStreak(0);
    setStatus('idle');
    setError(null);
    rngRef.current = null;
  };

  useEffect(() => {
    resetSession(configDisk);
    // 설정 디스크가 바뀌면 세션을 초기 상태로 되돌린다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configDisk]);

  const analysis = useMemo(
    () => analyze({ disk: simDisk, valid: preset?.valid ?? [], target }),
    [simDisk, preset, target],
  );
  const score = useMemo(
    () => (preset ? computeScore(simDisk, preset, profile, analysis) : null),
    [simDisk, preset, profile, analysis],
  );
  const badge = useMemo(() => (preset ? assess(simDisk, preset, analysis) : null), [simDisk, preset, analysis]);
  const issues = validateDisk(configDisk);
  const stateIssues = simStateIssues(configDisk);

  const stepOnce = () => {
    if (!preset || !simDisk || batching) return;
    if (simDisk.level >= 15) {
      setStatus('done');
      return;
    }
    if (!rngRef.current) rngRef.current = (() => {
      let a = seed >>> 0;
      return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    })();

    const before = analyze({ disk: simDisk, valid: preset.valid, target });
    const scoreBefore = computeScore(simDisk, preset, profile, before).total;
    const ev = resolveEvent(simDisk, rngRef.current);
    const after = analyze({ disk: ev.disk, valid: preset.valid, target });
    const scoreAfter = computeScore(ev.disk, preset, profile, after).total;
    const gained = after.hits > before.hits;
    const nextStreak = gained ? 0 : failStreak + 1;

    const step: SimStep = {
      index: steps.length,
      level: ev.disk.level,
      action: ev.action,
      substatId: ev.substatId,
      rollValue: null,
      hitsBefore: before.hits,
      hitsAfter: after.hits,
      scoreBefore,
      scoreAfter,
      probBefore: before.successProb,
      probAfter: after.successProb,
      stopRule: null,
    };

    const rule = evaluateStop(data.stopRules, {
      hits: after.hits,
      target,
      needMore: after.needMore,
      events: after.eventsLeft,
      level: ev.disk.level,
      score: scoreAfter,
      expectedHits: after.expectedHits,
      successProb: after.successProb,
      failStreak: nextStreak,
      prevScore: scoreBefore,
    });

    const nextSteps = [...steps, step];
    if (rule) {
      nextSteps.push({
        index: nextSteps.length,
        level: ev.disk.level,
        action: 'stop',
        substatId: null,
        rollValue: null,
        hitsBefore: after.hits,
        hitsAfter: after.hits,
        scoreBefore: scoreAfter,
        scoreAfter,
        probBefore: after.successProb,
        probAfter: after.successProb,
        stopRule: rule,
      });
      setStatus('done');
      flash(`스탑 룰 발동: ${STOP_LABEL[rule] ?? rule}`);
    } else if (ev.disk.level >= 15) {
      setStatus('done');
    }
    setSimDisk(ev.disk);
    setSteps(nextSteps);
    setFailStreak(nextStreak);
  };
  stepRef.current = stepOnce;

  useEffect(() => {
    if (status !== 'auto') return;
    const id = window.setInterval(() => stepRef.current(), 650);
    return () => window.clearInterval(id);
  }, [status]);

  const startAuto = () => {
    if (!preset) return;
    if (simDisk.level >= 15) {
      flash('이미 +15입니다. 초기화 후 다시 시작하세요.');
      return;
    }
    setStatus('auto');
  };

  const runBatchNow = async () => {
    if (!preset || batching) return;
    setError(null);
    setProgress(0);
    setBatch(null);
    setBatching(true);
    abortRef.current = false;
    setStatus('idle');
    try {
      const res = await runBatch({
        disk: configDisk,
        preset,
        profile,
        target,
        seed,
        rules: data.stopRules,
        repeat,
        onProgress: (done, total) => setProgress(total > 0 ? done / total : 0),
        shouldAbort: () => abortRef.current,
      });
      setBatch(res);
      bumpSimRuns(res.completed);
      setStatus(res.aborted ? 'idle' : 'done');
      flash(res.aborted ? `중단됨 — 완료 ${res.completed}회 결과를 보존했습니다.` : `${res.completed}회 반복 완료 (${res.durationMs}ms)`);
    } catch (e) {
      setError(`반복 실행 오류: ${(e as Error).message}`);
    } finally {
      setBatching(false);
    }
  };

  if (!preset) {
    return (
      <div className="stack">
        <div className="page-head">
          <div>
            <h1>가상 강화 시뮬레이션</h1>
            <p>수동/자동/반복 강화를 실제 상태에서 진행합니다.</p>
          </div>
        </div>
        <Card>
          <Empty
            title="프리셋이 필요합니다"
            desc="유효 옵션·목표 명중·스탑 룰이 시뮬레이션 판정에 사용됩니다."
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

  const badgeNow = badge!;
  const scoreNow = score!;
  const canStep = !batching && status !== 'done' && simDisk.level < 15;
  const saveAnalysis = saveCtx ? analyze({ disk: saveCtx.disk, valid: preset.valid, target }) : null;
  const saveScore = saveCtx ? computeScore(saveCtx.disk, preset, profile, saveAnalysis!) : null;
  const saveBadge = saveCtx && saveAnalysis ? assess(saveCtx.disk, preset, saveAnalysis) : null;

  const persistSession = (ctx: { steps: SimStep[]; disk: DiskState; seed: number; initial: DiskState }, name: string, notes: string, tags: string[]) => {
    const a = analyze({ disk: ctx.disk, valid: preset.valid, target });
    const sc = computeScore(ctx.disk, preset, profile, a);
    const bd = assess(ctx.disk, preset, a);
    const rec = buildRecord({
      name,
      notes,
      tags,
      origin: 'sim',
      initialDisk: ctx.initial,
      finalDisk: ctx.disk,
      steps: ctx.steps,
      preset,
      profile,
      set: data.sets.find((s) => s.id === ctx.disk.setId),
      analysis: a,
      score: sc,
      badge: bd,
      seed: ctx.seed,
      modelVersion: MODEL_VERSION,
    });
    saveRecord(rec);
    setSaveCtx(null);
    flash('시뮬레이션 기록을 저장했습니다. 기록·재현에서 단계별로 재생할 수 있습니다.');
  };

  const sessionName = `${preset.name} 시뮬 · ${analysis.hits}/${target}명중 · 시드 ${seed}`;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>가상 강화 시뮬레이션</h1>
          <p>가상 상태에서만 진행합니다. 인게임 계정·인벤토리와 연결되지 않습니다.</p>
        </div>
        <div className="row" style={{ marginLeft: 'auto' }}>
          <Chip tone="est">모델 {MODEL_VERSION}</Chip>
          <Chip tone={status === 'done' ? 'ok' : 'default'}>{status === 'auto' ? '자동 진행 중' : status === 'done' ? '완료/중단' : '대기'}</Chip>
        </div>
      </div>

      <div className="grid grid-2">
        <Card
          title="설정"
          subtitle="초기 디스크·시드·목표·스탑 룰을 지정합니다. 설정 변경 시 세션이 초기화됩니다."
          right={<Button size="sm" variant="ghost" onClick={() => resetSession(configDisk)}>세션 초기화</Button>}
        >
          <div className="stack">
            <div className="grid grid-2">
              <label className="field">
                <span className="field-label">프리셋</span>
                <select
                  className="select"
                  value={preset.id}
                  onChange={(e) => update((cur) => ({ ...cur, activePresetId: e.target.value }))}
                >
                  {data.presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">평가 프로필</span>
                <select
                  className="select"
                  value={profile.id}
                  onChange={(e) => update((cur) => ({ ...cur, activeProfileId: e.target.value }))}
                >
                  {data.profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="row-between">
              <span className="field-label">목표 명중</span>
              <div className="row">
                <span className="chip">프리셋 {resolveTarget(preset, configDisk.slot)}</span>
                <input
                  className="step-input"
                  type="number"
                  min={1}
                  max={9}
                  value={target}
                  aria-label="시뮬 목표 명중"
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n)) setTargetOverride(Math.min(9, Math.max(1, Math.round(n))));
                  }}
                />
                <Chip active={targetOverride == null} onClick={() => setTargetOverride(null)}>
                  자동
                </Chip>
              </div>
            </div>

            <div className="row-between">
              <span className="field-label">난수 시드</span>
              <div className="row">
                <input
                  className="input"
                  style={{ width: 130, minHeight: 36, fontFamily: 'var(--mono)' }}
                  type="number"
                  value={seed}
                  aria-label="난수 시드"
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (!Number.isFinite(n)) return;
                    setSeed(Math.max(1, Math.floor(n)));
                    rngRef.current = null;
                    resetSession(configDisk);
                  }}
                />
                <Button
                  size="sm"
                  onClick={() => {
                    const s = randomSeed();
                    setSeed(s);
                    rngRef.current = null;
                    resetSession(configDisk);
                    flash(`시드 ${s} 적용 — 동일 시드는 동일 결과를 재현합니다.`);
                  }}
                >
                  랜덤
                </Button>
              </div>
            </div>

            <div className="row-between">
              <span className="field-label">반복 횟수</span>
              <Segment
                ariaLabel="반복 횟수"
                value={repeat}
                options={[
                  { value: 100, label: '100' },
                  { value: 1000, label: '1,000' },
                  { value: 10000, label: '10,000' },
                ]}
                onChange={(v) => setRepeat(v as 100 | 1000 | 10000)}
              />
            </div>

            <Disclosure summary="초기 디스크 상태 편집">
              <DiskEditor disk={configDisk} onChange={setDisk} sets={data.sets} onEnsureSet={ensureSet} />
            </Disclosure>

            <Disclosure summary={`스탑 룰 ${data.stopRules.enabled ? '(사용 중)' : '(꺼짐)'}`}>
              <StopRulesEditor
                rules={data.stopRules}
                onChange={(r) => update((cur) => ({ ...cur, stopRules: r }))}
              />
            </Disclosure>

            {issues.length > 0 && <IssueList issues={issues} />}
            {stateIssues.length > 0 && <IssueList issues={stateIssues.map((m, i) => ({ code: `SIM-${i + 1}`, message: m }))} />}
          </div>
        </Card>

        <div className="stack">
          <Card title="현재 세션 상태" subtitle="수동 1회 / 자동 진행 / 반복 실험">
            <div className="stat-grid">
              <Stat label="레벨" value={`+${simDisk.level}`} />
              <Stat label="유효 명중" value={`${analysis.hits} / ${target}`} tone={analysis.hits >= target ? 'ok' : undefined} />
              <Stat label="남은 이벤트" value={analysis.eventsLeft} />
              <Stat label="달성 확률" value={pct(analysis.successProb)} tone={analysis.successProb >= 0.4 ? 'ok' : analysis.successProb > 0 ? 'warn' : 'bad'} />
              <Stat label="기대 명중" value={fmt(analysis.expectedHits, 2)} />
              <Stat label="복합 점수" value={`${scoreNow.total} (${scoreNow.grade})`} />
            </div>
            <div className="progress-wrap">
              <Progress value={simDisk.level / 15} label={`강화 진행 +${simDisk.level} / +15 · 단계 ${steps.filter((s) => s.action !== 'stop').length}회`} />
            </div>
            <div className="btn-row">
              <Button onClick={() => resetSession(configDisk)} disabled={batching}>
                초기화
              </Button>
              <Button variant="primary" onClick={() => stepOnce()} disabled={!canStep}>
                수동 1회 강화
              </Button>
              {status === 'auto' ? (
                <Button onClick={() => setStatus('idle')}>자동 일시정지</Button>
              ) : (
                <Button onClick={startAuto} disabled={!canStep}>
                  자동 진행
                </Button>
              )}
              <Button onClick={runBatchNow} disabled={batching || simDisk.level >= 15} title="선택한 횟수만큼 처음 상태에서 반복합니다">
                {repeat.toLocaleString()}회 반복
              </Button>
              {batching && (
                <Button
                  variant="danger"
                  onClick={() => {
                    abortRef.current = true;
                  }}
                >
                  중단
                </Button>
              )}
            </div>
            {batching && <Progress value={progress} label={`진행 ${Math.round(progress * repeat).toLocaleString()} / ${repeat.toLocaleString()}회 — 200회 단위로 UI에 양보합니다`} />}
            {error && <div className="banner"><b>오류</b> {error}</div>}
            {!canStep && status === 'done' && (
              <p className="field-hint">
                세션이 종료되었습니다(레벨 +15 또는 스탑 룰). 아래에서 기록으로 저장하거나 초기화하세요.
              </p>
            )}
          </Card>

          <Card title="현재 판정" subtitle="스탑 룰·목표 기준은 프리셋/설정을 따릅니다.">
            <div className="stack">
              <BadgePill badge={badgeNow} />
              <div className="row">
                <Chip tone="est">확률 추정</Chip>
                <Chip tone="unconfirmed">세트 효과 미확인</Chip>
              </div>
              <Button
                variant="good"
                onClick={() => {
                  const ctx = { steps, disk: simDisk, seed, initial: configDisk };
                  if (data.settings.recordSaveMode === 'instant') persistSession(ctx, sessionName, '', []);
                  else setSaveCtx(ctx);
                }}
                disabled={steps.length === 0}
              >
                현재 세션 기록 저장 ({steps.filter((s) => s.action !== 'stop').length}단계)
              </Button>
            </div>
          </Card>
        </div>
      </div>

      <Card title="단계별 진행" subtitle="각 단계의 선택 옵션·전후 명중·점수·확률 변화를 기록합니다.">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>레벨</th>
                <th>이벤트</th>
                <th>옵션</th>
                <th className="num">명중</th>
                <th className="num">점수</th>
                <th className="num">달성 확률</th>
                <th>비고</th>
              </tr>
            </thead>
            <tbody>
              {steps.map((s, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>+{s.level}</td>
                  <td>{s.action === 'unlock' ? '4번째 해금' : s.action === 'roll' ? '부옵션 롤' : '중단'}</td>
                  <td>{s.substatId ? substatLabel(s.substatId) : '—'}</td>
                  <td className="num">
                    {s.hitsBefore} → {s.hitsAfter}
                  </td>
                  <td className="num">
                    {fmt(s.scoreBefore, 1)} → {fmt(s.scoreAfter, 1)}
                  </td>
                  <td className="num">
                    {pct(s.probBefore)} → {pct(s.probAfter)}
                  </td>
                  <td className="tiny muted">{s.stopRule ? `스탑: ${STOP_LABEL[s.stopRule] ?? s.stopRule}` : s.action === 'unlock' ? '해금 자체는 명중 아님' : ''}</td>
                </tr>
              ))}
              {steps.length === 0 && (
                <tr>
                  <td colSpan={8} className="muted">
                    아직 진행한 단계가 없습니다. ‘수동 1회 강화’ 또는 ‘자동 진행’을 시작하세요.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {batch && (
        <>
          <Card
            title={`반복 실험 결과 — ${batch.completed.toLocaleString()} / ${batch.repeat.toLocaleString()}회`}
            subtitle={`시드 ${batch.seed} · ${batch.modelVersion} · ${(batch.durationMs / 1000).toFixed(2)}초${batch.aborted ? ' · 중단됨(완료분 보존)' : ''}`}
            right={<Chip tone={batch.aborted ? 'warn' : 'ok'}>{batch.aborted ? '중단' : '완료'}</Chip>}
          >
            <div className="stat-grid">
              <Stat label="목표 달성률" value={pct(batch.goalRate)} sub="저장 기록 아님" />
              <Stat label="평균 점수" value={fmt(batch.scoreMean, 1)} />
              <Stat label="중앙값" value={fmt(batch.scoreMedian, 1)} />
              <Stat label="P10 / P90" value={`${fmt(batch.scoreP10, 0)} / ${fmt(batch.scoreP90, 0)}`} />
              <Stat label="최저 / 최고" value={`${fmt(batch.scoreMin, 0)} / ${fmt(batch.scoreMax, 0)}`} />
              <Stat label="완료 횟수" value={batch.completed.toLocaleString()} />
            </div>

            <div style={{ marginTop: 14 }}>
              <div className="row-between">
                <strong className="small">최종 유효 명중 분포</strong>
                <span className="tiny muted">막대 위 숫자 = 건수</span>
              </div>
              <div className="histogram" role="img" aria-label="최종 유효 명중 히스토그램">
                {batch.histogram.map((h) => {
                  const max = Math.max(1, ...batch.histogram.map((x) => x.count));
                  return (
                    <div className="hist-col" key={h.hits}>
                      <div className="hist-count">{h.count}</div>
                      <div className="hist-bar-wrap">
                        <div className="hist-bar" style={{ height: `${(h.count / max) * 100}%`, opacity: h.hits >= target ? 1 : 0.45 }} />
                      </div>
                      <div className="hist-label">{h.hits}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-2" style={{ marginTop: 14 }}>
              <div>
                <strong className="small">스탑 룰 발동</strong>
                {Object.keys(batch.stopCounts).length === 0 ? (
                  <p className="field-hint">발동 없음 (스탑 룰 꺼짐 또는 미도달)</p>
                ) : (
                  <ul className="bar-list">
                    {Object.entries(batch.stopCounts).map(([k, v]) => (
                      <li key={k}>
                        <div className="bar-row">
                          <span className="bar-label">{STOP_LABEL[k] ?? k}</span>
                          <span className="bar-value">{v}회</span>
                        </div>
                        <div className="bar-track">
                          <div className="bar-fill" style={{ width: `${(v / batch.completed) * 100}%` }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <strong className="small">롤 배정 분포</strong>
                {Object.keys(batch.rollCounts).length === 0 ? (
                  <p className="field-hint">롤 이벤트가 없었습니다.</p>
                ) : (
                  <ul className="bar-list">
                    {Object.entries(batch.rollCounts)
                      .sort((a, b) => b[1] - a[1])
                      .map(([k, v]) => {
                        const totalRolls = Object.values(batch.rollCounts).reduce((a, b) => a + b, 0);
                        return (
                          <li key={k}>
                            <div className="bar-row">
                              <span className="bar-label">{substatLabel(k as never)}</span>
                              <span className="bar-value">{v}회 ({pct(v / Math.max(1, totalRolls), 1)})</span>
                            </div>
                            <div className="bar-track">
                              <div className="bar-fill" style={{ width: `${(v / Math.max(1, totalRolls)) * 100}%` }} />
                            </div>
                          </li>
                        );
                      })}
                  </ul>
                )}
              </div>
            </div>
          </Card>

          <Card title="표본 상세 (최대 50건)" subtitle="표본은 시드로 재현 가능하며, 필요한 건만 기록으로 저장할 수 있습니다.">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th className="num">시드</th>
                    <th className="num">명중</th>
                    <th className="num">점수</th>
                    <th>목표</th>
                    <th>스탑</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {batch.samples.map((s) => (
                    <tr key={s.index}>
                      <td>{s.index + 1}</td>
                      <td className="num">{s.seed}</td>
                      <td className="num">{s.finalHits}</td>
                      <td className="num">{fmt(s.finalScore, 1)}</td>
                      <td>{s.goalAchieved ? <span className="chip chip-ok">달성</span> : <span className="chip">미달</span>}</td>
                      <td className="tiny muted">{s.stopRule ? STOP_LABEL[s.stopRule] ?? s.stopRule : '—'}</td>
                      <td>
                        <button
                          type="button"
                          className="chip clickable"
                          onClick={() =>
                            setSaveCtx({ steps: s.steps, disk: diskFromSteps(configDisk, s.steps), seed: s.seed, initial: configDisk })
                          }
                        >
                          저장
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <SaveRecordModal
        open={!!saveCtx}
        onClose={() => setSaveCtx(null)}
        defaultName={
          saveCtx
            ? `${preset.name} 시뮬 · ${saveAnalysis?.hits ?? 0}/${target}명중 · 시드 ${saveCtx.seed}`
            : '시뮬 기록'
        }
        summary={
          saveCtx && saveAnalysis && saveScore && saveBadge ? (
            <div className="list-item">
              <div className="kv">
                <span>최종 유효 명중 / 목표</span>
                <span>
                  {saveAnalysis.hits} / {target}
                </span>
              </div>
              <div className="kv">
                <span>복합 점수 / 등급</span>
                <span>
                  {saveScore.total} / {saveScore.grade}
                </span>
              </div>
              <div className="kv">
                <span>판정</span>
                <span>{saveBadge.verdictText}</span>
              </div>
              <div className="kv">
                <span>단계 / 시드</span>
                <span>
                  {saveCtx.steps.filter((s) => s.action !== 'stop').length} / {saveCtx.seed}
                </span>
              </div>
              <div className="kv">
                <span>모델 버전</span>
                <span>{MODEL_VERSION}</span>
              </div>
            </div>
          ) : null
        }
        onSave={(name, notes, tags) => {
          if (!saveCtx) return;
          persistSession(saveCtx, name, notes, tags);
        }}
      />
    </div>
  );
}
