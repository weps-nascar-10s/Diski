import React, { useMemo, useRef, useState } from 'react';
import { Button, Card, Chip, Field, Modal, Segment, Stat, Toggle } from '../components/ui';
import { TutorialButton, TutorialModal } from '../components/TutorialModal';
import { createAccount, normalizeAccount, type Account } from '../lib/account';
import {
  BASE_OCR_WIDTH,
  BASE_OCR_HEIGHT,
  cropToPx,
  formatCropPx,
  getOcrBaseResolution,
  getOcrResolutionOptions,
  getOcrSplit,
  getScreenOcrCrops,
  hasOcrProfile,
  parseCropPx,
  resetOcrBaseResolution,
  resetOcrSplit,
  resetScreenOcrCrops,
  setOcrBaseResolution,
  setOcrSplit,
  setScreenOcrCrops,
  type OcrCrop,
} from '../lib/ocrLayout';
import { MENU_POSITION_OPTIONS, type MenuPosition } from '../lib/uiPrefs';
import { APP_VERSION } from '../lib/version';
import type { Settings } from '../lib/types';

const LAST_BACKUP_KEY = 'diski.lastBackupAt';
const RESET_SNAPSHOT_KEY = 'diski.resetSnapshot.v1';

type ResetScope = 'presets' | 'myDisks' | 'all';

function bytes(value: number): string {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

function fmtDateTime(value: number): string {
  return new Date(value).toLocaleString('ko-KR');
}

function downloadText(name: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function readLastBackup(): number | null {
  try {
    const raw = localStorage.getItem(LAST_BACKUP_KEY);
    const value = raw ? Number(raw) : NaN;
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function readResetSnapshot(): Account | null {
  try {
    const raw = localStorage.getItem(RESET_SNAPSHOT_KEY);
    if (!raw) return null;
    return normalizeAccount(JSON.parse(raw));
  } catch {
    return null;
  }
}

export default function SettingsTab({
  account,
  onChange,
  onReplace,
  onReload,
  autoSave,
  onAutoSaveChange,
  menuPosition,
  onMenuPositionChange,
}: {
  account: Account;
  onChange: (patch: Partial<Account>) => void;
  onReplace: (next: Account) => void;
  onReload: () => void;
  autoSave: boolean;
  onAutoSaveChange: (value: boolean) => void;
  menuPosition: MenuPosition;
  onMenuPositionChange: (value: MenuPosition) => void;
}) {
  const [restorePreview, setRestorePreview] = useState<{ data: Account; fileName: string } | null>(null);
  const [ocrCoordsOpen, setOcrCoordsOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [ocrBase, setOcrBase] = useState(() => getOcrBaseResolution());
  const [customBase, setCustomBase] = useState(false);
  const [customSize, setCustomSize] = useState(() => getOcrBaseResolution());
  const [ocrSplitInput, setOcrSplitInput] = useState(() => {
    const split = getOcrSplit();
    return { main: Math.round(split.mainShare * 100), sub: Math.round(split.subShare * 100) };
  });
  const [ocrCropLines, setOcrCropLines] = useState(() => {
    const base = getOcrBaseResolution();
    return getScreenOcrCrops().map((c) => ({ id: c.id, label: c.label, text: formatCropPx(cropToPx(c, base)) }));
  });

  /** 저장된 좌표를 새 기준 해상도의 px로 다시 보여 준다. */
  const refreshOcrLines = (base: { width: number; height: number }) => {
    setOcrCropLines(getScreenOcrCrops().map((c) => ({ id: c.id, label: c.label, text: formatCropPx(cropToPx(c, base)) })));
  };

  const changeOcrBase = (width: number, height: number) => {
    if (!Number.isFinite(width) || !Number.isFinite(height)) return;
    if (width < 320 || height < 200) return;
    const next = { width: Math.round(width), height: Math.round(height) };
    setOcrBase(next);
    setOcrBaseResolution(next.width, next.height);
    refreshOcrLines(next);
  };
  const [resetOpen, setResetOpen] = useState(false);
  const [resetScope, setResetScope] = useState<ResetScope>('presets');
  const [confirmText, setConfirmText] = useState('');
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(readLastBackup);
  const [canUndo, setCanUndo] = useState<boolean>(() => !!readResetSnapshot());
  const [notice, setNotice] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const storageBytes = useMemo(() => new Blob([JSON.stringify(account)]).size, [account]);
  const backupName = `diski-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const settings = account.settings;

  const patchSettings = (patch: Partial<Settings>) => {
    onChange({ settings: { ...settings, ...patch } });
  };

  const exportBackup = () => {
    downloadText(
      backupName,
      JSON.stringify(
        {
          app: 'diski',
          exportedAt: new Date().toISOString(),
          ...account,
        },
        null,
        2,
      ),
    );
    const now = Date.now();
    try {
      localStorage.setItem(LAST_BACKUP_KEY, String(now));
    } catch {
      // 저장이 막힌 브라우저에서는 표시만 한다.
    }
    setLastBackupAt(now);
    setNotice('전체 백업을 내보냈습니다. 이 파일이 유일한 복구 수단입니다.');
  };

  const importBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { app?: unknown; version?: unknown };
      if (parsed?.app !== 'diski') {
        setNotice('Diski 백업 파일이 아닙니다.');
        return;
      }
      if (typeof parsed.version !== 'number') {
        setNotice('백업 버전 정보가 없습니다. 가져올 수 없습니다.');
        return;
      }
      const next = normalizeAccount(parsed);
      setRestorePreview({ data: next, fileName: file.name });
    } catch (error) {
      setNotice(`파일을 읽지 못했습니다: ${(error as Error).message}`);
    }
  };

  const applyRestore = () => {
    if (!restorePreview) return;
    try {
      localStorage.setItem(RESET_SNAPSHOT_KEY, JSON.stringify(account));
      setCanUndo(true);
    } catch {
      // 스냅샷 저장 실패 시 되돌리기 불가.
    }
    onReplace(restorePreview.data);
    setRestorePreview(null);
    setNotice('백업으로 전체 데이터를 교체했습니다.');
  };

  const runReset = () => {
    let saved = false;
    try {
      localStorage.setItem(RESET_SNAPSHOT_KEY, JSON.stringify(account));
      saved = true;
    } catch {
      // 스냅샷을 저장하지 못해도 초기화는 진행한다.
    }
    const next =
      resetScope === 'all'
        ? { ...createAccount(), settings: account.settings }
        : resetScope === 'presets'
          ? { ...account, presets: [], activePresetId: null }
          : { ...account, myDisks: [] };
    onReplace(next);
    if (saved) setCanUndo(true);
    setResetOpen(false);
    setConfirmText('');
    setNotice(
      resetScope === 'all'
        ? '전체 데이터를 초기화했습니다. 설정은 유지했습니다.'
        : resetScope === 'presets'
          ? '프리셋을 모두 삭제했습니다.'
          : '마이 디스크를 모두 삭제했습니다.',
    );
  };

  const undoReset = () => {
    const snapshot = readResetSnapshot();
    if (!snapshot) {
      setCanUndo(false);
      setNotice('되돌릴 스냅샷이 없습니다.');
      return;
    }
    onReplace(snapshot);
    try {
      localStorage.removeItem(RESET_SNAPSHOT_KEY);
    } catch {
      // 무시한다.
    }
    setCanUndo(false);
    setNotice('초기화 직전 상태로 되돌렸습니다.');
  };

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>설정 · 데이터</h1>
          <p>설정과 데이터는 이 기기에만 저장됩니다.</p>
        </div>
        <Chip tone="unconfirmed">저장은 이 기기에</Chip>
      </div>

      {notice ? <div className="banner ok">{notice}</div> : null}

      <Card title="사용 편의" subtitle="처음이면 간단 모드를 켜 두세요.">
        <div className="stack">
          <Toggle
            label="간단 모드 (초보자 추천)"
            hint="명중 계산의 고급 설정을 숨기고, 목표는 자동으로 맞춥니다."
            checked={settings.simpleMode}
            onChange={(value) => patchSettings({ simpleMode: value })}
          />
          <Toggle
            label="자동 저장"
            hint="끄면 프리셋과 마이 디스크 변경이 바로 저장되지 않습니다."
            checked={autoSave}
            onChange={onAutoSaveChange}
          />
        </div>
      </Card>

      <Card title="화면 · 테마">
        <div className="stack">
          <Field label="테마" hint="기본 · 화이트 · 블랙 · 그린.">
            <Segment
              ariaLabel="테마"
              value={settings.theme}
              options={[
                { value: 'ropenet', label: '기본' },
                { value: 'white', label: '화이트' },
                { value: 'black', label: '블랙' },
                { value: 'green', label: '그린' },
              ]}
              onChange={(value) => patchSettings({ theme: value as Settings['theme'] })}
            />
          </Field>
          <Field label="소수점 자리" hint="주요 수치의 표시 자릿수입니다.">
            <Segment
              ariaLabel="소수점 자리"
              value={settings.decimals}
              options={[
                { value: 0, label: '0자리' },
                { value: 1, label: '1자리' },
                { value: 2, label: '2자리' },
              ]}
              onChange={(value) => patchSettings({ decimals: value as 0 | 1 | 2 })}
            />
          </Field>
          <Field label="글자 크기" hint="화면 글자 크기를 조절합니다.">
            <Segment
              value={settings.fontSize}
              options={[
                { value: 'small', label: '작게' },
                { value: 'medium', label: '보통' },
                { value: 'large', label: '크게' },
              ]}
              onChange={(value) => patchSettings({ fontSize: value as 'small' | 'medium' | 'large' })}
            />
          </Field>
          <Toggle
            label="애니메이션 줄이기"
            hint="차트·전환 애니메이션을 최소화합니다."
            checked={settings.reducedMotion}
            onChange={(value) => patchSettings({ reducedMotion: value })}
          />
          <Toggle
            label="차트 애니메이션"
            checked={settings.chartAnimate}
            onChange={(value) => patchSettings({ chartAnimate: value })}
          />
        </div>
      </Card>

      <Card title="메뉴 위치" subtitle="큰 화면(컴퓨터)에서 메뉴를 놓을 곳입니다. 휴대폰에서는 아래 탭 바를 씁니다.">
        <Field label="메뉴 버튼 위치" hint="오른쪽 위는 오른쪽에서, 아래 중앙은 아래에서 탭 목록이 열립니다.">
          <Segment
            value={menuPosition}
            options={MENU_POSITION_OPTIONS}
            onChange={onMenuPositionChange}
            ariaLabel="메뉴 버튼 위치"
          />
        </Field>
      </Card>

      <Card title="사진 읽기" subtitle="사진은 이 기기 안에서만 읽습니다.">
        <div className="hint-box" style={{ margin: 0 }}>
          <b>사진을 서버로 보내지 않습니다.</b> 인터넷이 없어도 읽습니다.
        </div>
      </Card>

      <Card title="읽기 영역 좌표" subtitle="인식 영역을 직접 지정할 수 있습니다. 필요할 때만 펼쳐 쓰세요.">
        <div className="stack">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setOcrCoordsOpen((v) => {
                const next = !v;
                if (next) {
                  const base = getOcrBaseResolution();
                  setOcrBase(base);
                  refreshOcrLines(base);
                }
                return next;
              });
            }}
          >
            {ocrCoordsOpen ? '좌표 입력 접기' : '좌표 입력 펼치기'}
          </Button>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <TutorialButton label="좌표 뽑는 법" onClick={() => setTutorialOpen(true)} />
          </div>
          {ocrCoordsOpen ? (
            <div className="stack" style={{ gap: 8 }}>
              <div className="hint-box" style={{ margin: 0 }}>
                읽기 화면의 <b>좌표 뽑기</b>로 영역을 그리면 숫자 4개가 나옵니다. 그 숫자를 영역마다 붙여넣으세요.
                순서는 <b>x, y, w, h</b>입니다. 잘 모르면 그대로 두세요. 기본값으로도 읽습니다.
              </div>
              <Field
                label="화질 (해상도)"
                hint="화질마다 좌표를 따로 저장합니다. 고르면 그 화질의 좌표를 불러옵니다."
              >
                <div className="stack" style={{ gap: 6 }}>
                  <select
                    className="input"
                    aria-label="게임 화면 화질"
                    value={`${ocrBase.width}x${ocrBase.height}`}
                    onChange={(e) => {
                      if (e.target.value === 'custom') {
                        setCustomSize(getOcrBaseResolution());
                        setCustomBase(true);
                        return;
                      }
                      const [w, h] = e.target.value.split('x').map(Number);
                      setCustomBase(false);
                      changeOcrBase(w, h);
                    }}
                    style={{ maxWidth: 240 }}
                  >
                    {getOcrResolutionOptions().map((r) => (
                      <option key={`${r.width}x${r.height}`} value={`${r.width}x${r.height}`}>
                        {r.width}×{r.height}
                        {hasOcrProfile(r.width, r.height) ? ' · 저장됨' : ''}
                      </option>
                    ))}
                    <option value="custom">직접 입력…</option>
                  </select>
                  {customBase ? (
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <input
                        className="input"
                        type="number"
                        aria-label="직접 입력 가로"
                        value={customSize.width}
                        onChange={(e) => setCustomSize({ ...customSize, width: Number(e.target.value) })}
                        style={{ width: 90 }}
                      />
                      <span className="small muted">×</span>
                      <input
                        className="input"
                        type="number"
                        aria-label="직접 입력 세로"
                        value={customSize.height}
                        onChange={(e) => setCustomSize({ ...customSize, height: Number(e.target.value) })}
                        style={{ width: 90 }}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          changeOcrBase(customSize.width, customSize.height);
                          setCustomBase(false);
                        }}
                      >
                        적용
                      </Button>
                    </div>
                  ) : null}
                </div>
              </Field>
              <Field
                label="이름 / 수치 나누는 위치"
                hint="한 줄을 왼쪽 이름과 오른쪽 수치로 나눕니다. 읽기 화면의 세로 점선이 경계입니다."
              >
                <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className="small">주옵션 이름</span>
                  <input
                    className="input"
                    type="number"
                    min={30}
                    max={85}
                    aria-label="주옵션 이름 비율"
                    value={ocrSplitInput.main}
                    onChange={(e) => setOcrSplitInput({ ...ocrSplitInput, main: Number(e.target.value) })}
                    style={{ width: 80 }}
                  />
                  <span className="small muted">%</span>
                  <span className="small">부옵션 이름</span>
                  <input
                    className="input"
                    type="number"
                    min={30}
                    max={85}
                    aria-label="부옵션 이름 비율"
                    value={ocrSplitInput.sub}
                    onChange={(e) => setOcrSplitInput({ ...ocrSplitInput, sub: Number(e.target.value) })}
                    style={{ width: 80 }}
                  />
                  <span className="small muted">%</span>
                </div>
              </Field>
              {ocrCropLines.map((line, i) => {
                const parsed = parseCropPx(line.text);
                return (
                  <div key={line.id} className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span className="small" style={{ minWidth: 96 }}>{line.label}</span>
                    <input
                      className="input"
                      aria-label={`${line.label} 좌표`}
                      value={line.text}
                      placeholder="x,y,w,h"
                      onChange={(e) => {
                        const value = e.target.value;
                        setOcrCropLines((prev) => prev.map((p, idx) => (idx === i ? { ...p, text: value } : p)));
                      }}
                      style={{ flex: 1, minWidth: 170 }}
                    />
                    <span className="small" style={{ minWidth: 132, textAlign: 'right', opacity: parsed ? 0.6 : 1 }}>
                      {parsed ? formatCropPx(parsed) : '형식을 확인하세요'}
                    </span>
                  </div>
                );
              })}
              <div className="btn-row">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    const parsed = ocrCropLines.map((line) => ({ line, px: parseCropPx(line.text) }));
                    const bad = parsed.find((p) => !p.px);
                    if (bad) {
                      setNotice(`'${bad.line.label}' 좌표를 읽지 못했습니다. x,y,w,h 순서로 4개 숫자를 넣으세요.`);
                      return;
                    }
                    const next: OcrCrop[] = parsed.map(({ line, px }) => ({
                      id: line.id as OcrCrop['id'],
                      label: line.label,
                      x: Math.max(0, Math.min(1, (px as { x: number }).x / ocrBase.width)),
                      y: Math.max(0, Math.min(1, (px as { y: number }).y / ocrBase.height)),
                      w: Math.max(0.001, Math.min(1, (px as { w: number }).w / ocrBase.width)),
                      h: Math.max(0.001, Math.min(1, (px as { h: number }).h / ocrBase.height)),
                    }));
                    setOcrBaseResolution(ocrBase.width, ocrBase.height);
                    setOcrSplit(ocrSplitInput.main / 100, ocrSplitInput.sub / 100);
                    setScreenOcrCrops(next);
                    setNotice('읽기 영역 좌표를 저장했습니다.');
                  }}
                >
                  저장
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    // 기준 화질을 먼저 1280×720으로 옮기고, 그 화질의 좌표를 기본값으로 되돌린다.
                    setOcrBaseResolution(BASE_OCR_WIDTH, BASE_OCR_HEIGHT);
                    resetScreenOcrCrops();
                    resetOcrBaseResolution();
                    resetOcrSplit();
                    setOcrSplitInput({ main: 62, sub: 55 });
                    setCustomBase(false);
                    const base = { width: BASE_OCR_WIDTH, height: BASE_OCR_HEIGHT };
                    setOcrBase(base);
                    refreshOcrLines(base);
                    setNotice('1280×720 화질의 좌표를 기본값으로 되돌렸습니다.');
                  }}
                >
                  기본값
                </Button>
              </div>
              <p className="field-hint" style={{ margin: 0 }}>
                읽기 전에 게임 화면 화질을 위 값과 같게 맞추면 가장 정확합니다. 화질마다 좌표를 따로 저장합니다.
              </p>
            </div>
          ) : null}
        </div>
      </Card>

      <Card title="저장된 데이터" subtitle="이 기기에 저장된 양입니다.">
        <div className="stat-grid">
          <Stat label="프리셋" value={account.presets.length} />
          <Stat label="마이 디스크" value={account.myDisks.length} />
          <Stat label="유효 옵션 묶음" value={account.validBundles.length} />
          <Stat label="데이터 크기" value={bytes(storageBytes)} />
          <Stat label="앱 버전" value={<span className="tiny">v{APP_VERSION}</span>} />
          <Stat
            label="마지막 백업"
            value={<span className="tiny">{lastBackupAt ? fmtDateTime(lastBackupAt) : '없음'}</span>}
          />
        </div>
        <div className="btn-row" style={{ marginTop: 10 }}>
          <Button size="sm" onClick={() => { onReload(); setNotice('저장소에서 다시 읽었습니다.'); }}>
            저장소에서 다시 읽기
          </Button>
        </div>
        {storageBytes > 4 * 1024 * 1024 ? (
          <div className="banner" style={{ marginTop: 8 }}>
            <b>저장 공간이 거의 찼습니다.</b> 백업 후 오래된 데이터를 정리하세요(약 5MB 제한).
          </div>
        ) : null}
        {(() => {
          const stale =
            lastBackupAt == null || Date.now() - lastBackupAt > 7 * 24 * 60 * 60 * 1000;
          return stale ? (
            <div className="banner" style={{ marginTop: 8 }}>
              <b>백업이 오래됐습니다.</b> 마지막 백업:{' '}
              {lastBackupAt ? fmtDateTime(lastBackupAt) : '없음'}. 백업 파일을 내보내세요.
            </div>
          ) : null;
        })()}
      </Card>

      <Card title="내보내기 · 가져오기" subtitle="프리셋·마이 디스크·설정을 한 파일로 백업하거나 복원합니다.">
        <div className="stack">
          <div className="btn-row">
            <Button variant="primary" onClick={exportBackup}>
              백업 파일로 내보내기
            </Button>
            <Button variant="ghost" onClick={() => importRef.current?.click()}>
              백업 파일에서 가져오기
            </Button>
            <input
              ref={importRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                void importBackup(file);
              }}
            />
          </div>
          <p className="field-hint" style={{ margin: 0 }}>
            백업에는 프리셋·마이 디스크·목표·유효 옵션 묶음·화면 설정이 모두 들어갑니다. 복원은 미리보기를 확인한 뒤 실행합니다.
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
                { value: 'presets', label: '프리셋만 삭제' },
                { value: 'myDisks', label: '마이 디스크만 삭제' },
                { value: 'all', label: '전체 초기화' },
              ]}
              onChange={(value) => setResetScope(value as ResetScope)}
            />
          </Field>
          <div className="banner">
            <span>⚠</span>
            <div>
              {resetScope === 'presets'
                ? '프리셋이 모두 삭제됩니다. 마이 디스크와 설정은 유지됩니다.'
                : resetScope === 'myDisks'
                  ? '마이 디스크가 모두 삭제됩니다. 프리셋과 설정은 유지됩니다.'
                  : '프리셋·마이 디스크·목표·유효 옵션 묶음이 모두 초기화됩니다. 테마 등 설정은 유지됩니다.'}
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
            <Button variant="ghost" disabled={!canUndo} onClick={undoReset}>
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
            <Button variant="primary" onClick={applyRestore}>
              전체 교체
            </Button>
          </>
        }
      >
        {restorePreview ? (
          <div className="stack">
            <div className="kv">
              <span>파일</span>
              <span>{restorePreview.fileName}</span>
            </div>
            <div className="kv">
              <span>프리셋 / 마이 디스크</span>
              <span>
                {restorePreview.data.presets.length} / {restorePreview.data.myDisks.length}
              </span>
            </div>
            <div className="kv">
              <span>유효 옵션 묶음</span>
              <span>{restorePreview.data.validBundles.length}</span>
            </div>
            <div className="banner">
              <span>⚠</span>
              <div>복원은 즉시 실행되며 현재 데이터를 덮어씁니다. 먼저 전체 백업을 내보내는 것을 권장합니다.</div>
            </div>
          </div>
        ) : null}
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
            <Button variant="danger" disabled={confirmText !== '초기화'} onClick={runReset}>
              초기화 실행
            </Button>
          </>
        }
      >
        <div className="stack">
          <p>
            범위:{' '}
            <strong>
              {resetScope === 'presets' ? '프리셋만' : resetScope === 'myDisks' ? '마이 디스크만' : '전체'}
            </strong>
          </p>
          <p className="small muted">
            방금 초기화를 한 번 되돌릴 수 있습니다. 다른 초기화를 또 실행하면 되돌릴 수 없습니다.
          </p>
          <Field label="확인을 위해 ‘초기화’를 입력하세요">
            <input
              className="input"
              value={confirmText}
              onChange={(event) => setConfirmText(event.target.value)}
              placeholder="초기화"
            />
          </Field>
        </div>
      </Modal>
      <TutorialModal
        open={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        title="좌표 뽑는 법"
        image="/tutorial/coordinate-1.jpg"
        steps={[
          '설정 → 읽기 영역 좌표 → 좌표 입력 펼치기를 누릅니다.',
          '읽기 화면의 좌표 뽑기로 영역을 그려 숫자 4개를 받습니다.',
          '그 숫자를 해당 영역에 붙여넣습니다.',
          '화질마다 좌표를 따로 저장합니다.',
        ]}
      />
    </div>
  );
}
