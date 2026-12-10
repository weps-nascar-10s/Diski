import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BadgePill, Button, Card, Chip, Disclosure, Empty, IssueList, Stat } from '../components/ui';
import { ContextBar } from '../components/ContextBar';
import PresetInfoHint from '../components/PresetInfoHint';
import { DiskEditor } from '../components/DiskEditor';
import { SaveRecordModal } from '../components/SaveRecordModal';
import { analyze } from '../lib/prob';
import { assess, filterContext } from '../lib/badge';
import { computeScore } from '../lib/score';
import { statEfficiency } from '../lib/eff';
import { resolveTarget, validateDisk } from '../lib/hits';
import { buildRecord } from '../lib/record';
import { copyText, fmt, pct } from '../lib/format';
import { MODEL_VERSION } from '../lib/defs';
import { navigate } from '../lib/router';
import { cloneHistory, diffDisk, makeSnapshot } from '../lib/history';
import type { DiskSnapshotStep, DiskState, RecordOutcome } from '../lib/types';
import { useActivePreset, useActiveProfile, useStore } from '../store/store';

export default function CalculatorScreen() {
  const { data, setDisk, saveRecord, flash, update, ensureSet } = useStore();
  const preset = useActivePreset();
  const profile = useActiveProfile();
  const disk = data.disk;
  const [saveOpen, setSaveOpen] = useState(false);
  // 입력 초기화 기준: 화면 진입 시점, 그리고 기록 저장 직후의 디스크.
  const [baseline, setBaseline] = useState<DiskState>(() => JSON.parse(JSON.stringify(data.disk)) as DiskState);
  const recordCountRef = useRef(data.records.length);

  const target = preset ? resolveTarget(preset, disk.slot) : 3;
  const analysis = useMemo(
    () => (preset ? analyze({ disk, valid: preset.valid, target }) : analyze({ disk, valid: [], target: 3 })),
    [disk, preset, target],
  );
  const eff = useMemo(() => (preset ? statEfficiency(preset, disk) : null), [preset, disk]);
  const score = useMemo(
    () => (preset ? computeScore(disk, preset, profile, analysis) : null),
    [disk, preset, profile, analysis],
  );
  const badge = useMemo(
    () => (preset ? assess(disk, preset, analysis, filterContext(disk, preset)) : null),
    [disk, preset, analysis],
  );
  const issues = validateDisk(disk);
  const set = data.sets.find((s) => s.id === disk.setId);

  // 계산기 변경 이력: 저장 전에는 로컬에만 존재하고, 저장 버튼에서만 기록에 포함된다.
  const [history, setHistory] = useState<DiskSnapshotStep[]>([]);
  const historyRef = useRef<DiskSnapshotStep[]>([]);
  const pendingRef = useRef<DiskSnapshotStep | null>(null);
  const historyTimer = useRef<number | null>(null);
  const baselineRef = useRef<string>('');

  const writeHistory = (next: DiskSnapshotStep[]) => {
    historyRef.current = next;
    setHistory(next);
  };

  const commitPending = () => {
    if (!preset) return;
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (!pending) return;
    const cur = historyRef.current;
    const last = cur[cur.length - 1];
    if (last && JSON.stringify(last.disk) === JSON.stringify(pending.disk)) return;
    const changes = last ? diffDisk(last.disk, pending.disk) : pending.changes;
    if (changes.length === 0) return;
    const snap = makeSnapshot(pending.disk, preset, profile, target, changes.join(' · '), changes, cur.length);
    let next = [...cur, snap];
    if (next.length > 121) next = [next[0], ...next.slice(-120)];
    writeHistory(next);
  };

  // 기록을 저장하면 그 상태를 새 ‘입력 초기화’ 기준으로 삼는다.
  useEffect(() => {
    if (data.records.length > recordCountRef.current) {
      setBaseline(JSON.parse(JSON.stringify(disk)) as DiskState);
    }
    recordCountRef.current = data.records.length;
  }, [data.records.length, disk]);

  useEffect(() => {
    if (!preset) return;
    // 프리셋/프로필 전환 시에만 이력을 초기화한다.
    const key = `${preset.id}|${profile.id}`;
    if (key !== baselineRef.current) {
      baselineRef.current = key;
      if (historyTimer.current) {
        window.clearTimeout(historyTimer.current);
        historyTimer.current = null;
      }
      pendingRef.current = null;
      writeHistory([makeSnapshot(disk, preset, profile, target, '초기 상태', [], 0)]);
      return;
    }
    const last = historyRef.current[historyRef.current.length - 1];
    if (last && JSON.stringify(last.disk) === JSON.stringify(disk)) return;
    pendingRef.current = makeSnapshot(disk, preset, profile, target, '', [], historyRef.current.length);
    if (historyTimer.current) window.clearTimeout(historyTimer.current);
    historyTimer.current = window.setTimeout(() => {
      historyTimer.current = null;
      commitPending();
    }, 420);
    return () => {
      if (historyTimer.current) {
        window.clearTimeout(historyTimer.current);
        historyTimer.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disk, preset, profile, target]);

  const flushHistory = (): DiskSnapshotStep[] => {
    if (historyTimer.current) {
      window.clearTimeout(historyTimer.current);
      historyTimer.current = null;
    }
    if (!preset) return cloneHistory(historyRef.current);
    let cur = historyRef.current;
    if (cur.length === 0) {
      cur = [makeSnapshot(disk, preset, profile, target, '초기 상태', [], 0)];
      writeHistory(cur);
    }
    const last = cur[cur.length - 1];
    if (!last || JSON.stringify(last.disk) !== JSON.stringify(disk)) {
      const changes = last ? diffDisk(last.disk, disk) : ['초기 상태'];
      const snap = makeSnapshot(disk, preset, profile, target, changes.join(' · '), changes, cur.length);
      cur = [...cur, snap];
      writeHistory(cur);
    }
    pendingRef.current = null;
    return cloneHistory(cur);
  };

  if (!preset || !score || !badge || !eff) {
    return (
      <div className="stack">
        <div className="page-head">
          <div>
            <h1>계산기</h1>
            <p>디스크를 입력하면 유효 명중·확률·효율·점수·판정을 계산합니다.</p>
          </div>
        </div>
        <Card>
          <Empty
            title="프리셋이 필요합니다"
            desc="유효 옵션과 슬롯별 목표 명중은 프리셋에서 결정됩니다. 프리셋을 만들거나 불러오세요."
            action={
              <>
                <Button variant="primary" onClick={() => navigate('presets')}>
                  프리셋 만들기
                </Button>
                <Button variant="ghost" onClick={() => navigate('profiles')}>
                  평가 프로필
                </Button>
              </>
            }
          />
        </Card>
      </div>
    );
  }

  const dirty = JSON.stringify(disk) !== JSON.stringify(baseline);
  const resetInput = () => {
    const nextDisk = JSON.parse(JSON.stringify(baseline)) as DiskState;
    if (historyTimer.current) {
      window.clearTimeout(historyTimer.current);
      historyTimer.current = null;
    }
    pendingRef.current = null;
    setDisk(nextDisk);
    writeHistory([
      makeSnapshot(nextDisk, preset, profile, resolveTarget(preset, nextDisk.slot), '초기 상태', [], 0),
    ]);
    flash('입력값을 초기화 기준(화면 진입 또는 마지막 저장) 상태로 되돌렸습니다.');
  };

  const fc = filterContext(disk, preset);
  const defaultRecordName = `${preset.name} ${disk.slot}번 · ${analysis.hits}/${analysis.target}명중`;
  const persistRecord = (name: string, notes: string, tags: string[], actualOutcome?: RecordOutcome) => {
    const historySteps = flushHistory();
    const rec = buildRecord({
      name,
      notes,
      tags,
      origin: 'manual-calc',
      initialDisk: historySteps[0]?.disk ?? disk,
      finalDisk: disk,
      steps: [],
      history: historySteps.length > 1 ? historySteps : undefined,
      preset,
      profile,
      set,
      analysis,
      score,
      badge,
      seed: 0,
      modelVersion: `${MODEL_VERSION}+calc`,
      actualOutcome,
    });
    saveRecord(rec);
    flash('기록을 저장했습니다. 기록·재현에서 확인할 수 있습니다.');
  };

  const copySummary = async () => {
    const lines = [
      `Diski 계산 결과`,
      `프리셋: ${preset.name} · 슬롯 ${disk.slot} · ${preset.valid.length}개 유효 옵션`,
      `유효 명중: ${analysis.hits} / 목표 ${analysis.target} (남은 이벤트 ${analysis.eventsLeft})`,
      `목표 달성 확률(추정): ${pct(analysis.successProb)}`,
      `복합 점수: ${score.total} (${score.grade})`,
      `판정: ${badge.verdictText}`,
      `모델: ${analysis.model.id}@${analysis.model.version} · 추정값이며 공식 통계가 아닙니다.`,
    ];
    const ok = await copyText(lines.join('\n'));
    flash(ok ? '결과 요약을 복사했습니다.' : '복사 실패');
  };

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>계산기</h1>
          <p>유효 명중 규칙은 계산기·플래너·기록·통계에 동일하게 적용됩니다.</p>
        </div>
        <div className="row" style={{ marginLeft: 'auto' }}>
          <Button
            size="sm"
            variant="ghost"
            disabled={!dirty}
            title="화면에 들어왔을 때 또는 마지막으로 기록을 저장한 디스크 상태로 되돌립니다."
            onClick={resetInput}
          >
            입력 초기화
          </Button>
          <select
            className="select"
            style={{ width: 'auto', minWidth: 140 }}
            value={profile.id}
            aria-label="평가 프로필 선택"
            onChange={(e) => update((cur) => ({ ...cur, activeProfileId: e.target.value }))}
          >
            {data.profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <Card title="처음 보는 숫자, 이렇게 읽으세요" subtitle="어려운 용어는 잊고 아래 세 가지만 보면 됩니다.">
        <div className="grid grid-2">
          <div className="list-item">
            <strong className="small">유효 명중</strong>
            <p className="field-hint" style={{ margin: '4px 0 0' }}>
              내 캐릭터에 쓸모 있는 부옵션 줄 수입니다. 목표보다 크면 좋은 디스크입니다.
            </p>
          </div>
          <div className="list-item">
            <strong className="small">달성 확률</strong>
            <p className="field-hint" style={{ margin: '4px 0 0' }}>
              지금부터 목표까지 갈 것으로 보이는 추정 확률입니다. 40% 이상이면 도전할 만합니다.
            </p>
          </div>
          <div className="list-item">
            <strong className="small">복합 점수</strong>
            <p className="field-hint" style={{ margin: '4px 0 0' }}>
              0~100점 참고 점수입니다. 높을수록 좋지만 절대 기준은 아닙니다.
            </p>
          </div>
          <div className="list-item">
            <strong className="small">판정</strong>
            <p className="field-hint" style={{ margin: '4px 0 0' }}>
              계속 강화할지, 멈출지에 대한 참고 의견입니다. 최종 결정은 직접 하세요.
            </p>
          </div>
        </div>
        <p className="field-hint" style={{ marginTop: 8 }}>
          확률과 점수는 공식 값이 아닌 추정 모델입니다. 같은 디스크라도 프리셋의 유효 옵션과 목표에 따라 결과가 달라집니다.
        </p>
      </Card>

      <ContextBar />

      <PresetInfoHint
        preset={preset}
        needs={[
          { key: 'atk', label: '공격력', why: '디스크 공격력%가 실제로 얼마나 오르는지 계산합니다.' },
          { key: 'critRate', label: '치명타 확률', why: '치명타 기대 피해를 계산합니다.' },
          { key: 'critDmg', label: '치명타 피해', why: '치명타 기대 피해를 계산합니다.' },
        ]}
      />

      <div className="grid grid-2">
        <DiskEditor
          disk={disk}
          onChange={setDisk}
          sets={data.sets}
          onEnsureSet={ensureSet}
          onNotice={(m) => flash(`자동 보정 · ${m}`)}
        />
        <div className="stack">
          <Card title="판정" subtitle={`목표 ${target}명중 · ${preset.targetMode === 'uniform' ? '전체 동일 목표' : '슬롯별 목표'} 자동 적용`}>
            <div className="stack">
              <BadgePill badge={badge} big />
              <div className="row">
                <span className={`chip ${fc.setMatch === false ? 'chip-bad' : fc.setMatch ? 'chip-ok' : 'chip-unconfirmed'}`}>
                  세트 필터: {fc.setMatch === false ? '불일치' : fc.setMatch ? '일치' : '판단 불가'}
                </span>
                <span className={`chip ${fc.mainMatch === false ? 'chip-bad' : fc.mainMatch ? 'chip-ok' : 'chip-unconfirmed'}`}>
                  주옵션 필터: {fc.mainMatch === false ? '불일치' : fc.mainMatch ? '일치' : '판단 불가'}
                </span>
                {set && <span className="chip">{set.name}</span>}
              </div>
              <p className="field-hint">
                목표 {target}명중은 상단 ‘현재 기준’ 바에서 바로 바꿀 수 있으며 프리셋에 저장됩니다. 디스크 번호마다 다른
                목표는{' '}
                <button type="button" className="link-btn" onClick={() => navigate(`presets/${preset.id}`)}>
                  프리셋 편집 ③
                </button>
                에서 지정하세요.
              </p>
            </div>
          </Card>

          <Card title="핵심 수치">
            <div className="stat-grid">
              <Stat label="유효 명중" value={`${analysis.hits} / ${analysis.target}`} tone={analysis.hits >= analysis.target ? 'ok' : undefined} />
              <Stat label="필요 명중" value={analysis.needMore} sub="추가로 필요한 만큼" />
              <Stat label="남은 이벤트" value={analysis.eventsLeft} sub={analysis.unlockPending ? '해금 1회 포함' : '롤 이벤트'} />
              <Stat label="이론상 최대" value={`${analysis.maxReachable}`} sub="지금부터 전부 명중 시" />
              <Stat label="기대 유효 명중" value={fmt(analysis.expectedHits)} sub="추정 기대값" />
              <Stat label="달성 확률" value={pct(analysis.successProb)} tone={analysis.successProb >= 0.4 ? 'ok' : analysis.successProb > 0 ? 'warn' : 'bad'} />
              <Stat label="현재 유효 줄" value={`${analysis.validLines} / ${analysis.lines}`} sub={`롤 ${analysis.validRolls}회`} />
              <Stat label="신규 후보군" value={`${analysis.validPool} / ${analysis.poolSize}`} sub="유효/전체 후보" />
            </div>
          </Card>
        </div>
      </div>

      {issues.length > 0 && <IssueList issues={issues} />}

      <div className="grid grid-2">
        <Card title="단계별 목표 달성 확률 (추정)" subtitle="남은 이벤트를 순차 소모했을 때의 누적 확률입니다. 실제 게임 확률이 아닙니다.">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>도달 레벨</th>
                  <th className="num">달성 확률</th>
                  <th className="num">기대 명중</th>
                </tr>
              </thead>
              <tbody>
                {analysis.perLevel.map((p) => (
                  <tr key={p.level}>
                    <td>+{p.level}</td>
                    <td className="num">{pct(p.pTarget)}</td>
                    <td className="num">{fmt(p.expectedHits)}</td>
                  </tr>
                ))}
                {analysis.perLevel.length === 0 && (
                  <tr>
                    <td colSpan={3} className="muted">
                      남은 강화 이벤트가 없습니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="hint-box" style={{ marginTop: 8 }}>
            해금 대기: {analysis.unlockPending ? `예, 이번 이벤트는 4번째 옵션 해금(유효 확률 ${pct(analysis.unlockProb ?? 0)})입니다.` : '아니오'} · 명중 계산은 롤 수치와 무관하게 “롤 1회 = 1명중”입니다.
          </div>
        </Card>

        <Card title="복합 점수" subtitle={`평가 프로필: ${profile.name} · 등급 구간은 프로필에서 수정`}>
          <div className="row-between">
            <div>
              <div className="stat-value" style={{ fontSize: 30 }}>
                {score.total}
              </div>
              <div className="tiny muted">등급 {score.grade}</div>
            </div>
            <Chip tone="est">추정 점수</Chip>
          </div>
          <div className="stack" style={{ marginTop: 10 }}>
            {score.components.map((c) => (
              <div key={c.key}>
                <div className="bar-row">
                  <span className="bar-label">
                    {c.label} <span className="tiny">· 비율 {pct(c.ratio, 0)}</span>
                  </span>
                  <span className="bar-value">
                    {fmt(c.value)} / 100
                  </span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${Math.min(100, c.value)}%` }} />
                </div>
                <div className="tiny muted">{c.detail}</div>
              </div>
            ))}
          </div>
          {score.notes.length > 0 && (
            <ul className="small" style={{ paddingLeft: 18, marginBottom: 0 }}>
              {score.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="스탯 효율 분석" subtitle="입력한 기초 스탯과 추정 기본 롤 값 기준입니다. 인게임 공식 확정치가 아닙니다." right={<Chip tone="est">추정</Chip>}>
        <div className="stack">
          <div className="grid grid-2">
            <div className="list-item">
              <strong className="small">공격력% vs 공격력 정수</strong>
              <div className="kv">
                <span>공격력% 1롤(+{eff.atk.pctRoll}%)</span>
                <span>+{fmt(eff.atk.pctGain, 1)}</span>
              </div>
              <div className="kv">
                <span>공격력 1롤(+{eff.atk.flatRoll})</span>
                <span>+{fmt(eff.atk.flatGain, 1)}</span>
              </div>
              <div className="kv">
                <span>손익분기 기초 공격력</span>
                <span>{fmt(eff.atk.breakEvenBase, 0)}</span>
              </div>
              <p className="field-hint">{eff.atk.note}</p>
            </div>
            <div className="list-item">
              <strong className="small">방어력% vs 방어력 정수</strong>
              <div className="kv">
                <span>방어력% 1롤</span>
                <span>+{fmt((eff.def.base * eff.def.pctRoll) / 100, 1)}</span>
              </div>
              <div className="kv">
                <span>방어력 1롤</span>
                <span>+{eff.def.flatRoll}</span>
              </div>
              <div className="kv">
                <span>손익분기 기초 방어력</span>
                <span>{fmt(eff.def.breakEvenBase, 0)}</span>
              </div>
              <p className="field-hint">{eff.def.note}</p>
            </div>
            <div className="list-item">
              <strong className="small">관통률 vs 관통 수치 (별개 스탯)</strong>
              <div className="kv">
                <span>관통률 1롤</span>
                <span>{eff.pen.rateGain == null ? `+${eff.pen.rateRoll}%p` : `방어력 -${fmt(eff.pen.rateGain, 1)}`}</span>
              </div>
              <div className="kv">
                <span>관통 수치 1롤</span>
                <span>{eff.pen.flatGain == null ? `+${eff.pen.flatRoll}` : `방어력 -${fmt(eff.pen.flatGain, 1)}`}</span>
              </div>
              <div className="kv">
                <span>관통 수치 효율 기준</span>
                <span>{eff.pen.applicable ? `적 방어력 ${fmt(eff.pen.enemyDef, 0)}` : '미확인(비교 안 함)'}</span>
              </div>
              <p className="field-hint">{eff.pen.note}</p>
            </div>
            <div className="list-item">
              <strong className="small">치명타 기대값</strong>
              <div className="kv">
                <span>현재 치명타 확률 / 치명타 피해</span>
                <span>
                  {fmt(eff.crit.cr, 1)}% / {fmt(eff.crit.cd, 1)}%
                </span>
              </div>
              <div className="kv">
                <span>기대 배율</span>
                <span>×{fmt(eff.crit.expMult, 3)}</span>
              </div>
              <p className="field-hint">{eff.crit.note}</p>
            </div>
          </div>

          {eff.flags.length > 0 && (
            <div className="banner">
              <span aria-hidden="true">💡</span>
              <div>
                <b>미체크 옵션 효율 안내</b>
                <ul style={{ paddingLeft: 16, margin: '4px 0 0' }}>
                  {eff.flags.map((f) => (
                    <li key={f.id}>
                      {f.label}: {f.reason}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <Disclosure summary="부옵션별 1롤 기대 효율 표">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>옵션</th>
                    <th>1롤</th>
                    <th className="num">상대 효율</th>
                    <th>비고</th>
                  </tr>
                </thead>
                <tbody>
                  {eff.options.map((o) => (
                    <tr key={o.id}>
                      <td>
                        {o.label} {preset.valid.includes(o.id) ? <span className="chip tiny chip-ok">유효</span> : null}
                      </td>
                      <td>{o.perRollLabel}</td>
                      <td className="num">{o.relGain == null ? '—' : pct(o.relGain, 2)}</td>
                      <td className="tiny muted">{o.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Disclosure>

          <Disclosure summary="추정 가정 및 한계">
            <ul className="small" style={{ paddingLeft: 18, margin: 0 }}>
              {eff.assumptions.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
              {analysis.assumptions.map((a, i) => (
                <li key={`p${i}`}>{a}</li>
              ))}
            </ul>
          </Disclosure>
        </div>
      </Card>

      <Card
        title="계산기 변경 이력"
        subtitle="저장 전에는 이 화면에만 존재합니다. 저장 버튼을 누르면 단계 스냅샷으로 기록에 포함됩니다(자동 저장 아님)."
        right={<span className="chip">변경 {Math.max(0, history.length - 1)}회</span>}
      >
        {history.length <= 1 ? (
          <p className="field-hint">
            아직 디스크 변경이 없습니다. 슬롯·주옵션·레벨·부옵션·강화 횟수를 바꾸면 이력이 쌓이고, 저장 시 재현에 사용됩니다.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>변경</th>
                  <th className="num">레벨</th>
                  <th className="num">명중</th>
                  <th className="num">점수</th>
                  <th className="num">달성 확률</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h, i) => (
                  <tr key={i}>
                    <td>{i}</td>
                    <td>{i === 0 ? '초기 상태' : h.label}</td>
                    <td className="num">+{h.level}</td>
                    <td className="num">{h.hits} / {h.target}</td>
                    <td className="num">{fmt(h.score)}</td>
                    <td className="num">{pct(h.successProb)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="field-hint" style={{ marginTop: 8 }}>
          빠른 연속 입력은 0.42초 단위로 묶여 기록됩니다. 최대 121개(초기 + 변경 120회)까지 유지되며, 저장하지 않고 화면을
          벗어나면 이력은 사라집니다.
        </p>
      </Card>

      <div className="btn-row">
        <Button
          variant="primary"
          disabled={issues.length > 0}
          onClick={() => {
            if (data.settings.recordSaveMode === 'instant') persistRecord(defaultRecordName, '', []);
            else setSaveOpen(true);
          }}
        >
          기록 저장
        </Button>
        <Button onClick={() => navigate('planner')}>플래너로</Button>
        <Button onClick={() => navigate('sim')}>시뮬레이션으로</Button>
        <Button variant="ghost" onClick={copySummary}>
          결과 요약 복사
        </Button>
      </div>

      <SaveRecordModal
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        defaultName={defaultRecordName}
        summary={
          <div className="list-item">
            <div className="kv">
              <span>유효 명중 / 목표</span>
              <span>
                {analysis.hits} / {analysis.target}
              </span>
            </div>
            <div className="kv">
              <span>복합 점수 / 등급</span>
              <span>
                {score.total} / {score.grade}
              </span>
            </div>
            <div className="kv">
              <span>판정</span>
              <span>{badge.verdictText}</span>
            </div>
            <div className="kv">
              <span>모델 / 시드</span>
              <span>
                {MODEL_VERSION} / 없음(수동)
              </span>
            </div>
            <div className="kv">
              <span>저장될 변경 이력</span>
              <span>{Math.max(0, history.length - 1)}회</span>
            </div>
          </div>
        }
        onSave={persistRecord}
      />
    </div>
  );
}
