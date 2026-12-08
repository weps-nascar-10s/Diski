import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Chip, Empty, Field, IssueList, Modal, NumberInput, Stat } from '../components/ui';
import { SUBSTATS, defaultWeights, makeProfile } from '../lib/defs';
import { analyzeWithPreset } from '../lib/prob';
import { computeScore } from '../lib/score';
import { fmt, pct } from '../lib/format';
import { uid } from '../lib/util';
import type { Axis, EvaluationProfile } from '../lib/types';
import { useActivePreset, useStore } from '../store/store';

const clone = (p: EvaluationProfile): EvaluationProfile => JSON.parse(JSON.stringify(p)) as EvaluationProfile;

const AXES: { key: Axis; label: string }[] = [
  { key: 'atk', label: '공격' },
  { key: 'crit', label: '치명' },
  { key: 'anomaly', label: '이상' },
  { key: 'survival', label: '생존' },
  { key: 'composite', label: '관통/복합' },
];

export default function ProfilesScreen() {
  const { data, upsertProfile, deleteProfile, flash } = useStore();
  const preset = useActivePreset();
  const [selId, setSelId] = useState(data.activeProfileId ?? data.profiles[0].id);
  const source = data.profiles.find((p) => p.id === selId) ?? data.profiles[0];
  const [draft, setDraft] = useState<EvaluationProfile>(clone(source));
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const p = data.profiles.find((x) => x.id === selId);
    if (p) setDraft(clone(p));
  }, [selId, data.profiles]);

  const issues = useMemo(() => {
    const list: { code: string; message: string }[] = [];
    if (!draft.name.trim()) list.push({ code: 'E-PROF-001', message: '프로필 이름을 입력하세요.' });
    const sum = Object.values(draft.components).reduce((a, b) => a + b, 0);
    if (sum <= 0) list.push({ code: 'E-PROF-002', message: '반영 비율이 모두 0이면 점수를 계산할 수 없습니다.' });
    if (draft.gradeBands.length < 2) list.push({ code: 'E-PROF-003', message: '등급 구간은 2개 이상이어야 합니다.' });
    if (draft.gradeBands.some((b) => !b.label.trim())) list.push({ code: 'E-PROF-004', message: '등급 이름을 모두 입력하세요.' });
    return list;
  }, [draft]);

  const comparison = useMemo(() => {
    if (!preset) return [];
    const analysis = analyzeWithPreset(data.disk, preset);
    return data.profiles.map((p) => {
      const score = computeScore(data.disk, preset, p, analysis);
      return { profile: p, score, hits: analysis.hits, target: analysis.target };
    });
  }, [preset, data.disk, data.profiles]);

  const patch = (p: Partial<EvaluationProfile>) => setDraft((d) => ({ ...d, ...p }));

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>평가 프로필</h1>
          <p>복합 점수의 반영 비율·가중치·등급 구간을 프로필별로 관리합니다.</p>
        </div>
        <div className="btn-row" style={{ marginLeft: 'auto' }}>
          <Button
            size="sm"
            onClick={() => {
              const p = makeProfile(uid('prof'), `프로필 ${data.profiles.length + 1}`);
              upsertProfile(p);
              setSelId(p.id);
              flash('새 프로필을 만들었습니다.');
            }}
          >
            + 새 프로필
          </Button>
          <Button
            size="sm"
            onClick={() => {
              const copy = { ...clone(draft), id: uid('prof'), name: `${draft.name} 복사`, createdAt: Date.now() };
              upsertProfile(copy);
              setSelId(copy.id);
              flash('프로필을 복제했습니다.');
            }}
          >
            복제
          </Button>
        </div>
      </div>

      <div className="grid grid-2">
        <Card title="프로필 목록" subtitle="활성 프로필이 계산기·시뮬·플래너 점수에 사용됩니다.">
          <div className="stack">
            {data.profiles.map((p) => (
              <div className="list-item" key={p.id}>
                <div className="row-between">
                  <strong>
                    {p.name} {data.activeProfileId === p.id && <span className="chip chip-ok">활성</span>}
                  </strong>
                  <div className="btn-row">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        upsertProfile(p);
                        flash('활성 프로필을 변경했습니다.');
                      }}
                    >
                      적용
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setSelId(p.id)}>
                      편집
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={data.profiles.length <= 1}
                      onClick={() => setDeleteId(p.id)}
                      title={data.profiles.length <= 1 ? '프로필은 1개 이상 필요합니다' : undefined}
                    >
                      삭제
                    </Button>
                  </div>
                </div>
                <div className="tiny muted">
                  반영 비율: 명중 {p.components.hits} · 가중품질 {p.components.weightQuality} · 적합도 {p.components.statFit} · 확률{' '}
                  {p.components.goalProbability} · 사용자 {p.components.custom}
                </div>
                <div className="chip-row" style={{ marginTop: 4 }}>
                  {p.gradeBands
                    .slice()
                    .sort((a, b) => b.min - a.min)
                    .map((b) => (
                      <span className="chip" key={`${b.label}-${b.min}`}>
                        {b.label} ≥ {b.min}
                      </span>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="현재 디스크 프로필 비교" subtitle="같은 디스크를 각 프로필로 평가한 결과입니다(현재 활성 프리셋 기준).">
          {!preset ? (
            <p className="field-hint">프리셋이 없어 비교할 수 없습니다.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>프로필</th>
                    <th className="num">점수</th>
                    <th>등급</th>
                    <th className="num">명중 / 목표</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.map((c) => (
                    <tr key={c.profile.id} style={c.profile.id === data.activeProfileId ? { color: 'var(--accent)' } : undefined}>
                      <td>
                        {c.profile.name} {c.profile.id === data.activeProfileId && '★'}
                      </td>
                      <td className="num">{fmt(c.score.total, 1)}</td>
                      <td>{c.score.grade}</td>
                      <td className="num">
                        {c.hits} / {c.target}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="field-hint" style={{ marginTop: 8 }}>
            점수 차이는 반영 비율·가중치·등급 구간 설정에서 발생합니다. 어떤 프로필이 “정답”은 아니며, 목적에 맞는 기준을
            선택하세요.
          </p>
        </Card>
      </div>

      <Card title={`프로필 편집 · ${draft.name}`} subtitle="저장 시 활성 프로필로 적용됩니다." right={<Chip>{source.name}</Chip>}>
        <div className="stack">
          <Field label="프로필 이름">
            <input className="input" value={draft.name} onChange={(e) => patch({ name: e.target.value })} maxLength={40} />
          </Field>

          <strong className="small">반영 비율 (0~1)</strong>
          <div className="grid grid-3">
            <Field label="유효 명중">
              <NumberInput value={draft.components.hits} min={0} max={1} step={0.05} onChange={(v) => patch({ components: { ...draft.components, hits: v } })} />
            </Field>
            <Field label="부옵션 가중 품질">
              <NumberInput value={draft.components.weightQuality} min={0} max={1} step={0.05} onChange={(v) => patch({ components: { ...draft.components, weightQuality: v } })} />
            </Field>
            <Field label="목표 적합도">
              <NumberInput value={draft.components.statFit} min={0} max={1} step={0.05} onChange={(v) => patch({ components: { ...draft.components, statFit: v } })} />
            </Field>
            <Field label="달성 가능성">
              <NumberInput value={draft.components.goalProbability} min={0} max={1} step={0.05} onChange={(v) => patch({ components: { ...draft.components, goalProbability: v } })} />
            </Field>
            <Field label="사용자 지정 점수">
              <NumberInput value={draft.components.custom} min={0} max={1} step={0.05} onChange={(v) => patch({ components: { ...draft.components, custom: v } })} />
            </Field>
            <Field label="사용자 지정 점수 값 (0~100)">
              <NumberInput value={draft.customScore} min={0} max={100} onChange={(v) => patch({ customScore: v })} />
            </Field>
          </div>

          <strong className="small">목표 능력치 벡터 (0~5) — 코사인 적합도 기준</strong>
          <div className="grid grid-3">
            {AXES.map((a) => (
              <Field key={a.key} label={a.label}>
                <NumberInput
                  value={draft.statVector[a.key]}
                  min={0}
                  max={5}
                  step={1}
                  onChange={(v) => patch({ statVector: { ...draft.statVector, [a.key]: v } })}
                />
              </Field>
            ))}
          </div>

          <strong className="small">부옵션 가중치 (0~10) — 프로필 가중치가 있으면 프리셋 가중치보다 우선</strong>
          <div className="grid grid-3">
            {SUBSTATS.map((s) => (
              <Field key={s.id} label={s.label}>
                <NumberInput
                  value={draft.weights[s.id] ?? 0}
                  min={0}
                  max={10}
                  step={0.5}
                  onChange={(v) => patch({ weights: { ...draft.weights, [s.id]: v } })}
                />
              </Field>
            ))}
          </div>
          <Button size="sm" variant="ghost" onClick={() => patch({ weights: defaultWeights() })}>
            가중치 기본값으로
          </Button>

          <strong className="small">등급 구간</strong>
          <div className="stack">
            {draft.gradeBands.map((b, i) => (
              <div className="row" key={i}>
                <input
                  className="input"
                  style={{ width: 90 }}
                  value={b.label}
                  aria-label={`${i + 1}번째 등급 이름`}
                  onChange={(e) => {
                    const next = [...draft.gradeBands];
                    next[i] = { ...next[i], label: e.target.value };
                    patch({ gradeBands: next });
                  }}
                />
                <NumberInput
                  value={b.min}
                  min={0}
                  max={100}
                  ariaLabel={`${i + 1}번째 등급 최소 점수`}
                  onChange={(v) => {
                    const next = [...draft.gradeBands];
                    next[i] = { ...next[i], min: v };
                    patch({ gradeBands: next });
                  }}
                />
                <span className="tiny muted">점 이상</span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={draft.gradeBands.length <= 2}
                  onClick={() => patch({ gradeBands: draft.gradeBands.filter((_, idx) => idx !== i) })}
                >
                  삭제
                </Button>
              </div>
            ))}
            <Button size="sm" onClick={() => patch({ gradeBands: [...draft.gradeBands, { label: 'E', min: 0 }] })}>
              + 등급 추가
            </Button>
          </div>

          {issues.length > 0 && <IssueList issues={issues} />}

          <div className="btn-row">
            <Button
              variant="primary"
              disabled={issues.length > 0}
              onClick={() => {
                upsertProfile({
                  ...draft,
                  gradeBands: [...draft.gradeBands].sort((a, b) => b.min - a.min),
                  updatedAt: Date.now(),
                });
                flash('프로필을 저장하고 활성화했습니다.');
              }}
            >
              저장 · 활성화
            </Button>
            <Button variant="ghost" onClick={() => setDraft(clone(source))}>
              되돌리기
            </Button>
          </div>
        </div>
      </Card>

      <Modal
        open={!!deleteId}
        title="프로필 삭제"
        onClose={() => setDeleteId(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteId(null)}>
              취소
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (deleteId) deleteProfile(deleteId);
                if (deleteId === selId) setSelId(data.profiles.find((p) => p.id !== deleteId)?.id ?? data.profiles[0].id);
                setDeleteId(null);
                flash('프로필을 삭제했습니다.');
              }}
            >
              삭제
            </Button>
          </>
        }
      >
        <p>이 프로필을 삭제할까요? 저장된 기록의 프로필 이름은 스냅샷으로 유지됩니다.</p>
      </Modal>
    </div>
  );
}
