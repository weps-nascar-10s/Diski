import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Empty, Progress, Stat } from '../components/ui';
import { BADGE_LABEL } from '../lib/badge';
import { applySteps, recordStartDisk } from '../lib/record';
import { computeHits } from '../lib/hits';
import { substatLabel } from '../lib/defs';
import { fmt, pct } from '../lib/format';
import { navigate } from '../lib/router';
import { HistoryReplay } from '../components/HistoryReplay';
import { useStore } from '../store/store';

export default function ReplayScreen({ id }: { id: string }) {
  const { data } = useStore();
  const record = data.records.find((r) => r.id === id);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);

  const steps = record?.steps ?? [];
  const total = steps.length;

  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => setCursor((c) => Math.min(total, c + 1)), 900);
    return () => window.clearInterval(t);
  }, [playing, total]);

  useEffect(() => {
    if (cursor >= total) setPlaying(false);
  }, [cursor, total]);

  const current = useMemo(() => {
    if (!record) return null;
    const start = recordStartDisk(record);
    return applySteps(start, steps.slice(0, cursor));
  }, [record, steps, cursor]);

  if (!record || !current) {
    return (
      <Card>
        <Empty title="기록을 찾을 수 없습니다" action={<Button onClick={() => navigate('records')}>기록 목록</Button>} />
      </Card>
    );
  }

  if (steps.length === 0 && record.history && record.history.length > 0) {
    return <HistoryReplay record={record} />;
  }

  if (steps.length === 0) {
    return (
      <div className="stack">
        <div className="page-head">
          <div>
            <h1>강화 재현</h1>
            <p>{record.name}</p>
          </div>
          <Button size="sm" onClick={() => navigate(`records/${record.id}`)}>
            상세로
          </Button>
        </div>
        <Card>
          <Empty
            title="재현할 단계가 없습니다"
            desc="이 기록은 계산기에서 수동 저장되어 강화 단계 정보가 없습니다. 시뮬레이션에서 저장한 기록만 단계 재현이 가능합니다."
            action={
              <>
                <Button onClick={() => navigate(`records/${record.id}`)}>기록 상세</Button>
                <Button variant="primary" onClick={() => navigate('sim')}>
                  시뮬레이션에서 새로 진행
                </Button>
              </>
            }
          />
        </Card>
      </div>
    );
  }

  const step = cursor > 0 ? steps[cursor - 1] : null;
  const valid = record.valid ?? [];
  const startHits = steps[0].hitsBefore;
  const hits = valid.length ? computeHits(current.substats, valid).hits : cursor > 0 ? steps[cursor - 1].hitsAfter : startHits;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>강화 재현</h1>
          <p>
            {record.name} · 시드 {record.seed} · 모델 {record.modelVersion} · {record.presetName} / {record.profileName}
          </p>
        </div>
        <div className="btn-row" style={{ marginLeft: 'auto' }}>
          <Button size="sm" variant="ghost" onClick={() => navigate(`records/${record.id}`)}>
            상세
          </Button>
          <Button size="sm" variant="ghost" onClick={() => navigate('records')}>
            목록
          </Button>
        </div>
      </div>

      <Card
        title="재생 컨트롤"
        subtitle="저장된 단계를 순서대로 재생합니다. 난수를 다시 돌리지 않고 기록된 결과를 그대로 보여줍니다."
        right={<span className="chip">{cursor} / {total} 단계</span>}
      >
        <div className="stack">
          <div className="btn-row">
            <Button
              onClick={() => {
                setPlaying(false);
                setCursor(0);
              }}
              disabled={cursor === 0}
            >
              처음으로
            </Button>
            <Button
              onClick={() => {
                setPlaying(false);
                setCursor((c) => Math.max(0, c - 1));
              }}
              disabled={cursor === 0}
            >
              ◀ 이전
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                if (cursor >= total) setCursor(0);
                setPlaying((p) => !p);
              }}
            >
              {playing ? '❚❚ 일시정지' : '▶ 재생'}
            </Button>
            <Button
              onClick={() => {
                setPlaying(false);
                setCursor((c) => Math.min(total, c + 1));
              }}
              disabled={cursor === total}
            >
              다음 ▶
            </Button>
            <Button
              onClick={() => {
                setPlaying(false);
                setCursor(total);
              }}
              disabled={cursor === total}
            >
              마지막
            </Button>
          </div>
          <input
            type="range"
            min={0}
            max={total}
            value={cursor}
            aria-label="재현 단계"
            onChange={(e) => {
              setPlaying(false);
              setCursor(Number(e.target.value));
            }}
          />
          <Progress value={total ? cursor / total : 0} label={`${cursor} / ${total} 단계`} />
          <div className="hint-box">
            재현은 저장된 초기 상태·시드·모델 버전·평가 프로필 스냅샷을 기준으로 합니다. 확률 수치는 저장 당시 추정 모델 값이며
            현재 모델과 다를 수 있습니다.
          </div>
        </div>
      </Card>

      <div className="stat-grid">
        <Stat label="현재 레벨" value={`+${current.level}`} />
        <Stat label="누적 유효 명중" value={`${hits} / ${record.target}`} tone={hits >= record.target ? 'ok' : undefined} />
        <Stat label="현재 점수" value={step ? fmt(step.scoreAfter, 1) : '—'} sub="단계 기록 기준" />
        <Stat label="달성 확률" value={step ? pct(step.probAfter) : '—'} sub="저장 당시 추정" />
        <Stat label="최종 결과" value={`${record.finalHits} / ${record.target}`} sub={`${fmt(record.finalScore, 1)}점 (${record.grade})`} />
        <Stat label="판정" value={<span className="tiny">{BADGE_LABEL[record.badge] ?? record.badge}</span>} />
      </div>

      <div className="grid grid-2">
        <Card title="현재 부옵션 상태" subtitle="선택한 단계까지 적용한 결과입니다.">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>옵션</th>
                  <th className="num">롤</th>
                  <th>유효</th>
                </tr>
              </thead>
              <tbody>
                {current.substats.map((s) => (
                  <tr key={s.id}>
                    <td>{substatLabel(s.id)}</td>
                    <td className="num">{s.rolls}</td>
                    <td>{valid.includes(s.id) ? <span className="chip chip-ok">유효</span> : <span className="chip">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="현재 단계 상세" subtitle={step ? `${cursor}번째 단계` : '아직 재생 전(초기 상태)'}>
          {step ? (
            <div className="stack">
              <div className="kv">
                <span>레벨</span>
                <span>+{step.level}</span>
              </div>
              <div className="kv">
                <span>이벤트</span>
                <span>{step.action === 'unlock' ? '4번째 옵션 해금' : step.action === 'roll' ? '부옵션 롤' : '중단'}</span>
              </div>
              <div className="kv">
                <span>선택 옵션</span>
                <span>{step.substatId ? substatLabel(step.substatId) : '—'}</span>
              </div>
              <div className="kv">
                <span>유효 명중</span>
                <span>
                  {step.hitsBefore} → {step.hitsAfter}
                </span>
              </div>
              <div className="kv">
                <span>복합 점수</span>
                <span>
                  {fmt(step.scoreBefore, 1)} → {fmt(step.scoreAfter, 1)}
                </span>
              </div>
              <div className="kv">
                <span>달성 확률</span>
                <span>
                  {pct(step.probBefore)} → {pct(step.probAfter)}
                </span>
              </div>
              {step.stopRule && <div className="banner">스탑 룰 발동: {step.stopRule}</div>}
              {step.action === 'unlock' && (
                <p className="field-hint">4번째 옵션 해금 자체는 명중이 아닙니다. 해금된 옵션이 유효일 때만 유효 줄 1개로 계산됩니다.</p>
              )}
            </div>
          ) : (
            <p className="field-hint">‘재생’ 또는 ‘다음’을 눌러 단계를 진행하세요. 초기 부옵션은 {record.initialSubstats.length}줄입니다.</p>
          )}
        </Card>
      </div>

      <Card title="전체 단계" subtitle="행을 누르면 해당 시점으로 이동합니다.">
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
                <th className="num">확률</th>
              </tr>
            </thead>
            <tbody>
              {steps.map((s, i) => (
                <tr
                  key={i}
                  onClick={() => {
                    setPlaying(false);
                    setCursor(i + 1);
                  }}
                  style={{ cursor: 'pointer', background: i === cursor - 1 ? 'color-mix(in srgb, var(--accent) 12%, transparent)' : undefined }}
                >
                  <td>{i + 1}</td>
                  <td>+{s.level}</td>
                  <td>{s.action === 'unlock' ? '해금' : s.action === 'roll' ? '롤' : '중단'}</td>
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
