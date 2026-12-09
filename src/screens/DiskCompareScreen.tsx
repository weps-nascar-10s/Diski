import React, { useEffect, useMemo, useState } from 'react';
import { BadgePill, Button, Card, Chip, Empty, IssueList, Stat } from '../components/ui';
import { DiskEditor } from '../components/DiskEditor';
import { analyze } from '../lib/prob';
import { assess, filterContext } from '../lib/badge';
import { computeScore } from '../lib/score';
import { resolveTarget, validateDisk } from '../lib/hits';
import { makeDisk } from '../lib/defs';
import { fmt, pct } from '../lib/format';
import { navigate } from '../lib/router';
import { useStore } from '../store/store';
import type { DiskState } from '../lib/types';

function metrics(disk: DiskState, preset: any, profile: any) {
  const target = preset ? resolveTarget(preset, disk.slot) : 3;
  const analysis = preset
    ? analyze({ disk, valid: preset.valid, target })
    : analyze({ disk, valid: [], target: 3 });
  const score = preset ? computeScore(disk, preset, profile, analysis) : null;
  const badge = preset ? assess(disk, preset, analysis, filterContext(disk, preset)) : null;
  return { target, analysis, score, badge };
}

export default function DiskCompareScreen() {
  const { data } = useStore();
  const [presetId, setPresetId] = useState<string>((data.activePresetId as string | null) ?? data.presets[0]?.id ?? '');
  const [profileId, setProfileId] = useState<string>(data.activeProfileId ?? data.profiles[0]?.id ?? '');
  const preset = data.presets.find((p) => p.id === presetId) ?? null;
  const profile = data.profiles.find((p) => p.id === profileId) ?? data.profiles[0];

  const [diskA, setDiskA] = useState<DiskState>(() => makeDisk(preset));
  const [diskB, setDiskB] = useState<DiskState>(() => makeDisk(preset));

  useEffect(() => {
    setDiskA(makeDisk(preset));
    setDiskB(makeDisk(preset));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetId]);

  const mA = useMemo(() => metrics(diskA, preset, profile), [diskA, preset, profile]);
  const mB = useMemo(() => metrics(diskB, preset, profile), [diskB, preset, profile]);

  const winner =
    mA.score && mB.score
      ? mA.score.total > mB.score.total
        ? 'A'
        : mB.score.total > mA.score.total
          ? 'B'
          : 'tie'
      : null;

  if (data.presets.length === 0) {
    return (
      <div className="stack">
        <div className="page-head">
          <div>
            <h1>디스크 비교</h1>
            <p>두 디스크 중 어느 쪽을 장착할지 비교합니다.</p>
          </div>
        </div>
        <Card>
          <Empty
            title="프리셋이 필요합니다"
            desc="유효 옵션과 목표 명중은 프리셋에서 결정됩니다. 프리셋을 먼저 만드세요."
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

  const issuesA = validateDisk(diskA);
  const issuesB = validateDisk(diskB);

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>디스크 비교 (A vs B)</h1>
          <p>같은 프리셋 기준으로 두 디스크의 유효 명중·확률·점수·판정을 비교합니다.</p>
        </div>
      </div>

      <Card title="기준 설정" subtitle="프리셋과 평가 프로필을 고르면 두 디스크가 같은 기준으로 계산됩니다.">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <select
            className="select"
            style={{ minWidth: 180 }}
            value={presetId}
            onChange={(e) => setPresetId(e.target.value)}
            aria-label="프리셋 선택"
          >
            {data.presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            className="select"
            style={{ minWidth: 160 }}
            value={profileId}
            onChange={(e) => setProfileId(e.target.value)}
            aria-label="평가 프로필 선택"
          >
            {data.profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </Card>

      <div className="grid grid-2">
        <Card title="디스크 A" subtitle={winner === 'A' ? '★ 더 좋음' : ''}>
          <DiskEditor disk={diskA} onChange={setDiskA} sets={data.sets} onEnsureSet={() => null} />
          {issuesA.length > 0 && <IssueList issues={issuesA} />}
        </Card>
        <Card title="디스크 B" subtitle={winner === 'B' ? '★ 더 좋음' : ''}>
          <DiskEditor disk={diskB} onChange={setDiskB} sets={data.sets} onEnsureSet={() => null} />
          {issuesB.length > 0 && <IssueList issues={issuesB} />}
        </Card>
      </div>

      <Card title="비교 결과" subtitle={winner === 'tie' ? '동점' : winner ? `${winner}가 더 좋습니다` : ''}>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>항목</th>
                <th className="num">디스크 A</th>
                <th className="num">디스크 B</th>
                <th className="num">차이 (B-A)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>유효 명중</td>
                <td className="num">{mA.analysis.hits} / {mA.target}</td>
                <td className="num">{mB.analysis.hits} / {mB.target}</td>
                <td className="num">{mB.analysis.hits - mA.analysis.hits}</td>
              </tr>
              <tr>
                <td>달성 확률</td>
                <td className="num">{pct(mA.analysis.successProb)}</td>
                <td className="num">{pct(mB.analysis.successProb)}</td>
                <td className="num">{pct(mB.analysis.successProb - mA.analysis.successProb)}</td>
              </tr>
              <tr>
                <td>복합 점수</td>
                <td className="num">{mA.score ? mA.score.total : '—'}</td>
                <td className="num">{mB.score ? mB.score.total : '—'}</td>
                <td className="num">{mA.score && mB.score ? mB.score.total - mA.score.total : '—'}</td>
              </tr>
              <tr>
                <td>판정</td>
                <td className="num">{mA.badge ? mA.badge.verdictText : '—'}</td>
                <td className="num">{mB.badge ? mB.badge.verdictText : '—'}</td>
                <td className="num">—</td>
              </tr>
              <tr>
                <td>기대 유효 명중</td>
                <td className="num">{fmt(mA.analysis.expectedHits)}</td>
                <td className="num">{fmt(mB.analysis.expectedHits)}</td>
                <td className="num">{fmt(mB.analysis.expectedHits - mA.analysis.expectedHits)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {winner && winner !== 'tie' && (
          <p className="field-hint" style={{ marginTop: 8 }}>
            디스크 {winner}가 복합 점수 기준으로 더 좋습니다. 데미지까지 비교하려면 강습 계산기(데미지·강습 계산기)를 사용하세요.
          </p>
        )}
        <div className="btn-row" style={{ marginTop: 8 }}>
          <Button size="sm" onClick={() => navigate('damage')}>
            강습 계산기로 이동
          </Button>
        </div>
      </Card>
    </div>
  );
}
