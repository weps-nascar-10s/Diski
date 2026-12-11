import React, { useMemo, useRef, useState } from 'react';
import { Button, Card, Chip, Field, Modal, Segment, Stat, Toggle } from '../components/ui';
import { createAccount, normalizeAccount, type Account } from '../lib/account';
import { SCHEMA_VERSION } from '../lib/defs';
import { MENU_POSITION_OPTIONS, type MenuPosition } from '../lib/uiPrefs';
import { getCloudOcrKey, isCloudOcrEnabled, setCloudOcrEnabled, setCloudOcrKey } from '../lib/cloudOcr';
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
  onNavigate,
  autoSave,
  onAutoSaveChange,
  menuPosition,
  onMenuPositionChange,
}: {
  account: Account;
  onChange: (patch: Partial<Account>) => void;
  onReplace: (next: Account) => void;
  onReload: () => void;
  onNavigate: (tab: 'enhance') => void;
  autoSave: boolean;
  onAutoSaveChange: (value: boolean) => void;
  menuPosition: MenuPosition;
  onMenuPositionChange: (value: MenuPosition) => void;
}) {
  const [restorePreview, setRestorePreview] = useState<{ data: Account; fileName: string } | null>(null);
  const [cloudOcr, setCloudOcr] = useState<boolean>(() => isCloudOcrEnabled());
  const [cloudOcrKey, setCloudOcrKeyState] = useState<string>(() => getCloudOcrKey());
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
        setNotice('Diski 백업 파일이 아닙니다(app 필드 확인).');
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
          <p>모든 설정과 데이터는 이 기기의 브라우저 저장소에만 보관됩니다.</p>
        </div>
        <Chip tone="unconfirmed">저장은 이 기기에</Chip>
      </div>

      {notice ? <div className="banner ok">{notice}</div> : null}

      <Card title="사용 편의" subtitle="처음 쓰는 사람은 간단 모드를 켜 두세요. 자주 쓰는 메뉴만 보입니다.">
        <div className="stack">
          <Toggle
            label="간단 모드 (초보자 추천)"
            hint="홈 · 프리셋 · 목표 명중 설정 · 강화도우미 · 설정만 보입니다. 마이 디스크와 디스크 비교는 숨깁니다."
            checked={settings.simpleMode}
            onChange={(value) => patchSettings({ simpleMode: value })}
          />
          <Toggle
            label="자동 저장"
            hint="끄면 프리셋·마이 디스크 변경이 이 기기에 바로 저장되지 않습니다. 설정 변경은 항상 저장됩니다."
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

      <Card title="메뉴 위치" subtitle="메뉴 버튼을 놓을 곳을 고릅니다. 기본값은 왼쪽 위입니다.">
        <Field label="메뉴 버튼 위치" hint="오른쪽 위는 오른쪽에서, 아래 중앙은 아래에서 탭 목록이 열립니다.">
          <Segment
            value={menuPosition}
            options={MENU_POSITION_OPTIONS}
            onChange={onMenuPositionChange}
            ariaLabel="메뉴 버튼 위치"
          />
        </Field>
      </Card>

      <Card title="OCR 설정" subtitle="카메라·화면 공유 설정은 디스크를 읽는 화면에서 바로 바꿀 수 있습니다.">
        <div className="row-between">
          <span className="small muted">인식 언어 · 자동 인식 간격 · 흑백 전처리 · 확인 결과 자동 적용</span>
          <Button size="sm" onClick={() => onNavigate('enhance')}>
            강화도우미에서 읽기
          </Button>
        </div>
      </Card>

      <Card title="OCR 엔진" subtitle="로컬 엔진은 PaddleOCR(한국어 모델)을 우선 사용하고, 실패 시 Tesseract로 폴백합니다. 클라우드 OCR을 켜면 OCR.space Engine 3로 먼저 읽어 정확도가 크게 높아집니다(인터넷 필요, 이미지가 전송됨).">
        <div className="stack">
          <Toggle
            label="클라우드 OCR 사용"
            hint="켜면 OCR.space(Engine 3)로 먼저 읽고, 실패 시 PaddleOCR → Tesseract 순으로 넘어갑니다. 끄면 PaddleOCR → Tesseract만 씁니다."
            checked={cloudOcr}
            onChange={(value) => {
              setCloudOcr(value);
              setCloudOcrEnabled(value);
            }}
          />
          <Field label="OCR.space API 키" hint="무료 키는 ocr.space에서 발급받을 수 있습니다. 비워 두면 데모 키를 씁니다.">
            <input
              className="input"
              type="text"
              value={cloudOcrKey}
              onChange={(e) => setCloudOcrKeyState(e.target.value)}
              onBlur={() => setCloudOcrKey(cloudOcrKey)}
              placeholder="helloworld"
            />
          </Field>
          <p className="field-hint" style={{ margin: 0 }}>
            클라우드 OCR을 쓰면 디스크 화면 이미지가 OCR.space 서버로 전송됩니다.
          </p>
        </div>
      </Card>

      <Card title="저장소" subtitle="브라우저 localStorage 사용량입니다.">
        <div className="stat-grid">
          <Stat label="프리셋" value={account.presets.length} />
          <Stat label="마이 디스크" value={account.myDisks.length} />
          <Stat label="유효 옵션 묶음" value={account.validBundles.length} />
          <Stat label="데이터 크기" value={bytes(storageBytes)} sub="JSON 기준" />
          <Stat label="스키마 버전" value={SCHEMA_VERSION} />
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
              {lastBackupAt ? fmtDateTime(lastBackupAt) : '없음'}. 전체 백업 JSON을 내보내세요.
            </div>
          ) : null;
        })()}
      </Card>

      <Card title="내보내기 · 가져오기" subtitle="프리셋·마이 디스크·설정을 한 파일로 백업하거나 복원합니다.">
        <div className="stack">
          <div className="btn-row">
            <Button variant="primary" onClick={exportBackup}>
              전체 백업 JSON
            </Button>
            <Button variant="ghost" onClick={() => importRef.current?.click()}>
              전체 백업 복원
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
            <div className="kv">
              <span>스키마</span>
              <span>{SCHEMA_VERSION}</span>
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
            되돌리기 스냅샷이 1회 저장됩니다. 새로고침 후에도 되돌릴 수 있지만, 이후 다른 초기화를 실행하면 스냅샷이 덮어써집니다.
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
    </div>
  );
}
