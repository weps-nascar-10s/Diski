import React from 'react';
import { Button, Card, Empty } from '../components/ui';
import { BADGE_LABEL } from '../lib/badge';
import { fmt, fmtDateTime } from '../lib/format';
import { navigate } from '../lib/router';
import { ORIGIN_LABEL } from '../lib/record';
import { useStore } from '../store/store';

export default function CompareScreen({ params }: { params: URLSearchParams }) {
  const { data } = useStore();
  const ids = (params.get('ids') ?? '').split(',').filter(Boolean);
  const records = ids.map((id) => data.records.find((r) => r.id === id)).filter((r): r is NonNullable<typeof r> => !!r);

  if (records.length < 2) {
    return (
      <Card>
        <Empty
          title="비교할 기록이 부족합니다"
          desc="기록 목록에서 2~4개를 선택해 비교하세요."
          action={<Button onClick={() => navigate('records')}>기록 목록</Button>}
        />
      </Card>
    );
  }

  const rows: { label: string; render: (i: number) => React.ReactNode }[] = [
    { label: '기록 이름', render: (i) => <strong>{records[i].name}</strong> },
    { label: '저장 시각', render: (i) => fmtDateTime(records[i].createdAt) },
    { label: '출처', render: (i) => ORIGIN_LABEL[records[i].origin] },
    { label: '프리셋 / 프로필', render: (i) => `${records[i].presetName} / ${records[i].profileName}` },
    { label: '슬롯 / 세트', render: (i) => `${records[i].slot}번 / ${records[i].setName ?? '미지정'}` },
    { label: '유효 명중 / 목표', render: (i) => `${records[i].finalHits} / ${records[i].target}` },
    { label: '목표 달성', render: (i) => (records[i].goalAchieved ? '달성' : '미달') },
    { label: '복합 점수 / 등급', render: (i) => `${fmt(records[i].finalScore, 1)} / ${records[i].grade}` },
    { label: '판정', render: (i) => BADGE_LABEL[records[i].badge] ?? records[i].badge },
    {
      label: '강화/변경 이력',
      render: (i) =>
        records[i].steps.length > 0
          ? `${records[i].steps.filter((s) => s.action !== 'stop').length}단계`
          : `${Math.max(0, (records[i].history?.length ?? 0) - 1)}회 변경`,
    },
    { label: '시드', render: (i) => records[i].seed || '—' },
    { label: '모델 버전', render: (i) => records[i].modelVersion },
    { label: '태그', render: (i) => records[i].tags.join(', ') || '—' },
    { label: '메모', render: (i) => records[i].notes || '—' },
  ];

  const bestScore = Math.max(...records.map((r) => r.finalScore));

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>기록 비교</h1>
          <p>{records.length}개 기록을 같은 항목으로 비교합니다. 최고 점수 {fmt(bestScore, 1)}</p>
        </div>
        <div className="btn-row" style={{ marginLeft: 'auto' }}>
          <Button size="sm" variant="ghost" onClick={() => navigate('records')}>
            목록
          </Button>
        </div>
      </div>

      <Card title="비교표">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>항목</th>
                {records.map((r) => (
                  <th key={r.id}>{r.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <td className="muted">{row.label}</td>
                  {records.map((r, i) => (
                    <td key={r.id} style={row.label === '복합 점수 / 등급' && r.finalScore === bestScore ? { color: 'var(--accent)', fontWeight: 700 } : undefined}>
                      {row.render(i)}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td className="muted">바로가기</td>
                {records.map((r) => (
                  <td key={r.id}>
                    <div className="btn-row">
                      <Button size="sm" onClick={() => navigate(`records/${r.id}`)}>
                        상세
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => navigate(`records/${r.id}/replay`)} disabled={r.steps.length === 0}>
                        재현
                      </Button>
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="field-hint" style={{ marginTop: 8 }}>
          점수는 각 기록 저장 시점의 평가 프로필·가중치 스냅샷으로 계산된 값입니다. 서로 다른 프로필의 점수를 동일 기준으로
          해석하지 마세요(상세 화면의 ‘현재 기준 재평가’ 활용).
        </p>
      </Card>
    </div>
  );
}
