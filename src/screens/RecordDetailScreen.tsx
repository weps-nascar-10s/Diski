import React, { useMemo, useState } from 'react';
import { Button, Card, Chip, Empty, Modal, Stat } from '../components/ui';
import { BADGE_LABEL, assess } from '../lib/badge';
import { analyze } from '../lib/prob';
import { computeScore } from '../lib/score';
import { computeHits } from '../lib/hits';
import { applySteps, ORIGIN_LABEL, recordStartDisk } from '../lib/record';
import { substatLabel } from '../lib/defs';
import { outcomeLabel, recommendationCorrect } from '../lib/recordStats';
import { copyText, fmt, fmtDateTime, pct } from '../lib/format';
import { navigate } from '../lib/router';
import { useActiveProfile, useStore } from '../store/store';

export default function RecordDetailScreen({ id }: { id: string }) {
  const { data, deleteRecord, flash, setRecordOutcome } = useStore();
  const activeProfile = useActiveProfile();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const record = data.records.find((r) => r.id === id);

  const comparison = useMemo(() => {
    if (!record) return null;
    const preset = data.presets.find((p) => p.id === record.presetId);
    if (!preset) return { available: false as const, reason: '저장 시점 프리셋이 삭제되어 현재 기준 재평가를 할 수 없습니다.' };
    const start = recordStartDisk(record);
    const disk = applySteps(start, record.steps);
    const finalDisk = { ...disk, substats: record.finalSubstats.map((s) => ({ ...s })) };
    const analysis = analyze({ disk: finalDisk, valid: preset.valid, target: record.target });
    const score = computeScore(finalDisk, preset, activeProfile, analysis);
    const badge = assess(finalDisk, preset, analysis);
    return { available: true as const, analysis, score, badge, profileName: activeProfile.name, presetName: preset.name };
  }, [record, data.presets, activeProfile]);

  if (!record) {
    return (
      <Card>
        <Empty title="기록을 찾을 수 없습니다" desc="삭제되었거나 잘못된 주소입니다." action={<Button onClick={() => navigate('records')}>기록 목록</Button>} />
      </Card>
    );
  }

  const startHits = record.steps.length > 0 ? record.steps[0].hitsBefore : record.finalHits;
  const initialHits = computeHits(record.initialSubstats, record.valid ?? []).hits;
  const hasHistory = (record.history?.length ?? 0) > 0;
  const hasReplay = record.steps.length > 0 || hasHistory;
  const storedProb = hasHistory ? record.history![record.history!.length - 1].successProb : null;
  const changeCount = record.steps.length > 0 ? record.steps.filter((s) => s.action !== 'stop').length : Math.max(0, (record.history?.length ?? 0) - 1);

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>{record.name}</h1>
          <p>
            {ORIGIN_LABEL[record.origin]} · {fmtDateTime(record.createdAt)} · {record.presetName} · {record.slot}번 슬롯
          </p>
        </div>
        <div className="btn-row" style={{ marginLeft: 'auto' }}>
          <Button size="sm" variant="ghost" onClick={() => navigate('records')}>
            목록
          </Button>
          <Button size="sm" onClick={() => navigate(`records/${record.id}/replay`)} disabled={!hasReplay}>
            재현
          </Button>
          <Button size="sm" variant="danger" onClick={() => setConfirmDelete(true)}>
            삭제
          </Button>
        </div>
      </div>

      <div className="stat-grid">
        <Stat label="최종 유효 명중" value={`${record.finalHits} / ${record.target}`} tone={record.goalAchieved ? 'ok' : 'warn'} />
        <Stat label="복합 점수" value={`${fmt(record.finalScore, 1)} (${record.grade})`} />
        <Stat label="판정" value={<span className="tiny">{BADGE_LABEL[record.badge] ?? record.badge}</span>} />
        <Stat label="시작 → 최종 명중" value={`${startHits} → ${record.finalHits}`} sub={`초기 줄 기준 ${initialHits}명중`} />
        <Stat label={hasHistory && record.steps.length === 0 ? '변경 수' : '단계 수'} value={changeCount} sub={hasHistory && record.steps.length === 0 ? '계산기 이력' : '해금/롤'} />
        <Stat label="시드" value={<span className="tiny">{record.seed || '—'}</span>} sub={record.seed ? '동일 시드 재현 가능' : '수동 저장'} />
        <Stat label="모델" value={<span className="tiny">{record.modelVersion}</span>} sub="당시 기준" />
        <Stat label="프로필" value={<span className="tiny">{record.profileName}</span>} />
      </div>

      <Card title="실제 결과 · 추천 비교" subtitle="유지/폐기를 기록하면 통계의 추천 정확도와 강력 추천 성공률에 반영됩니다.">
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <span className="field-label">실제 결과</span>
          <Chip active={record.actualOutcome === 'keep'} onClick={() => setRecordOutcome(record.id, 'keep')}>
            유지
          </Chip>
          <Chip active={record.actualOutcome === 'discard'} onClick={() => setRecordOutcome(record.id, 'discard')}>
            폐기
          </Chip>
          <Chip active={!record.actualOutcome} onClick={() => setRecordOutcome(record.id, undefined)}>
            미기록
          </Chip>
        </div>
        <div className="kv" style={{ marginTop: 8 }}>
          <span>추천 판정</span>
          <span>{BADGE_LABEL[record.badge] ?? record.badge}</span>
        </div>
        <div className="kv">
          <span>실제 결과</span>
          <span>{outcomeLabel(record.actualOutcome)}</span>
        </div>
        <div className="kv">
          <span>비교</span>
          <span>
            {!record.actualOutcome
              ? '미기록 — 정확도 집계 제외'
              : recommendationCorrect(record) == null
                ? '보류 판정 — 정확도 제외'
                : recommendationCorrect(record)
                  ? '추천 적중'
                  : '추천 불일치'}
          </span>
        </div>
        <p className="field-hint">
          성공은 ‘실제 유지’로 정의합니다. 방향성 판정(달성·강력 추천·비추천·폐기)만 정확도에 포함하고, ‘가능’ 보류 판정과 미기록은 제외합니다.
        </p>
      </Card>

      <div className="grid grid-2">
        <Card title="부옵션 상태" subtitle="저장 시점의 초기/최종 부옵션과 배정 롤입니다.">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>옵션</th>
                  <th className="num">초기 롤</th>
                  <th className="num">최종 롤</th>
                  <th>유효</th>
                </tr>
              </thead>
              <tbody>
                {record.finalSubstats.map((s) => {
                  const init = record.initialSubstats.find((x) => x.id === s.id);
                  return (
                    <tr key={s.id}>
                      <td>{substatLabel(s.id)}</td>
                      <td className="num">{init ? init.rolls : '신규'}</td>
                      <td className="num">{s.rolls}</td>
                      <td>{(record.valid ?? []).includes(s.id) ? <span className="chip chip-ok">유효</span> : <span className="chip">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="kv" style={{ marginTop: 8 }}>
            <span>세트</span>
            <span>{record.setName ?? '미지정'}</span>
          </div>
          <div className="kv">
            <span>최초 부옵션 줄 수</span>
            <span>{record.initialLines}줄</span>
          </div>
        </Card>

        <Card title="점수 구성 (저장 시점)" subtitle="가중치·평가 프로필은 저장 당시 스냅샷입니다.">
          <div className="stack">
            {record.scoreDetail.map((c) => (
              <div key={c.key}>
                <div className="bar-row">
                  <span className="bar-label">{c.label}</span>
                  <span className="bar-value">{fmt(c.value, 1)}</span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${Math.min(100, c.value)}%` }} />
                </div>
              </div>
            ))}
            {record.scoreDetail.length === 0 && <p className="field-hint">점수 상세가 저장되지 않았습니다.</p>}
            {record.notes && <div className="hint-box">{record.notes}</div>}
            {record.tags.length > 0 && (
              <div className="chip-row">
                {record.tags.map((t) => (
                  <span className="chip" key={t}>
                    {t}
                  </span>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      <Card title="현재 기준 재평가" subtitle="저장 시점과 현재 프리셋·프로필 기준을 비교합니다. 과거 기록 자체는 변경되지 않습니다.">
        {comparison && comparison.available ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>항목</th>
                  <th>저장 시점</th>
                  <th>현재 기준</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>프리셋 / 프로필</td>
                  <td>
                    {record.presetName} / {record.profileName}
                  </td>
                  <td>
                    {comparison.presetName} / {comparison.profileName}
                  </td>
                </tr>
                <tr>
                  <td>유효 명중 / 목표</td>
                  <td>
                    {record.finalHits} / {record.target}
                  </td>
                  <td>
                    {comparison.analysis.hits} / {comparison.analysis.target}
                  </td>
                </tr>
                <tr>
                  <td>복합 점수 / 등급</td>
                  <td>
                    {fmt(record.finalScore, 1)} / {record.grade}
                  </td>
                  <td>
                    {fmt(comparison.score.total, 1)} / {comparison.score.grade}
                  </td>
                </tr>
                <tr>
                  <td>판정</td>
                  <td>{BADGE_LABEL[record.badge] ?? record.badge}</td>
                  <td>{comparison.badge.verdictText}</td>
                </tr>
                <tr>
                  <td>달성 확률(추정)</td>
                  <td>{storedProb == null ? '기록 당시 값 미저장' : `${pct(storedProb)} (이력 마지막)`}</td>
                  <td>{pct(comparison.analysis.successProb)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <p className="field-hint">{comparison?.reason ?? '재평가할 수 없습니다.'}</p>
        )}
      </Card>

      <Card
        title="강화 과정"
        subtitle={
          record.steps.length > 0
            ? `${record.steps.length}개 단계 · 시드 ${record.seed || '—'} · 모델 ${record.modelVersion}`
            : hasHistory
              ? `계산기 변경 ${Math.max(0, (record.history?.length ?? 0) - 1)}회 · 저장 시점 스냅샷 · 모델 ${record.modelVersion}`
              : `단계 정보 없음 · 모델 ${record.modelVersion}`
        }
        right={
          <Button
            size="sm"
            onClick={async () => {
              const text = [
                record.name,
                `${record.presetName} · ${record.slot}번 · ${record.finalHits}/${record.target}명중 · ${record.finalScore}점(${record.grade})`,
                ...(record.steps.length > 0
                  ? record.steps.map(
                      (s, i) =>
                        `${i + 1}. +${s.level} ${s.action === 'unlock' ? '해금' : s.action === 'roll' ? '롤' : '중단'} ${s.substatId ? substatLabel(s.substatId) : ''} · 명중 ${s.hitsBefore}→${s.hitsAfter} · 점수 ${fmt(s.scoreBefore, 1)}→${fmt(s.scoreAfter, 1)}`,
                    )
                  : (record.history ?? []).map(
                      (h, i) =>
                        `${i}. ${i === 0 ? '초기 상태' : h.label} · +${h.level} · 명중 ${h.hits}/${h.target} · 점수 ${fmt(h.score)} · 확률 ${pct(h.successProb)}`,
                    )),
                `시드 ${record.seed} / ${record.modelVersion}`,
              ].join('\n');
              const ok = await copyText(text);
              flash(ok ? '기록 요약을 복사했습니다.' : '복사 실패');
            }}
          >
            요약 복사
          </Button>
        }
      >
        {record.steps.length === 0 ? (
          hasHistory ? (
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
                  {(record.history ?? []).map((h, i) => (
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
          ) : (
            <p className="field-hint">수동 저장 기록이라 단계 정보가 없습니다. 초기/최종 상태만 저장되었습니다.</p>
          )
        ) : (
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
                  <th>스탑</th>
                </tr>
              </thead>
              <tbody>
                {record.steps.map((s, i) => (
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
                    <td className="tiny muted">{s.stopRule ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={confirmDelete}
        title="기록 삭제"
        onClose={() => setConfirmDelete(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              취소
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                deleteRecord(record.id);
                setConfirmDelete(false);
                navigate('records');
                flash('기록을 삭제했습니다.');
              }}
            >
              삭제
            </Button>
          </>
        }
      >
        <p>이 기록을 삭제할까요? 복구할 수 없습니다.</p>
      </Modal>
    </div>
  );
}
