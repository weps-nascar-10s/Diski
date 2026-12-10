import React, { useEffect, useState } from 'react';
import { Button, Card, Empty, Progress, Stat } from './ui';
import { substatLabel } from '../lib/defs';
import { fmt, pct } from '../lib/format';
import { navigate } from '../lib/router';
import type { UpgradeRecord } from '../lib/types';

/**
 * 계산기에서 저장한 변경 이력 재생.
 * 시뮬레이션처럼 난수를 다시 돌리는 것이 아니라, 저장 시점에 동결된 입력 스냅샷을 순서대로 보여준다.
 */
export function HistoryReplay({ record }: { record: UpgradeRecord }) {
  const snaps = record.history ?? [];
  const total = snaps.length;
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => setIdx((c) => Math.min(total - 1, c + 1)), 1000);
    return () => window.clearInterval(t);
  }, [playing, total]);

  useEffect(() => {
    if (idx >= total - 1) setPlaying(false);
  }, [idx, total]);

  if (total === 0) return null;

  const cur = snaps[idx];
  const prev = idx > 0 ? snaps[idx - 1] : null;
  const valid = record.valid ?? [];

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>강화 재현 · 계산기 이력</h1>
          <p>
            {record.name} · {record.presetName} · {record.slot}번 슬롯 · 변경 {Math.max(0, total - 1)}회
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
        subtitle="계산기에서 저장 버튼을 누를 때 동결된 입력 변경 스냅샷입니다. 인게임 강화 난수 이벤트를 다시 실행하지 않습니다."
        right={<span className="chip">{idx} / {Math.max(0, total - 1)}</span>}
      >
        <div className="stack">
          <div className="btn-row">
            <Button onClick={() => { setPlaying(false); setIdx(0); }} disabled={idx === 0}>
              처음으로
            </Button>
            <Button onClick={() => { setPlaying(false); setIdx((c) => Math.max(0, c - 1)); }} disabled={idx === 0}>
              ◀ 이전
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                if (idx >= total - 1) setIdx(0);
                setPlaying((p) => !p);
              }}
            >
              {playing ? '❚❚ 일시정지' : '▶ 재생'}
            </Button>
            <Button onClick={() => { setPlaying(false); setIdx((c) => Math.min(total - 1, c + 1)); }} disabled={idx === total - 1}>
              다음 ▶
            </Button>
            <Button onClick={() => { setPlaying(false); setIdx(total - 1); }} disabled={idx === total - 1}>
              마지막
            </Button>
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(0, total - 1)}
            value={idx}
            aria-label="계산기 이력 단계"
            onChange={(e) => {
              setPlaying(false);
              setIdx(Number(e.target.value));
            }}
          />
          <Progress value={total > 1 ? idx / (total - 1) : 1} label={`${idx} / ${Math.max(0, total - 1)} 단계`} />
        </div>
      </Card>

      <div className="stat-grid">
        <Stat label="시점" value={idx === 0 ? '초기' : `${idx}번째 변경`} />
        <Stat label="레벨" value={`+${cur.level}`} />
        <Stat label="유효 명중" value={`${cur.hits} / ${cur.target}`} tone={cur.hits >= cur.target ? 'ok' : undefined} />
        <Stat label="복합 점수" value={fmt(cur.score)} sub="저장 시점 기준" />
        <Stat label="달성 확률" value={pct(cur.successProb)} sub="추정" />
        <Stat label="기대 유효 명중" value={fmt(cur.expectedHits)} />
      </div>

      <div className="grid grid-2">
        <Card title="현재 시점 디스크" subtitle={idx === 0 ? '초기 상태' : cur.label}>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>부옵션</th>
                  <th className="num">롤</th>
                  <th>유효</th>
                </tr>
              </thead>
              <tbody>
                {cur.disk.substats.map((s) => (
                  <tr key={s.id}>
                    <td>{substatLabel(s.id)}</td>
                    <td className="num">{s.rolls}</td>
                    <td>{valid.includes(s.id) ? <span className="chip chip-ok">유효</span> : <span className="chip">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="kv" style={{ marginTop: 8 }}>
            <span>슬롯 / 주옵션</span>
            <span>
              {cur.disk.slot}번 / {substatLabel(cur.disk.mainStat as never)}
            </span>
          </div>
          <div className="kv">
            <span>최초 부옵션 줄 수</span>
            <span>{cur.disk.initialLines}줄</span>
          </div>
        </Card>

        <Card title="변경 내용" subtitle={prev ? '직전 시점과 비교' : '저장된 이력의 시작'}>
          {idx === 0 ? (
            <p className="field-hint">초기 상태입니다. ‘다음’을 눌러 첫 변경을 확인하세요.</p>
          ) : (
            <div className="stack">
              <ul className="small" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.7 }}>
                {cur.changes.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
              <div className="kv">
                <span>유효 명중</span>
                <span>
                  {prev?.hits ?? '—'} → {cur.hits}
                </span>
              </div>
              <div className="kv">
                <span>복합 점수</span>
                <span>
                  {prev ? fmt(prev.score) : '—'} → {fmt(cur.score)}
                </span>
              </div>
              <div className="kv">
                <span>달성 확률</span>
                <span>
                  {prev ? pct(prev.successProb) : '—'} → {pct(cur.successProb)}
                </span>
              </div>
              <div className="kv">
                <span>목표 명중</span>
                <span>{cur.target}</span>
              </div>
            </div>
          )}
        </Card>
      </div>

      <Card title="전체 변경 이력" subtitle="행을 누르면 해당 시점으로 이동합니다.">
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
              {snaps.map((h, i) => (
                <tr
                  key={i}
                  onClick={() => {
                    setPlaying(false);
                    setIdx(i);
                  }}
                  style={{ cursor: 'pointer', background: i === idx ? 'color-mix(in srgb, var(--accent) 12%, transparent)' : undefined }}
                >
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
        <div className="hint-box" style={{ marginTop: 8 }}>
          이 재현은 저장 시점까지 계산기에서 바뀐 슬롯·주옵션·레벨·부옵션·강화 횟수의 스냅샷입니다. 시뮬레이션 기록처럼
          시드로 난수를 재실행하는 방식이 아니며, 저장 이후의 변경은 포함되지 않습니다.
        </div>
      </Card>
    </div>
  );
}
