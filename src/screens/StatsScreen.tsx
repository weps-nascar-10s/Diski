import React, { useMemo, useState } from 'react';
import { Card, Chip, Empty, Stat } from '../components/ui';
import { substatLabel } from '../lib/defs';
import { fmt, fmtDateTime, pct } from '../lib/format';
import { wilson } from '../lib/util';
import { BADGE_LABEL } from '../lib/badge';
import { outcomeCounts, recommendationAccuracy, recommendationRows, strongRecommendationSuccess } from '../lib/recordStats';
import { navigate } from '../lib/router';
import { useStore } from '../store/store';

const GRADE_COLORS = ['var(--accent)', 'var(--accent-2)', 'var(--ok)', 'var(--warn)', 'var(--bad)', 'var(--dead)'];

export default function StatsScreen() {
  const { data } = useStore();
  const [period, setPeriod] = useState<'all' | '30' | '7'>('all');
  const [presetFilter, setPresetFilter] = useState('');

  const presetNames = useMemo(() => Array.from(new Set(data.records.map((r) => r.presetName))), [data.records]);

  const records = useMemo(() => {
    const now = Date.now();
    const limit = period === 'all' ? null : now - Number(period) * 24 * 3600 * 1000;
    return data.records.filter((r) => {
      if (limit != null && r.createdAt < limit) return false;
      if (presetFilter && r.presetName !== presetFilter) return false;
      return true;
    });
  }, [data.records, period, presetFilter]);

  const stats = useMemo(() => {
    const n = records.length;
    const scores = records.map((r) => r.finalScore);
    const meanScore = n ? scores.reduce((a, b) => a + b, 0) / n : 0;
    const maxScore = n ? Math.max(...scores) : 0;
    const minScore = n ? Math.min(...scores) : 0;
    const meanHits = n ? records.reduce((a, r) => a + r.finalHits, 0) / n : 0;
    const goalCount = records.filter((r) => r.goalAchieved).length;
    const ci = wilson(goalCount, n);
    const gradeCounts: Record<string, number> = {};
    for (const r of records) gradeCounts[r.grade] = (gradeCounts[r.grade] ?? 0) + 1;
    const bins = Array.from({ length: 10 }, (_, i) => ({ label: `${i * 10}~${i * 10 + 9}`, count: 0 }));
    for (const s of scores) bins[Math.min(9, Math.max(0, Math.floor(s / 10)))].count += 1;
    const slots = [1, 2, 3, 4, 5, 6].map((slot) => {
      const list = records.filter((r) => r.slot === slot);
      return {
        slot,
        count: list.length,
        mean: list.length ? list.reduce((a, r) => a + r.finalScore, 0) / list.length : 0,
        goalRate: list.length ? list.filter((r) => r.goalAchieved).length / list.length : 0,
      };
    });
    const sets: Record<string, { count: number; sum: number; goals: number }> = {};
    for (const r of records) {
      const key = r.setName ?? '세트 미지정';
      if (!sets[key]) sets[key] = { count: 0, sum: 0, goals: 0 };
      sets[key].count += 1;
      sets[key].sum += r.finalScore;
      if (r.goalAchieved) sets[key].goals += 1;
    }
    const presets: Record<string, { count: number; sum: number; goals: number }> = {};
    for (const r of records) {
      const key = r.presetName;
      if (!presets[key]) presets[key] = { count: 0, sum: 0, goals: 0 };
      presets[key].count += 1;
      presets[key].sum += r.finalScore;
      if (r.goalAchieved) presets[key].goals += 1;
    }
    const optionRolls: Record<string, number> = {};
    for (const r of records) {
      for (const st of r.steps) {
        if (st.action !== 'stop' && st.substatId) optionRolls[st.substatId] = (optionRolls[st.substatId] ?? 0) + 1;
      }
    }
    return {
      n,
      meanScore,
      maxScore,
      minScore,
      meanHits,
      goalCount,
      ci,
      gradeCounts,
      bins,
      slots,
      sets,
      presets,
      optionRolls,
      outcomes: outcomeCounts(records),
      accuracy: recommendationAccuracy(records),
      strong: strongRecommendationSuccess(records),
      recommendationRows: recommendationRows(records),
    };
  }, [records]);

  const gradeEntries = Object.entries(stats.gradeCounts).sort((a, b) => b[1] - a[1]);
  const totalRolls = Object.values(stats.optionRolls).reduce((a, b) => a + b, 0);

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>통계 대시보드</h1>
          <p>저장된 기록만 집계합니다. 기록이 없으면 0 또는 데이터 없음으로 표시합니다.</p>
        </div>
      </div>

      <Card title="집계 범위">
        <div className="row">
          <Chip active={period === 'all'} onClick={() => setPeriod('all')}>
            전체 기간
          </Chip>
          <Chip active={period === '30'} onClick={() => setPeriod('30')}>
            최근 30일
          </Chip>
          <Chip active={period === '7'} onClick={() => setPeriod('7')}>
            최근 7일
          </Chip>
          <select className="select" style={{ width: 'auto' }} value={presetFilter} onChange={(e) => setPresetFilter(e.target.value)}>
            <option value="">모든 프리셋</option>
            {presetNames.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <span className="chip">{stats.n}건 집계</span>
        </div>
      </Card>

      {stats.n === 0 ? (
        <Card>
          <Empty
            title="집계할 저장 기록이 없습니다"
            desc="통계는 저장 버튼으로 남긴 기록만 사용합니다. 시뮬레이션 반복 실행은 누적 실행 횟수에만 반영되고 기록으로 자동 저장되지 않습니다."
            action={<button className="btn btn-primary" onClick={() => navigate('calculator')}>계산기에서 기록 저장</button>}
          />
        </Card>
      ) : null}

      <div className="stat-grid">
        <Stat label="저장 기록 수" value={stats.n} sub={`전체 ${data.records.length}건 중`} />
        <Stat label="누적 시뮬 실행" value={data.meta.totalSimRuns.toLocaleString()} sub="전체 기간 · 기록과 별개" />
        <Stat label="평균 복합 점수" value={stats.n ? fmt(stats.meanScore) : '데이터 없음'} />
        <Stat label="최고 / 최저" value={stats.n ? `${fmt(stats.maxScore)} / ${fmt(stats.minScore)}` : '데이터 없음'} />
        <Stat label="평균 유효 명중" value={stats.n ? fmt(stats.meanHits) : '데이터 없음'} />
        <Stat label="목표 달성률" value={stats.n ? pct(stats.goalCount / stats.n) : '데이터 없음'} sub={stats.n ? `${stats.goalCount} / ${stats.n}건` : undefined} />
        <Stat label="달성률 95% 구간" value={stats.n ? `${pct(stats.ci.low, 1)} ~ ${pct(stats.ci.high, 1)}` : '데이터 없음'} sub="윌슨 구간" />
        <Stat label="최근 기록" value={<span className="tiny">{data.records[0] ? fmtDateTime(data.records[0].createdAt) : '없음'}</span>} />
        <Stat
          label="실제 결과 기록"
          value={`${stats.outcomes.recorded} / ${stats.n}`}
          sub={stats.outcomes.unrecorded > 0 ? '미기록은 정확도 제외' : '모두 기록됨'}
        />
        <Stat label="성공(유지) / 실패(폐기)" value={`${stats.outcomes.keep} / ${stats.outcomes.discard}`} sub="사용자 실제 결과" />
        <Stat
          label="추천 정확도"
          value={stats.accuracy.accuracy == null ? '데이터 없음' : pct(stats.accuracy.accuracy)}
          sub={stats.accuracy.directional > 0 ? `${stats.accuracy.correct} / ${stats.accuracy.directional}건 방향성 판정` : '방향성 판정 기록 없음'}
          tone={stats.accuracy.accuracy == null ? undefined : stats.accuracy.accuracy >= 0.5 ? 'ok' : 'warn'}
        />
        <Stat
          label="강력 추천 성공률"
          value={stats.strong.successRate == null ? '데이터 없음' : pct(stats.strong.successRate)}
          sub={stats.strong.recorded > 0 ? `${stats.strong.kept} / ${stats.strong.recorded}건 유지` : '강력 추천 실제 결과 없음'}
          tone={stats.strong.successRate == null ? undefined : stats.strong.successRate >= 0.5 ? 'ok' : 'warn'}
        />
      </div>

      {stats.n > 0 && (
        <Card
          title="추천 판정 vs 실제 결과"
          subtitle="사용자가 기록한 유지/폐기 결과로만 계산합니다. 미기록과 ‘가능’ 보류 판정은 정확도에서 제외합니다."
        >
          <div className="grid grid-2">
            <div className="list-item">
              <div className="kv">
                <span>실제 결과가 기록된 건</span>
                <span>{stats.outcomes.recorded} / {stats.n}건</span>
              </div>
              <div className="kv">
                <span>방향성 판정 정확도</span>
                <span>{stats.accuracy.accuracy == null ? '데이터 없음' : `${pct(stats.accuracy.accuracy)} (${stats.accuracy.correct}/${stats.accuracy.directional})`}</span>
              </div>
              <div className="kv">
                <span>보류(가능) 판정 제외</span>
                <span>{stats.accuracy.neutral}건</span>
              </div>
              <p className="field-hint">
                달성·강력 추천은 ‘유지’, 비추천·폐기는 ‘폐기’와 비교합니다. 실제 결과가 없는 기록은 성공률을 임의로 채우지 않습니다.
              </p>
            </div>
            <div className="list-item">
              <div className="kv">
                <span>강력 추천 전체</span>
                <span>{stats.strong.total}건</span>
              </div>
              <div className="kv">
                <span>실제 결과 기록</span>
                <span>{stats.strong.recorded}건</span>
              </div>
              <div className="kv">
                <span>유지(성공) / 폐기(실패)</span>
                <span>{stats.strong.kept} / {stats.strong.discarded}</span>
              </div>
              <div className="kv">
                <span>강력 추천 실제 성공률</span>
                <span>{stats.strong.successRate == null ? '데이터 없음' : pct(stats.strong.successRate)}</span>
              </div>
            </div>
          </div>

          {stats.outcomes.recorded === 0 ? (
            <p className="field-hint">
              아직 실제 결과 기록이 없습니다. 강화 기록 목록이나 상세 화면에서 각 기록의 ‘유지/폐기’를 선택하면 추천 정확도와 강력 추천 성공률이 계산됩니다.
            </p>
          ) : (
            <>
              <div className="table-wrap" style={{ marginTop: 10 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>추천 판정</th>
                      <th className="num">전체</th>
                      <th className="num">실제 기록</th>
                      <th className="num">유지</th>
                      <th className="num">폐기</th>
                      <th className="num">유지율</th>
                      <th className="num">정확도</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.recommendationRows.filter((r) => r.total > 0).map((r) => (
                      <tr key={r.badge}>
                        <td>{r.label}</td>
                        <td className="num">{r.total}</td>
                        <td className="num">{r.recorded}</td>
                        <td className="num">{r.kept}</td>
                        <td className="num">{r.discarded}</td>
                        <td className="num">{r.keepRate == null ? '—' : pct(r.keepRate)}</td>
                        <td className="num">{r.accuracy == null ? '—' : pct(r.accuracy)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="bar-list" style={{ marginTop: 12 }}>
                {stats.recommendationRows.filter((r) => r.total > 0 && r.recorded > 0).map((r) => (
                  <li key={r.badge}>
                    <div className="bar-row">
                      <span className="bar-label">{r.label} · 실제 유지 {r.kept}/{r.recorded}</span>
                      <span className="bar-value">{r.keepRate == null ? '데이터 없음' : pct(r.keepRate)}</span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${(r.keepRate ?? 0) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </div>
            </>
          )}
        </Card>
      )}

      {stats.n > 0 && (
        <>
          <div className="grid grid-2">
            <Card title="점수 등급 분포">
              <div className="donut-wrap">
                <svg viewBox="0 0 42 42" className="donut" role="img" aria-label="등급 분포 도넛 차트">
                  <circle cx="21" cy="21" r="15.915" fill="none" stroke="var(--surface-3)" strokeWidth="6" />
                  {(() => {
                    let acc = 0;
                    return gradeEntries.map(([grade, count], i) => {
                      const frac = count / stats.n;
                      const dash = `${frac * 100} ${100 - frac * 100}`;
                      const offset = 25 - acc * 100;
                      acc += frac;
                      return (
                        <circle
                          key={grade}
                          cx="21"
                          cy="21"
                          r="15.915"
                          fill="none"
                          stroke={GRADE_COLORS[i % GRADE_COLORS.length]}
                          strokeWidth="6"
                          strokeDasharray={dash}
                          strokeDashoffset={offset}
                        />
                      );
                    });
                  })()}
                  <text x="21" y="20.5" textAnchor="middle" fontSize="5" fill="var(--text)" fontWeight="700">
                    {stats.n}
                  </text>
                  <text x="21" y="25" textAnchor="middle" fontSize="2.6" fill="var(--text-dim)">
                    기록
                  </text>
                </svg>
                <ul className="donut-legend">
                  {gradeEntries.map(([g, c], i) => (
                    <li key={g}>
                      <span className="legend-dot" style={{ background: GRADE_COLORS[i % GRADE_COLORS.length] }} />
                      {g}등급 · {c}건 ({pct(c / stats.n, 1)})
                    </li>
                  ))}
                </ul>
              </div>
            </Card>

            <Card title="복합 점수 히스토그램" subtitle="10점 구간">
              <div className="histogram" role="img" aria-label="점수 히스토그램">
                {stats.bins.map((b) => {
                  const max = Math.max(1, ...stats.bins.map((x) => x.count));
                  return (
                    <div className="hist-col" key={b.label}>
                      <div className="hist-count">{b.count}</div>
                      <div className="hist-bar-wrap">
                        <div className="hist-bar" style={{ height: `${(b.count / max) * 100}%` }} />
                      </div>
                      <div className="hist-label">{b.label.split('~')[0]}</div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          <div className="grid grid-2">
            <Card title="슬롯별 성과" subtitle="저장 기록 기준 평균 점수와 달성률">
              <ul className="bar-list">
                {stats.slots.map((s) => (
                  <li key={s.slot}>
                    <div className="bar-row">
                      <span className="bar-label">
                        {s.slot}번 슬롯 · {s.count}건
                      </span>
                      <span className="bar-value">
                        {s.count ? `${fmt(s.mean, 1)}점 · 달성 ${pct(s.goalRate, 0)}` : '데이터 없음'}
                      </span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${s.mean}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </Card>

            <Card title="옵션별 강화 배정" subtitle="기록에 남은 단계의 롤/해금 선택 횟수">
              {totalRolls === 0 ? (
                <p className="field-hint">
                  시뮬레이션 단계(steps)가 있는 기록이 없습니다. 계산기 수동 저장의 변경 이력은 해당 기록의 ‘재현’
                  화면에서 확인할 수 있습니다(이 통계는 시뮬레이션 단계만 집계).
                </p>
              ) : (
                <ul className="bar-list">
                  {Object.entries(stats.optionRolls)
                    .sort((a, b) => b[1] - a[1])
                    .map(([id, count]) => (
                      <li key={id}>
                        <div className="bar-row">
                          <span className="bar-label">{substatLabel(id as never)}</span>
                          <span className="bar-value">
                            {count}회 ({pct(count / totalRolls, 1)})
                          </span>
                        </div>
                        <div className="bar-track">
                          <div className="bar-fill" style={{ width: `${(count / totalRolls) * 100}%` }} />
                        </div>
                      </li>
                    ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="grid grid-2">
            <Card title="세트별 성과">
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>세트</th>
                      <th className="num">기록</th>
                      <th className="num">평균 점수</th>
                      <th className="num">달성률</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(stats.sets)
                      .sort((a, b) => b[1].count - a[1].count)
                      .map(([name, s]) => (
                        <tr key={name}>
                          <td>{name}</td>
                          <td className="num">{s.count}</td>
                          <td className="num">{fmt(s.sum / s.count, 1)}</td>
                          <td className="num">{pct(s.goals / s.count, 1)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card title="캐릭터(프리셋)별 성과">
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>프리셋</th>
                      <th className="num">기록</th>
                      <th className="num">평균 점수</th>
                      <th className="num">달성률</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(stats.presets)
                      .sort((a, b) => b[1].count - a[1].count)
                      .map(([name, s]) => (
                        <tr key={name}>
                          <td>{name}</td>
                          <td className="num">{s.count}</td>
                          <td className="num">{fmt(s.sum / s.count, 1)}</td>
                          <td className="num">{pct(s.goals / s.count, 1)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <Card title="최근 판정 분포">
            <div className="chip-row">
              {Object.entries(
                records.reduce<Record<string, number>>((acc, r) => {
                  acc[r.badge] = (acc[r.badge] ?? 0) + 1;
                  return acc;
                }, {}),
              ).map(([b, c]) => (
                <span className="chip" key={b}>
                  {BADGE_LABEL[b] ?? b} · {c}건
                </span>
              ))}
            </div>
          </Card>
        </>
      )}

      <p className="field-hint">
        통계는 저장 시점 스냅샷 값(점수·명중·프로필)을 그대로 집계합니다. 프리셋/프로필을 수정해도 과거 기록의 점수는
        바뀌지 않습니다(상세 화면의 ‘현재 기준 재평가’에서 별도 비교).
      </p>
    </div>
  );
}
