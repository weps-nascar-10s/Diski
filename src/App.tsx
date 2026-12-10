import React, { useEffect, useState } from 'react';
import HomeTab from './screens/HomeTab';
import PresetTab from './screens/PresetTab';
import CalculatorTab from './screens/CalculatorTab';
import MyDisksTab from './screens/MyDisksTab';
import DiskEnhanceTab from './screens/DiskEnhanceTab';
import PerformanceCompareTab from './screens/PerformanceCompareTab';
import { loadAccount, saveAccount, type Account } from './lib/account';

type TabId = 'home' | 'preset' | 'calc' | 'disks' | 'enhance' | 'compare';

const TABS: { id: TabId; label: string; ico: string }[] = [
  { id: 'home', label: '홈', ico: '⌂' },
  { id: 'preset', label: '프리셋', ico: '◈' },
  { id: 'calc', label: '계산기', ico: '▤' },
  { id: 'disks', label: '마이 디스크', ico: '▦' },
  { id: 'enhance', label: '강화도우미', ico: '◎' },
  { id: 'compare', label: '성능 비교', ico: '⇄' },
];

export default function App() {
  const [account, setAccount] = useState<Account>(loadAccount);
  const [tab, setTab] = useState<TabId>('home');
  const [navOpen, setNavOpen] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  useEffect(() => {
    saveAccount(account);
    setSavedAt(Date.now());
  }, [account]);

  const patch = (next: Partial<Account>) => setAccount((cur) => ({ ...cur, ...next }));

  return (
    <div className="app">
      {navOpen && <button type="button" className="nav-backdrop" aria-label="메뉴 닫기" onClick={() => setNavOpen(false)} />}
      <nav className={`sidebar ${navOpen ? 'open' : ''}`} aria-label="주 메뉴">
        <div className="nav-head">
          <b>Diski</b>
        </div>
        {TABS.map((item) => (
          <button
            key={item.id}
            className={`nav-item ${tab === item.id ? 'active' : ''}`}
            onClick={() => { setTab(item.id); setNavOpen(false); }}
          >
            <span className="nav-ico" aria-hidden="true">{item.ico}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
      <header className="topbar">
        <button className="icon-btn menu-btn" onClick={() => setNavOpen(true)} aria-label="메뉴 열기" title="메뉴">
          ☰
        </button>
        <a className="brand" href="#/" aria-label="Diski">
          <span className="brand-mark" aria-hidden="true">
            <img src="./icon-64.png" alt="" width={28} height={28} style={{ borderRadius: 6, display: 'block' }} />
          </span>
          <span className="brand-text">
            <b>Diski</b>
          </span>
        </a>
        <div className="topbar-right">
          <span className="chip chip-ok">
            이 기기에 자동 저장
            {savedAt ? ` · ${new Date(savedAt).toLocaleTimeString('ko-KR')}` : ''}
          </span>
        </div>
      </header>

      <main className="main solo-main">
        {tab === 'home' ? <HomeTab /> : null}
        {tab === 'preset' ? <PresetTab account={account} onChange={patch} /> : null}
        {tab === 'calc' ? <CalculatorTab account={account} onChange={patch} /> : null}
        {tab === 'disks' ? <MyDisksTab account={account} onChange={patch} /> : null}
        {tab === 'enhance' ? <DiskEnhanceTab account={account} onChange={patch} /> : null}
        {tab === 'compare' ? <PerformanceCompareTab account={account} onChange={patch} /> : null}
        <p className="footer-note">
          나노카 공개 수치를 기준으로 계산하는 팬메이드 도구입니다. 실제 게임 표시와 다르면 입력값을 확인하세요.
        </p>
      </main>
    </div>
  );
}
