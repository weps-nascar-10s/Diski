import React, { useMemo, useState } from 'react';
import { Button, Card, Chip, Field, Modal, Segment, Stat, Toggle } from '../components/ui';
import { buildBackup, buildPresetPayload, parseBackup } from '../lib/share';
import { parseRecordsCsv, recordsToCsv } from '../lib/csv';
import { bytes, downloadText, fmtDateTime, readTextFile } from '../lib/format';
import { SCHEMA_VERSION } from '../lib/defs';
import type { AppData, UpgradeRecord } from '../lib/types';
import { useStore } from '../store/store';

type RestorePreview = { data: AppData; warnings: string[]; fileName: string };

export default function SettingsScreen() {
  const { data, setSettings, update, replaceData, mergeData, reset, undoReset, canUndo, reload, flash } = useStore();
  const [restorePreview, setRestorePreview] = useState<RestorePreview | null>(null);
  const [restoreMode, setRestoreMode] = useState<'replace' | 'merge'>('replace');
  const [csvPreview, setCsvPreview] = useState<{ records: UpgradeRecord[]; warnings: string[]; fileName: string; fullRestoreCount: number; summaryCount: number } | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetScope, setResetScope] = useState<'records' | 'presets' | 'all'>('records');
  const [confirmText, setConfirmText] = useState('');

  const storageBytes = useMemo(() => new Blob([JSON.stringify(data)]).size, [data]);
  const backupName = `diski-net-backup-${new Date().toISOString().slice(0, 10)}.json`;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>설정 · 데이터</h1>
          <p>모든 설정과 데이터는 이 기기의 브라우저 저장소에만 보관됩니다.</p>
        </div>
        <Chip tone="unconfirmed">서버 전송 없음</Chip>
      </div>

      <Card title="화면 · 테마">
        <div className="stack">
          <Field label="테마" hint="로프넷(기본) · 화이트 · 블랙. 상단 ◐ 버튼으로도 전환할 수 있습니다.">
            <Segment
              ariaLabel="테마"
              value={data.settings.theme}
              options={[
                { value: 'ropenet', label: '로프넷' },
                { value: 'white', label: '화이트' },
                { value: 'black', label: '블랙' },
              ]}
              onChange={(v) => setSettings({ theme: v as typeof data.settings.theme })}
            />
          </Field>
          <Field label="소수점 자리" hint="점수·기대 명중·손익분기 등 주요 수치의 표시 자릿수입니다.">
            <Segment
              ariaLabel="소수점 자리"
              value={data.settings.decimals}
              options={[
                { value: 0, label: '0자리' },
                { value: 1, label: '1자리' },
                { value: 2, label: '2자리' },
              ]}
              onChange={(v) => setSettings({ decimals: v as 0 | 1 | 2 })}
            />
          </Field>
          <Toggle
            label="애니메이션 줄이기"
            hint="차트·전환 애니메이션을 최소화합니다."
            checked={data.settings.reducedMotion}
            onChange={(v) => setSettings({ reducedMotion: v })}
          />
          <Toggle label="차트 애니메이션" checked={data.settings.chartAnimate} onChange={(v) => setSettings({ chartAnimate: v })} />
        </div>
      </Card>

      <Card title="계산 · 기록 기본값">
        <div className="stack">
          <Field label="기본 반복 횟수">
            <Segment
              ariaLabel="기본 반복 횟수"
              value={data.settings.defaultRepeat}
              options={[
                { value: 100, label: '100' },
                { value: 1000, label: '1,000' },
                { value: 10000, label: '10,000' },
              ]}
              onChange={(v) => setSettings({ defaultRepeat: v as 100 | 1000 | 10000 })}
            />
          </Field>
          <Field label="기록 저장 방식" hint="즉시 저장도 사용자가 ‘기록 저장’ 버튼을 눌러야만 실행됩니다(자동 저장 없음).">
            <Segment
              ariaLabel="기록 저장 방식"
              value={data.settings.recordSaveMode}
              options={[
                { value: 'confirm', label: '이름·메모 확인 후 저장' },
                { value: 'instant', label: '즉시 저장(기본 이름)' },
              ]}
              onChange={(v) => setSettings({ recordSaveMode: v as 'confirm' | 'instant' })}
            />
          </Field>
          <Field label="기록 기본 정렬">
            <select
              className="select"
              value={data.settings.defaultSort}
              onChange={(e) => setSettings({ defaultSort: e.target.value as typeof data.settings.defaultSort })}
            >
              <option value="recent">최신순</option>
              <option value="score">점수 높은순</option>
              <option value="hits">명중 높은순</option>
              <option value="goal">목표 달성 우선</option>
            </select>
          </Field>
        </div>
      </Card>

      <Card title="OCR 설정" subtitle="카메라/이미지 인식 기본값입니다. 텍스트 붙여넣기 분석은 설정과 무관하게 동작합니다.">
        <div className="stack">
          <div className="grid grid-2">
            <Field label="인식 언어">
              <select
                className="select"
                value={data.settings.ocrLanguage}
                onChange={(e) => setSettings({ ocrLanguage: e.target.value as 'ko' | 'en' })}
              >
                <option value="ko">한국어 + 영어 (kor+eng)</option>
                <option value="en">영어 (eng)</option>
              </select>
            </Field>
            <Field label="자동 분석 간격">
              <select
                className="select"
                value={data.settings.ocrInterval}
                onChange={(e) => setSettings({ ocrInterval: Number(e.target.value) as 0 | 500 | 1000 | 2000 })}
              >
                <option value={0}>수동만</option>
                <option value={500}>0.5초</option>
                <option value={1000}>1초</option>
                <option value={2000}>2초</option>
              </select>
            </Field>
          </div>
          <Toggle
            label="흑백 대비 전처리"
            hint="촬영 이미지를 흑백으로 변환해 인식률을 보정합니다. 원본은 저장하지 않습니다."
            checked={data.settings.ocrPreprocess}
            onChange={(v) => setSettings({ ocrPreprocess: v })}
          />
          <Toggle
            label="확인된 결과 자동 적용"
            hint="모든 행이 ‘확인됨’이고 3줄 이상일 때만 계산기 디스크를 자동 교체합니다. 불확실한 행이 있으면 적용하지 않습니다."
            checked={data.settings.ocrAutoApply}
            onChange={(v) => setSettings({ ocrAutoApply: v })}
          />
        </div>
      </Card>

      <Card title="저장소" subtitle="브라우저 localStorage 사용량입니다.">
        <div className="stat-grid">
          <Stat label="프리셋" value={data.presets.length} />
          <Stat label="세트" value={data.sets.length} />
          <Stat label="프로필" value={data.profiles.length} />
          <Stat label="기록" value={data.records.length} />
          <Stat label="데이터 크기" value={bytes(storageBytes)} sub="JSON 기준" />
          <Stat label="스키마 버전" value={SCHEMA_VERSION} />
          <Stat label="마지막 백업" value={<span className="tiny">{data.meta.lastBackupAt ? fmtDateTime(data.meta.lastBackupAt) : '없음'}</span>} />
          <Stat label="누적 시뮬" value={data.meta.totalSimRuns.toLocaleString()} />
        </div>
        <div className="btn-row" style={{ marginTop: 10 }}>
          <Button size="sm" onClick={reload}>
            저장소에서 다시 읽기
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              update((cur) => ({ ...cur, meta: { ...cur.meta, totalSimRuns: 0 } }));
              flash('누적 시뮬 실행 횟수를 0으로 재설정했습니다.');
            }}
          >
            누적 실행 횟수 초기화
          </Button>
        </div>
        {storageBytes > 4 * 1024 * 1024 && (
          <div className="banner" style={{ marginTop: 8 }}>
            <b>저장 공간이 거의 찼습니다.</b> 백업 후 오래된 기록을 정리하세요(약 5MB 제한).
          </div>
        )}
      </Card>

      <Card title="내보내기" subtitle="프리셋 공유, 기록 CSV, 전체 백업을 지원합니다.">
        <div className="btn-row">
          <Button onClick={() => downloadText('diski-net-presets.json', buildPresetPayload(data.presets, data.sets))}>
            프리셋 JSON
          </Button>
          <Button onClick={() => downloadText(`diski-net-records-${new Date().toISOString().slice(0, 10)}.csv`, recordsToCsv(data.records), 'text/csv')} disabled={data.records.length === 0}>
            기록 CSV ({data.records.length})
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              downloadText(backupName, buildBackup(data));
              update((cur) => ({ ...cur, meta: { ...cur.meta, lastBackupAt: Date.now() } }));
              flash('전체 백업을 내보냈습니다. 이 파일이 유일한 복구 수단입니다.');
            }}
          >
            전체 백업 JSON
          </Button>
        </div>
                  <p className="field-hint" style={{ marginTop: 8 }}>
            전체 백업에는 프리셋·세트·프로필·기록·설정·현재 디스크·스탑 룰이 모두 포함됩니다. 이 앱에서 내보낸 CSV는
            마지막 열에 전체 기록 JSON을 함께 담아 초기 상태·유효 옵션·단계/변경 이력까지 복원할 수 있습니다. 원본 열이 없는
            예전/외부 CSV는 요약만 복원됩니다.
          </p>
      </Card>

      <Card title="가져오기 · 복원" subtitle="백업 복원은 미리보기와 적용 방식을 확인한 뒤 실행합니다.">
        <div className="stack">
          <div className="btn-row">
            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
              전체 백업 복원 (JSON)
              <input
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    const text = await readTextFile(f);
                    const res = parseBackup(text);
                    if (!res.ok || !res.data) {
                      flash(res.error ?? '백업을 읽지 못했습니다.');
                      return;
                    }
                    setRestoreMode('replace');
                    setRestorePreview({ data: res.data, warnings: res.warnings, fileName: f.name });
                  } catch (err) {
                    flash((err as Error).message);
                  }
                }}
              />
            </label>
            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
              기록 CSV 가져오기
              <input
                type="file"
                accept=".csv,text/csv"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    const text = await readTextFile(f);
                    const res = parseRecordsCsv(text);
                    if (!res.ok) {
                      flash(res.error ?? 'CSV를 읽지 못했습니다.');
                      return;
                    }
                    setCsvPreview({
                      records: res.records,
                      warnings: res.warnings,
                      fileName: f.name,
                      fullRestoreCount: res.fullRestoreCount,
                      summaryCount: res.summaryCount,
                    });
                  } catch (err) {
                    flash((err as Error).message);
                  }
                }}
              />
            </label>
            <Button size="sm" variant="ghost" onClick={() => downloadText('diski-net-presets-template.json', buildPresetPayload(data.presets, data.sets))} disabled={data.presets.length === 0}>
              프리셋 JSON 예시 저장
            </Button>
          </div>
          <p className="field-hint">
            프리셋 JSON 가져오기(이름 충돌 처리 포함)는 ‘프리셋’ 화면의 공유/가져오기를 사용하세요. CSV는 원본데이터(JSON)
            열이 있으면 전체 복원, 없으면 요약 복원이며 가져오기 미리보기에 어느 쪽인지 표시됩니다.
          </p>
        </div>
      </Card>

      <Card title="초기화" subtitle="범위를 선택하고 확인 문구를 입력해야 실행됩니다. 실행 직후 되돌리기가 가능합니다.">
        <div className="stack">
          <Field label="초기화 범위">
            <Segment
              ariaLabel="초기화 범위"
              value={resetScope}
              options={[
                { value: 'records', label: '기록만 삭제' },
                { value: 'presets', label: '프리셋만 삭제' },
                { value: 'all', label: '전체 초기화' },
              ]}
              onChange={(v) => setResetScope(v as typeof resetScope)}
            />
          </Field>
          <div className="banner">
            <span>⚠</span>
            <div>
              {resetScope === 'records'
                ? '저장된 강화 기록과 누적 통계가 사라집니다. 프리셋·프로필·설정은 유지됩니다.'
                : resetScope === 'presets'
                  ? '프리셋이 모두 삭제됩니다. 기록은 유지되지만 프리셋 연결은 끊깁니다.'
                  : '프리셋·세트·기록·프로필·현재 디스크·스탑 룰이 모두 초기화됩니다. 테마 등 설정은 유지됩니다.'}
            </div>
          </div>
          <div className="btn-row">
            <Button
              variant="danger"
              onClick={() => {
                setConfirmText('');
                setResetOpen(true);
              }}
            >
              초기화 진행
            </Button>
            <Button
              variant="ghost"
              disabled={!canUndo}
              onClick={() => {
                const ok = undoReset();
                flash(ok ? '초기화 직전 상태로 되돌렸습니다.' : '되돌릴 스냅샷이 없습니다.');
              }}
            >
              초기화 되돌리기
            </Button>
          </div>
        </div>
      </Card>

      <Modal
        open={!!restorePreview}
        title="백업 복원 미리보기"
        onClose={() => setRestorePreview(null)}
        wide
        footer={
          <>
            <Button variant="ghost" onClick={() => setRestorePreview(null)}>
              취소
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                if (!restorePreview) return;
                if (restoreMode === 'replace') {
                  replaceData(restorePreview.data);
                  flash('백업으로 전체 데이터를 교체했습니다.');
                } else {
                  mergeData(restorePreview.data);
                  flash('백업 데이터를 기존 데이터에 병합했습니다(같은 ID는 백업 우선).');
                }
                setRestorePreview(null);
              }}
            >
              {restoreMode === 'replace' ? '전체 교체' : '병합'}
            </Button>
          </>
        }
      >
        {restorePreview && (
          <div className="stack">
            <div className="kv">
              <span>파일</span>
              <span>{restorePreview.fileName}</span>
            </div>
            <div className="kv">
              <span>프리셋 / 세트</span>
              <span>
                {restorePreview.data.presets.length} / {restorePreview.data.sets.length}
              </span>
            </div>
            <div className="kv">
              <span>프로필 / 기록</span>
              <span>
                {restorePreview.data.profiles.length} / {restorePreview.data.records.length}
              </span>
            </div>
            <div className="kv">
              <span>스키마</span>
              <span>{restorePreview.data.version}</span>
            </div>
            {restorePreview.warnings.length > 0 && (
              <ul className="small" style={{ paddingLeft: 18 }}>
                {restorePreview.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
            <Field label="적용 방식">
              <div className="stack">
                <label className="chip clickable">
                  <input type="radio" checked={restoreMode === 'replace'} onChange={() => setRestoreMode('replace')} /> 전체 교체 — 현재
                  데이터를 백업 내용으로 대체
                </label>
                <label className="chip clickable">
                  <input type="radio" checked={restoreMode === 'merge'} onChange={() => setRestoreMode('merge')} /> 병합 — 같은 ID는 백업
                  데이터 우선, 나머지 유지
                </label>
              </div>
            </Field>
            <div className="banner">
              <span>⚠</span>
              <div>복원은 즉시 실행되며 현재 데이터를 덮어쓸 수 있습니다. 먼저 전체 백업을 내보내는 것을 권장합니다.</div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!csvPreview}
        title="CSV 가져오기 미리보기"
        onClose={() => setCsvPreview(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCsvPreview(null)}>
              취소
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                if (!csvPreview) return;
                const imported = csvPreview.records;
                update((cur) => ({ ...cur, records: [...imported, ...cur.records] }));
                flash(`${imported.length}건의 요약 기록을 가져왔습니다.`);
                setCsvPreview(null);
              }}
            >
              {csvPreview ? `${csvPreview.records.length}건 가져오기` : '가져오기'}
            </Button>
          </>
        }
      >
        {csvPreview && (
          <div className="stack">
            <div className="kv">
              <span>파일</span>
              <span>{csvPreview.fileName}</span>
            </div>
            <div className="kv">
              <span>복원 기록</span>
              <span>{csvPreview.records.length}건</span>
            </div>
            <div className="kv">
              <span>완전 복원 / 요약 복원</span>
              <span>
                {csvPreview.fullRestoreCount} / {csvPreview.summaryCount}건
              </span>
            </div>
            <ul className="small" style={{ paddingLeft: 18 }}>
              {csvPreview.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>이름</th>
                    <th>슬롯</th>
                    <th className="num">명중</th>
                    <th className="num">점수</th>
                  </tr>
                </thead>
                <tbody>
                  {csvPreview.records.slice(0, 8).map((r) => (
                    <tr key={r.id}>
                      <td>{r.name}</td>
                      <td>{r.slot}번</td>
                      <td className="num">
                        {r.finalHits} / {r.target}
                      </td>
                      <td className="num">{r.finalScore}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={resetOpen}
        title="데이터 초기화 확인"
        onClose={() => setResetOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetOpen(false)}>
              취소
            </Button>
            <Button
              variant="danger"
              disabled={confirmText !== '초기화'}
              onClick={() => {
                reset(resetScope);
                setResetOpen(false);
                flash('초기화했습니다. 필요하면 ‘초기화 되돌리기’를 사용하세요.');
              }}
            >
              초기화 실행
            </Button>
          </>
        }
      >
        <div className="stack">
          <p>
            범위: <strong>{resetScope === 'records' ? '기록만' : resetScope === 'presets' ? '프리셋만' : '전체'}</strong>
          </p>
          <p className="small muted">
            되돌리기 스냅샷이 1회 저장됩니다. 새로고침 후에도 되돌릴 수 있지만, 이후 다른 초기화를 실행하면 스냅샷이
            덮어써집니다.
          </p>
          <Field label="확인을 위해 ‘초기화’를 입력하세요">
            <input className="input" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="초기화" />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
