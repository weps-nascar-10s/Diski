import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Chip, Disclosure, Empty, NumericInput, Progress, Segment, Stat } from '../components/ui';
import { ContextBar } from '../components/ContextBar';
import { SLOT_LABEL, SUBSTATS, mainStatLabel } from '../lib/defs';
import { resolveTarget } from '../lib/hits';
import {
  FARM_CAP_DEFAULT,
  FARM_MODEL_VERSION,
  farmAssumptions,
  farmMainStatOptions,
  farmMaxHits,
  runFarmSimulation,
  type FarmConfig,
  type FarmSummary,
} from '../lib/farm';
import { fmt, pct } from '../lib/format';
import { navigate } from '../lib/router';
import { randomSeed } from '../lib/sim';
import { useActivePreset, useActiveProfile, useStore } from '../store/store';
import type { MainStatId, SubstatId } from '../lib/types';

export default function FarmPlannerScreen() {
  const { data, flash } = useStore();
  const preset = useActivePreset();
  const profile = useActiveProfile();

  const [slot, setSlot] = useState(data.disk.slot);
  const [mainStat, setMainStat] = useState<MainStatId>(
    farmMainStatOptions(data.disk.slot).includes(data.disk.mainStat)
      ? data.disk.mainStat
      : farmMainStatOptions(data.disk.slot)[0],
  );
  const [initialLines, setInitialLines] = useState<3 | 4>(data.disk.initialLines);
  const [valid, setValid] = useState<SubstatId[]>(preset?.valid ?? []);
  const [targetHits, setTargetHits] = useState(() => (preset ? resolveTarget(preset, data.disk.slot) : 5));
  const [minGrade, setMinGrade] = useState<string>('');
  const [seed, setSeed] = useState<number>(() => randomSeed());
  const [trials, setTrials] = useState<200 | 500 | 1000>(500);
  const [summary, setSummary] = useState<FarmSummary | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);

  const mainOptions = useMemo(() => farmMainStatOptions(slot), [slot]);
  const maxHits = farmMaxHits(initialLines);
  const impossible = targetHits > maxHits;
  const noValid = valid.length === 0;
  const gradeLabels = useMemo(() => profile.gradeBands.map((b) => b.label), [profile]);

  useEffect(() => {
    if (!preset) return;
    setValid(preset.valid);
    setTargetHits(resolveTarget(preset, slot));
  }, [preset?.id, slot]);

  useEffect(() => {
    if (!mainOptions.includes(mainStat)) setMainStat(mainOptions[0]);
  }, [mainOptions, mainStat]);

  useEffect(() => {
    setSummary(null);
  }, [slot, mainStat, initialLines, targetHits, valid.join('|'), minGrade, trials, seed]);

  if (!preset) {
    return (
      <div className="stack">
        <div className="page-head">
          <div>
            <h1>디스크 파밍 플래너</h1>
            <p>목표 디스크를 얻기까지 필요한 파밍 횟수를 시뮬레이션합니다.</p>
          </div>
        </div>
        <Card>
          <Empty
            title="프리셋이 필요합니다"
            desc="파밍 목표의 유효 옵션·목표 명중과 등급 기준은 활성 프리셋/평가 프로필을 사용합니다."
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

  const toggleValid = (id: SubstatId) => {
    setValid((cur) => {
      if (cur.includes(id)) {
        if (cur.length <= 1) {
          flash('목표 유효 옵션은 최소 1개가 필요합니다.');
          return cur;
        }
        return cur.filter((x) => x !== id);
      }
      return [...cur, id];
    });
  };

  const run = async () => {
    if (running) return;
    if (impossible) {
      flash(`이론상 최대 ${maxHits}명중보다 목표가 높습니다. 목표를 낮춰 주세요.`);
      return;
    }
    const config: FarmConfig = {
      slot,
      mainStat,
      initialLines,
      valid,
      targetHits,
      minGrade: minGrade || null,
    };
    setRunning(true);
    setProgress(0);
    setSummary(null);
    try {
      const result = await runFarmSimulation({
        config,
        preset,
        profile,
        trials,
        seed,
        cap: FARM_CAP_DEFAULT,
        onProgress: (done, total) => setProgress(total > 0 ? done / total : 0),
      });
      setSummary(result);
      flash(`${result.trials}회 trial 완료 · ${result.cap}회 내 성공 ${pct(result.successRate)}`);
    } catch (e) {
      flash(`파밍 시뮬레이션 오류: ${(e as Error).message}`);
    } finally {
      setRunning(false);
    }
  };

  const assumptions = farmAssumptions(
    { slot, mainStat, initialLines, valid, targetHits, minGrade: minGrade || null },
    profile,
  );

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>디스크 파밍 플래너</h1>
          <p>드랍·강화 가정으로 목표 디스크를 얻기까지의 파밍 횟수와 성공 확률을 추정합니다.</p>
        </div>
        <div className="row" style={{ marginLeft: 'auto' }}>
          <Chip tone="est">몬테카를로 추정</Chip>
          <Button size="sm" onClick={() => navigate('sim')}>
            강화 시뮬레이션
          </Button>
        </div>
      </div>

      <ContextBar />

      <div className="banner">
        <span aria-hidden="true">⚠</span>
        <div>
          <b>공식 드랍 확률이 아닙니다.</b> 인게임 드랍 가중치가 확인되지 않아 슬롯 주옵션·초기 부옵션을 균등 가정으로
          시뮬레이션합니다. 세트 드랍 조건은 데이터가 없어 계산에 포함하지 않았습니다. 가정은 아래에 모두 표시합니다.
        </div>
      </div>

      <div className="grid grid-2">
        <Card title="목표 디스크 조건" subtitle="원하는 엔드게임 디스크의 슬롯·주옵션·부옵션·등급 조건을 정합니다.">
          <div className="stack">
            <div className="grid grid-2">
              <label className="field">
                <span className="field-label">슬롯</span>
                <select
                  className="select"
                  value={slot}
                  onChange={(e) => setSlot(Number(e.target.value))}
                >
                  {[1, 2, 3, 4, 5, 6].map((s) => (
                    <option key={s} value={s}>
                      {SLOT_LABEL[s]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">목표 주옵션</span>
                <select
                  className="select"
                  value={mainStat}
                  onChange={(e) => setMainStat(e.target.value as MainStatId)}
                >
                  {mainOptions.map((m) => (
                    <option key={m} value={m}>
                      {mainStatLabel(m)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-2">
              <div className="field">
                <span className="field-label">초기 부옵션 줄 수</span>
                <Segment
                  ariaLabel="초기 부옵션 줄 수"
                  value={initialLines}
                  options={[
                    { value: 3, label: '3줄' },
                    { value: 4, label: '4줄' },
                  ]}
                  onChange={(v) => setInitialLines(v as 3 | 4)}
                />
              </div>
              <label className="field">
                <span className="field-label">목표 유효 명중</span>
                <NumericInput
                  className="input"
                  min={1}
                  max={9}
                  value={targetHits}
                  ariaLabel="목표 유효 명중"
                  onChange={(v) => setTargetHits(Math.max(1, Math.min(9, Math.round(v))))}
                />
                <span className="field-hint" style={{ color: impossible ? 'var(--bad)' : undefined }}>
                  {initialLines}줄 기준 이론상 최대 {maxHits}명중
                  {impossible ? ' · 현재 목표는 도달 불가' : ''}
                </span>
              </label>
            </div>

            <label className="field">
              <span className="field-label">최소 등급 조건</span>
              <select className="select" value={minGrade} onChange={(e) => setMinGrade(e.target.value)}>
                <option value="">등급 조건 없음</option>
                {gradeLabels.map((g) => (
                  <option key={g} value={g}>
                    {g}등급 이상
                  </option>
                ))}
              </select>
              <span className="field-hint">활성 프로필의 점수 구간을 사용합니다. 등급 조건은 최종 +15 점수로 판정합니다.</span>
            </label>

            <div className="field">
              <span className="field-label">목표 유효 부옵션 ({valid.length}개)</span>
              <div className="chip-row">
                {SUBSTATS.map((s) => (
                  <Chip key={s.id} active={valid.includes(s.id)} onClick={() => toggleValid(s.id)}>
                    {s.label}
                  </Chip>
                ))}
              </div>
              <span className="field-hint">
                유효 명중 = 유효 부옵션 줄 수 + 유효 부옵션에 배정된 롤 수. 기본값은 활성 프리셋의 유효 옵션입니다.
                {noValid ? ' 목표 옵션을 최소 1개 선택하세요.' : ''}
              </span>
            </div>
          </div>
        </Card>

        <Card title="시뮬레이션 설정" subtitle="파밍 1회는 디스크 1개 드랍 후 +15 강화까지입니다.">
          <div className="stack">
            <div className="row-between">
              <span className="field-label">난수 시드</span>
              <div className="row">
                <NumericInput
                  className="input"
                  min={1}
                  max={4294967295}
                  value={seed}
                  ariaLabel="파밍 난수 시드"
                  onChange={(v) => setSeed(Math.max(1, Math.floor(v)))}
                />
                <Button size="sm" onClick={() => setSeed(randomSeed())}>
                  랜덤
                </Button>
              </div>
            </div>
            <div className="row-between">
              <span className="field-label">trial 수</span>
              <Segment
                ariaLabel="파밍 trial 수"
                value={trials}
                options={[
                  { value: 200, label: '200' },
                  { value: 500, label: '500' },
                  { value: 1000, label: '1,000' },
                ]}
                onChange={(v) => setTrials(v as 200 | 500 | 1000)}
              />
            </div>
            <div className="hint-box">
              <b>trial</b>은 “성공할 때까지 파밍”을 한 번 수행한 단위입니다. 최대 {FARM_CAP_DEFAULT}회까지 시도하고,
              성공하지 못한 trial은 실패로 보존합니다.
            </div>
            <div className="btn-row">
              <Button variant="primary" onClick={run} disabled={running || impossible || noValid}>
                {running ? '시뮬레이션 중…' : `${trials.toLocaleString()} trial 실행`}
              </Button>
              <Button variant="ghost" onClick={() => setSeed(randomSeed())} disabled={running}>
                시드 변경
              </Button>
            </div>
            {running && <Progress value={progress} label={`진행 ${Math.round(progress * 100)}%`} />}
            <p className="field-hint">
              모델 {FARM_MODEL_VERSION} · 시드가 같으면 같은 trial 결과를 재현합니다. 결과는 추정값이며 실제 드랍률과 다를 수 있습니다.
            </p>
          </div>
        </Card>
      </div>

      {summary ? (
        <>
          <div className="stat-grid">
            <Stat
              label="평균 파밍 횟수"
              value={summary.averageRuns == null ? '데이터 없음' : `${fmt(summary.averageRuns, 1)}회`}
              sub={summary.averageRuns == null ? '성공 trial 없음' : `성공 ${summary.successes} trial 기준`}
              tone={summary.averageRuns == null ? undefined : 'ok'}
            />
            <Stat
              label="중앙값"
              value={summary.medianRuns == null ? '데이터 없음' : `${fmt(summary.medianRuns, 1)}회`}
              sub="성공 trial의 50% 지점"
            />
            <Stat
              label="90% 성공까지"
              value={summary.p90Runs == null ? '데이터 없음' : `${fmt(summary.p90Runs, 1)}회`}
              sub="성공 trial의 90% 지점"
            />
            <Stat
              label={`${summary.cap}회 내 성공률`}
              value={pct(summary.successRate)}
              sub={`${summary.successes} / ${summary.trials} trial`}
              tone={summary.successRate >= 0.9 ? 'ok' : summary.successRate > 0 ? 'warn' : 'bad'}
            />
            <Stat
              label="1회 파밍 성공률"
              value={summary.oneRunSuccessRate == null ? '데이터 없음' : pct(summary.oneRunSuccessRate)}
              sub={`${summary.totalDisks.toLocaleString()}개 디스크 시도`}
            />
            <Stat
              label="기대 파밍 횟수"
              value={summary.expectedRuns == null ? '데이터 없음' : `${fmt(summary.expectedRuns, 1)}회`}
              sub="1회 성공률의 역수"
            />
            <Stat label="총 파밍 디스크" value={summary.totalDisks.toLocaleString()} sub="모든 trial 합계" />
            <Stat
              label="실패 trial"
              value={summary.failures.toLocaleString()}
              sub={`${summary.cap}회 내 미달성`}
              tone={summary.failures > 0 ? 'warn' : undefined}
            />
          </div>

          <div className="grid grid-2">
            <Card title="파밍 횟수별 성공 분포" subtitle="성공한 trial이 몇 번째 파밍에서 목표를 달성했는지 보여줍니다.">
              {summary.successes === 0 ? (
                <p className="field-hint">성공한 trial이 없어 분포를 표시할 수 없습니다. 목표 조건을 낮추거나 trial 수를 늘려 보세요.</p>
              ) : (
                <div className="histogram" role="img" aria-label="파밍 횟수별 성공 분포">
                  {summary.distribution.map((b) => {
                    const max = Math.max(1, ...summary.distribution.map((x) => x.count));
                    return (
                      <div className="hist-col" key={b.label}>
                        <div className="hist-count">{b.count}</div>
                        <div className="hist-bar-wrap">
                          <div className="hist-bar" style={{ height: `${(b.count / max) * 100}%` }} />
                        </div>
                        <div className="hist-label">{b.label}</div>
                      </div>
                    );
                  })}
                </div>
              )}
              <p className="field-hint" style={{ marginTop: 8 }}>
                막대 위 숫자 = 성공 trial 수 · 가로축 = 성공까지 걸린 파밍 횟수 구간
              </p>
            </Card>

            <Card title="파밍 횟수별 누적 성공 확률" subtitle="해당 파밍 횟수 이내에 목표를 얻을 확률입니다.">
              {summary.successes === 0 ? (
                <p className="field-hint">성공 trial이 없어 누적 성공 확률을 표시할 수 없습니다.</p>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>파밍 횟수</th>
                        <th className="num">누적 성공 확률</th>
                        <th className="num">성공 trial</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.cdf.map((p) => (
                        <tr key={p.runs}>
                          <td>{p.runs}회 이내</td>
                          <td className="num">{pct(p.probability)}</td>
                          <td className="num">{Math.round(p.probability * summary.trials)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          <Card title="결과 해석" subtitle={`시드 ${summary.seed} · ${summary.modelVersion} · ${(summary.durationMs / 1000).toFixed(2)}초`}>
            <div className="kv">
              <span>목표</span>
              <span>
                {slot}번 · {mainStatLabel(mainStat)} · {targetHits}명중 · {valid.length}개 유효 옵션
                {minGrade ? ` · ${minGrade}등급 이상` : ' · 등급 조건 없음'}
              </span>
            </div>
            <div className="kv">
              <span>성공 / 실패</span>
              <span>
                {summary.successes} / {summary.failures} trial ({pct(summary.successRate)})
              </span>
            </div>
            <div className="kv">
              <span>평균 / 중앙값 / 90%</span>
              <span>
                {summary.averageRuns == null ? '—' : `${fmt(summary.averageRuns, 1)}회`} /{' '}
                {summary.medianRuns == null ? '—' : `${fmt(summary.medianRuns, 1)}회`} /{' '}
                {summary.p90Runs == null ? '—' : `${fmt(summary.p90Runs, 1)}회`}
              </span>
            </div>
            <p className="field-hint">
              평균은 성공한 trial만의 평균입니다. 실패 trial은 {summary.cap}회 내 미달성으로 별도 표시하며, 성공률을 100%로
              보정하지 않습니다.
            </p>
          </Card>
        </>
      ) : (
        <Card>
          <Empty
            title="아직 시뮬레이션 결과가 없습니다"
            desc="목표 조건과 trial 수를 정한 뒤 실행하면 평균 파밍 횟수·성공률·분포를 계산합니다. 결과는 저장 기록과 별개입니다."
            action={
              <Button variant="primary" onClick={run} disabled={running || impossible || noValid}>
                시뮬레이션 실행
              </Button>
            }
          />
        </Card>
      )}

      <Disclosure summary="파밍 시뮬레이션 가정과 한계">
        <ul className="small" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.75 }}>
          {assumptions.map((a, i) => (
            <li key={i}>{a}</li>
          ))}
        </ul>
      </Disclosure>
    </div>
  );
}
