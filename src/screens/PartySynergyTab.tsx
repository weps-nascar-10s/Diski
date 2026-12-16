import React, { useMemo, useState } from 'react';
import { Button, Card, Chip, EmptyState, Field } from '../components/ui';
import { characterById, type Account, type AccountPreset } from '../lib/account';
import { computeSynergy, MINDSCAPE_BUFF_CAP, type SynergyResult } from '../lib/partySynergy';
import { POTENTIAL_BUFF_CAP } from '../lib/data/potential';
import { PARTY_BUFFS } from '../lib/data/partyBuffs';

const NUM = (v: number) => Math.round(v).toLocaleString('ko-KR');

export default function PartySynergyTab({ account }: { account: Account }) {
  const [partyId, setPartyId] = useState<string>(account.parties[0]?.id ?? '');
  const [manual, setManual] = useState<(string | null)[]>([null, null, null]);
  const [useManual, setUseManual] = useState(account.parties.length === 0);

  const selectedParty = account.parties.find((p) => p.id === partyId) ?? null;

  const presets: (AccountPreset | null)[] = useMemo(() => {
    if (useManual || !selectedParty) {
      return manual.map((id) => (id ? account.presets.find((p) => p.id === id) ?? null : null));
    }
    return selectedParty.presetIds.map((id) => (id ? account.presets.find((p) => p.id === id) ?? null : null));
  }, [useManual, selectedParty, manual, account.presets]);

  const result: SynergyResult = useMemo(() => computeSynergy(account, presets), [account, presets]);

  // 저장된 파티 비교는 파티 선택을 바꿀 때마다 다시 계산하지 않는다.
  const partyResults = useMemo(
    () =>
      account.parties
        .map((party) => {
          const partyPresets = party.presetIds.map((id) =>
            id ? account.presets.find((x) => x.id === id) ?? null : null,
          );
          return { party, result: computeSynergy(account, partyPresets) };
        })
        .sort((a, b) => b.result.score - a.result.score),
    [account],
  );

  return (
    <div className="stack">
      <Card title="파티 선택" subtitle="저장된 파티 또는 직접 3명을 고릅니다.">
        <div className="stack">
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <Button
              size="sm"
              variant={useManual ? 'ghost' : 'primary'}
              onClick={() => setUseManual(false)}
              disabled={account.parties.length === 0}
            >
              저장된 파티
            </Button>
            <Button
              size="sm"
              variant={useManual ? 'primary' : 'ghost'}
              onClick={() => setUseManual(true)}
            >
              직접 선택
            </Button>
          </div>

          {!useManual ? (
            <Field label="파티">
              <select
                className="select"
                value={partyId}
                onChange={(e) => setPartyId(e.target.value)}
              >
                {account.parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            [0, 1, 2].map((i) => (
              <Field key={i} label={`${i + 1}번 자리`}>
                <select
                  className="select"
                  value={manual[i] ?? ''}
                  onChange={(e) => {
                    const next = [...manual];
                    next[i] = e.target.value || null;
                    setManual(next);
                  }}
                >
                  <option value="">비어 있음</option>
                  {account.presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {characterById(p.characterId)?.name ?? '캐릭터'} · {p.name}
                    </option>
                  ))}
                </select>
              </Field>
            ))
          )}
          {account.presets.length === 0 ? (
            <p className="field-hint" style={{ margin: 0 }}>프리셋이 없습니다. 먼저 프리셋을 만드세요.</p>
          ) : null}
        </div>
      </Card>

      <Card title="시너지 점수" subtitle="0~100점. 높을수록 파티가 잘 맞습니다.">
        {presets.every((p) => !p) ? (
          <EmptyState title="파티가 비어 있습니다." text="파티를 선택하거나 3명을 고르세요. 빈 슬롯은 점수에서 제외됩니다." />
        ) : (
          <div className="stack">
            <div className="row-between">
              <h2 style={{ margin: 0, fontSize: 32 }}>{result.score}점</h2>
              <div className="chip-row">
                <Chip tone="ok" title="추가 능력 발동 수">추가 능력 {result.activeCount}/3</Chip>
                <Chip title="받을 수 있는 팀 버프">버프 {result.buffScore}</Chip>
                <Chip title="돌파로 얻는 파티 버프">돌파 버프 {result.mindscapeBuffScore}/{MINDSCAPE_BUFF_CAP}</Chip>
                <Chip title="잠재력 영상으로 얻는 파티 버프">잠재력 {result.potentialBuffScore}/{POTENTIAL_BUFF_CAP}</Chip>
                <Chip title="속성/진영 겹침">겹침 {result.overlapScore}/15</Chip>
                <Chip title="역할 구성">역할 {result.roleScore}/15</Chip>
                <Chip title="피해 지수">피해 {result.damageScore}/{result.damageScoreCap}</Chip>
              </div>
            </div>

            {result.teamBaseDamageRaw > 0 ? (
              <div className="team-damage-grid">
                <div className="hint-box">
                  <span className="small muted">팀 버프 전 피해 지수 합</span>
                  <br />
                  <b>{NUM(result.teamBaseDamageRaw)}</b>
                </div>
                <div className="hint-box">
                  <span className="small muted">팀 버프 후 피해 지수 합</span>
                  <br />
                  <b>{NUM(result.teamDamageRaw)}</b>{' '}
                  <Chip tone={result.teamGainPct > 0 ? 'ok' : undefined}>
                    {result.teamGainPct > 0 ? '+' : ''}
                    {result.teamGainPct.toFixed(2)}%
                  </Chip>
                </div>
              </div>
            ) : null}

            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>자리</th>
                    <th>캐릭터</th>
                    <th>역할</th>
                    <th>추가 능력</th>
                    <th className="num">기본 피해</th>
                    <th className="num">팀 버프 후</th>
                    <th className="num">증가율</th>
                  </tr>
                </thead>
                <tbody>
                  {result.members.map((m, i) => (
                    <tr key={i}>
                      <td>{i + 1}번</td>
                      <td>
                        {m.characterName}
                        {m.teamBuffNames.length > 0 ? (
                          <div className="field-hint" style={{ margin: 0 }}>
                            받은 버프: {m.teamBuffNames.join(', ')}
                          </div>
                        ) : null}
                      </td>
                      <td>{m.role || '-'}</td>
                      <td>{m.preset ? (m.active ? '발동' : '미발동') : '-'}</td>
                      <td className="num">{m.damageRaw > 0 ? NUM(m.damageRaw) : '-'}</td>
                      <td className="num">{m.teamDamageRaw > 0 ? NUM(m.teamDamageRaw) : '-'}</td>
                      <td className="num">
                        {m.damageRaw > 0
                          ? `${m.teamGainPct > 0 ? '+' : ''}${m.teamGainPct.toFixed(2)}%`
                          : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="field-hint" style={{ margin: 0 }}>
              팀 버프 후 피해 지수는 파티원 모두의 기본 키트·돌파·잠재력 버프 중 단일 확정 수치 효과가 등록된 것을
              합산해 다시 계산한 값입니다. 범위·상한·조건부 최댓값 근사가 필요한 효과는 수치 계산에서 빼고, 받은 버프
              목록과 시너지 점수에만 반영합니다. 추가 공격처럼 수치화되지 않은 버프도 목록과 점수에만 반영됩니다.
            </p>

            <p className="field-hint" style={{ margin: 0 }}>
              추가 능력 발동은 진영/속성 일치 또는 예외 규칙을 따릅니다.
            </p>
            <p className="field-hint" style={{ margin: 0 }}>
              버프 제공자 {presets.filter((p) => !!p && (PARTY_BUFFS[p.characterId] ?? []).length > 0).length}명 기준으로 점수가 조정됩니다.
            </p>
            <div className="stack" style={{ gap: 4 }}>
              {result.notes.map((n, i) => (
                <p key={i} className="field-hint" style={{ margin: 0 }}>
                  {n}
                </p>
              ))}
              {result.mindscapeNotes.map((n, i) => (
                <p key={`ms-${i}`} className="field-hint" style={{ margin: 0 }}>
                  돌파 버프 반영: {n}
                </p>
              ))}
              {result.potentialNotes.map((n, i) => (
                <p key={`pt-${i}`} className="field-hint" style={{ margin: 0 }}>
                  잠재력 버프 반영: {n}
                </p>
              ))}
            </div>

            <div className="stack" style={{ gap: 4 }}>
              <p className="field-hint" style={{ margin: 0 }}>
                점수는 추가 능력(20점), 받을 수 있는 팀 버프(최대 32점), 돌파 파티 버프(최대 {MINDSCAPE_BUFF_CAP}점), 잠재력 파티 버프(최대 {POTENTIAL_BUFF_CAP}점), 속성/진영 겹침(15점), 역할 구성(15점), 피해 지수(이 파티 최대 {result.damageScoreCap}점)를 합산한 뒤 100점으로 제한한 값입니다.
              </p>
              <p className="field-hint" style={{ margin: 0 }}>
                돌파 버프는 프리셋에 저장된 캐릭터 돌파 단계와 진영·속성·역할 조건을 확인해 반영합니다. 2돌이면 1돌 효과도 함께 적용합니다.
              </p>
              <p className="field-hint" style={{ margin: 0 }}>
                잠재력 영상은 프리셋에 저장된 잠재력 단계 중 가장 높은 단계의 효과 하나만 적용합니다.
              </p>
              <p className="field-hint" style={{ margin: 0 }}>
                버프 점수는 버프가 존재하는지보다 다른 파티원이 그 버프를 받을 수 있는지에 더 큰 가중치를 둡니다.
              </p>
              <p className="field-hint" style={{ margin: 0 }}>
                역할 점수는 딜러 1명, 격파 1명, 지원 1명일 때 최고점입니다. 딜러가 3명이면 감점됩니다.
              </p>
            </div>
          </div>
        )}
      </Card>

      {account.parties.length > 1 ? (
        <Card title="파티 비교" subtitle="저장된 파티들의 점수입니다.">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>파티</th>
                  <th className="num">점수</th>
                  <th className="num">추가 능력</th>
                  <th className="num">팀 피해 지수</th>
                  <th className="num">버프 증가</th>
                </tr>
              </thead>
              <tbody>
                {partyResults.map(({ party, result }) => (
                  <tr key={party.id}>
                    <td>{party.name}</td>
                    <td className="num">{result.score}</td>
                    <td className="num">{result.activeCount}/3</td>
                    <td className="num">
                      {result.teamBaseDamageRaw > 0 ? NUM(result.teamDamageRaw) : '-'}
                    </td>
                    <td className="num">
                      {result.teamBaseDamageRaw > 0
                        ? `${result.teamGainPct > 0 ? '+' : ''}${result.teamGainPct.toFixed(2)}%`
                        : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
