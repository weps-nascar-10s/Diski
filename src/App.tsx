import React, { useEffect, useState } from 'react';
import PresetTab from './screens/PresetTab';
import CalculatorTab from './screens/CalculatorTab';
import MyDisksTab from './screens/MyDisksTab';
import { loadAccount, saveAccount, type Account } from './lib/account';

type TabId = 'preset' | 'calc' | 'disks';

const TABS: { id: TabId; label: string }[] = [
  { id: 'preset', label: '프리셋' },
  { id: 'calc', label: '계산기' },
  { id: 'disks', label: '마이 디스크' },
];

export default function App() {
  const [account, setAccount] = useState<Account>(loadAccount);
  const [tab, setTab] = useState<TabId>('preset');
  const [savedAt, setSavedAt] = useState<number | null>(null);

  useEffect(() => {
    saveAccount(account);
    setSavedAt(Date.now());
  }, [account]);

  const patch = (next: Partial<Account>) => setAccount((cur) => ({ ...cur, ...next }));

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/" aria-label="Diski">
          <span className="brand-mark" aria-hidden="true">
            <img src="./icon-64.png" alt="" width={28} height={28} style={{ borderRadius: 6, display: 'block' }} />
          </span>
          <span className="brand-text">
            <b>
              Diski <span>총스탯</span>
            </b>
          </span>
        </a>
        <div className="topbar-right">
          <span className="chip chip-ok">
            이 기기에 자동 저장
            {savedAt ? ` · ${new Date(savedAt).toLocaleTimeString('ko-KR')}` : ''}
          </span>
        </div>
      </header>

      <div className="tabbar" role="tablist" aria-label="화면 선택">
        {TABS.map((item) => (
          <button
            key={item.id}
            role="tab"
            aria-selected={tab === item.id}
            className={`tab ${tab === item.id ? 'active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <main className="main solo-main">
        {tab === 'preset' ? <PresetTab account={account} onChange={patch} /> : null}
        {tab === 'calc' ? <CalculatorTab account={account} onChange={patch} /> : null}
        {tab === 'disks' ? <MyDisksTab account={account} onChange={patch} /> : null}
        <p className="footer-note">
          나노카 공개 수치를 기준으로 계산하는 팬메이드 도구입니다. 실제 게임 표시와 다르면 입력값을 확인하세요.
        </p>
      </main>
    </div>
  );
}
