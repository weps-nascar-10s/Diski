import React from 'react';

export function BarList({
  data,
  suffix,
  max,
}: {
  data: { label: string; value: number; sub?: string }[];
  suffix?: string;
  max?: number;
}) {
  const top = max ?? Math.max(1, ...data.map((d) => d.value));
  if (!data.length) return <p className="muted">데이터 없음</p>;
  return (
    <ul className="bar-list">
      {data.map((d) => (
        <li key={d.label}>
          <div className="bar-row">
            <span className="bar-label">{d.label}</span>
            <span className="bar-value">
              {d.value}
              {suffix ?? ''}
              {d.sub ? <span className="muted"> {d.sub}</span> : null}
            </span>
          </div>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${top > 0 ? (d.value / top) * 100 : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Histogram({ data }: { data: { hits: number; count: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((a, d) => a + d.count, 0);
  if (total === 0) return <p className="muted">데이터 없음</p>;
  return (
    <div className="histogram" role="img" aria-label={`유효 명중 분포, 총 ${total}회`}>
      {data.map((d) => (
        <div className="hist-col" key={d.hits}>
          <div className="hist-bar-wrap">
            <div
              className="hist-bar"
              style={{ height: `${(d.count / max) * 100}%` }}
              title={`${d.hits}명중: ${d.count}회 (${total ? ((d.count / total) * 100).toFixed(1) : 0}%)`}
            />
          </div>
          <div className="hist-count">{d.count}</div>
          <div className="hist-label">{d.hits}</div>
        </div>
      ))}
    </div>
  );
}

const COLORS = ['var(--accent)', 'var(--accent-2)', 'var(--ok)', 'var(--warn)', 'var(--bad)', 'var(--text-dim)'];

export function Donut({ data }: { data: { label: string; value: number }[] }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  if (total === 0) return <p className="muted">데이터 없음</p>;
  let acc = 0;
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 100 100" className="donut" role="img" aria-label="점수 등급 분포">
        <circle cx="50" cy="50" r={radius} fill="none" stroke="var(--surface-2)" strokeWidth="14" />
        {data.map((d, i) => {
          const frac = d.value / total;
          const dash = frac * circumference;
          const el = (
            <circle
              key={d.label}
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke={COLORS[i % COLORS.length]}
              strokeWidth="14"
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-acc * circumference}
              transform="rotate(-90 50 50)"
            />
          );
          acc += frac;
          return el;
        })}
      </svg>
      <ul className="donut-legend">
        {data.map((d, i) => (
          <li key={d.label}>
            <span className="legend-dot" style={{ background: COLORS[i % COLORS.length] }} />
            {d.label} <strong>{d.value}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Sparkline({ values, height = 36 }: { values: number[]; height?: number }) {
  if (values.length < 2) return <span className="muted">—</span>;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = Math.max(1, max - min);
  const points = values
    .map((v, i) => `${(i / (values.length - 1)) * 100},${100 - ((v - min) / span) * 100}`)
    .join(' ');
  return (
    <svg className="sparkline" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ height }} aria-hidden="true">
      <polyline points={points} fill="none" stroke="var(--accent)" strokeWidth="4" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
