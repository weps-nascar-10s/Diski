import React, { useEffect, useState } from 'react';
import { navigate, useRoute } from './lib/router';
import { useStore } from './store/store';
import { Modal } from './components/ui';
import HomeScreen from './screens/HomeScreen';
import PresetsScreen from './screens/PresetsScreen';
import PresetEditorScreen from './screens/PresetEditorScreen';
import CalculatorScreen from './screens/CalculatorScreen';
import PlannerScreen from './screens/PlannerScreen';
import SimScreen from './screens/SimScreen';
import RecordsScreen from './screens/RecordsScreen';
import RecordDetailScreen from './screens/RecordDetailScreen';
import ReplayScreen from './screens/ReplayScreen';
import CompareScreen from './screens/CompareScreen';
import SearchScreen from './screens/SearchScreen';
import SetsScreen from './screens/SetsScreen';
import StatsScreen from './screens/StatsScreen';
import OcrScreen from './screens/OcrScreen';
import ProfilesScreen from './screens/ProfilesScreen';
import SettingsScreen from './screens/SettingsScreen';

const MAIN_NAV = [
  { key: '', label: '홈', ico: '⌂' },
  { key: 'presets', label: '프리셋', ico: '◈' },
  { key: 'calculator', label: '계산기', ico: '▤' },
  { key: 'planner', label: '플래너', ico: '◷' },
];

const MORE_NAV = [
  { key: 'sim', label: '가상 강화 시뮬', ico: '⟳' },
  { key: 'records', label: '강화 기록', ico: '▦' },
  { key: 'search', label: '목표별 검색', ico: '⌕' },
  { key: 'sets', label: '세트 추천', ico: '❖' },
  { key: 'stats', label: '통계 대시보드', ico: '▥' },
  { key: 'ocr', label: '카메라 OCR', ico: '◎' },
  { key: 'profiles', label: '평가 프로필', ico: '◐' },
  { key: 'settings', label: '설정 · 데이터', ico: '⚙' },
];

const ALL_NAV = [...MAIN_NAV, ...MORE_NAV];

function Screen({ segs, params }: { segs: string[]; params: URLSearchParams }) {
  const [a, b] = segs;
  switch (a) {
    case undefined:
      return <HomeScreen />;
    case 'presets':
      return b ? <PresetEditorScreen id={b} /> : <PresetsScreen />;
    case 'calculator':
      return <CalculatorScreen />;
    case 'planner':
      return <PlannerScreen />;
    case 'sim':
      return <SimScreen />;
    case 'records':
      if (b === 'compare') return <CompareScreen params={params} />;
      if (b && segs[2] === 'replay') return <ReplayScreen id={b} />;
      return b ? <RecordDetailScreen id={b} /> : <RecordsScreen />;
    case 'search':
      return <SearchScreen />;
    case 'sets':
      return <SetsScreen />;
    case 'stats':
      return <StatsScreen />;
    case 'ocr':
      return <OcrScreen />;
    case 'profiles':
      return <ProfilesScreen />;
    case 'settings':
      return <SettingsScreen />;
    default:
      return <HomeScreen />;
  }
}

export default function App() {
  const { data, toast, setSettings, flash } = useStore();
  const route = useRoute();
  const [moreOpen, setMoreOpen] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const topKey = route.segs[0] ?? '';
  const activePreset = data.presets.find((p) => p.id === data.activePresetId) ?? null;

  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    const off = () => setOnline(navigator.onLine);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route.path]);

  const cycleTheme = () => {
    const order = ['ropenet', 'white', 'black'] as const;
    const idx = order.indexOf(data.settings.theme);
    const next = order[(idx + 1) % order.length];
    setSettings({ theme: next });
    flash(`테마: ${next === 'ropenet' ? '로프넷' : next === 'white' ? '화이트' : '블랙'}`);
  };

  const go = (key: string) => {
    setMoreOpen(false);
    navigate(key);
  };

  const isActive = (key: string) =>
    key === '' ? topKey === '' : topKey === key || (key === 'presets' && topKey === 'presets');

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/" aria-label="Diski.net 홈">
          <b>
            Diski<span>.net</span>
          </b>
          <small>강화 보조</small>
        </a>
        <div className="topbar-right">
          {activePreset && (
            <button className="chip clickable" onClick={() => navigate('presets')} title="활성 프리셋 변경">
              {activePreset.name}
            </button>
          )}
          {!online && <span className="chip chip-warn">오프라인</span>}
          <button className="icon-btn" onClick={cycleTheme} aria-label="테마 전환" title="테마 전환 (로프넷 → 화이트 → 블랙)">
            ◐
          </button>
        </div>
      </header>

      <div className="layout">
        <nav className="sidebar" aria-label="주 메뉴">
          {ALL_NAV.map((n) => (
            <button
              key={n.key || 'home'}
              className={`nav-item ${isActive(n.key) ? 'active' : ''}`}
              onClick={() => go(n.key)}
            >
              <span className="nav-ico" aria-hidden="true">
                {n.ico}
              </span>
              {n.label}
            </button>
          ))}
        </nav>

        <main className="main">
          <Screen segs={route.segs} params={route.params} />
          <p className="footer-note">
            Diski.net은 팬메이드 보조 도구입니다. 인게임 계정·HoYoLAB 연동 및 디스크 인벤토리 관리는 제공하지 않습니다.
            <br />
            표시되는 확률·기대값·효율은 <b>추정 모델</b>이며, 실제 게임 통계가 아닙니다. 세트 효과 수치는 확인되지 않아
            저장하지 않습니다.
          </p>
        </main>
      </div>

      <nav className="bottomnav" aria-label="하단 메뉴">
        {MAIN_NAV.map((n) => (
          <button
            key={n.key || 'home'}
            className={`bnav-btn ${isActive(n.key) ? 'active' : ''}`}
            onClick={() => go(n.key)}
          >
            <span className="ico" aria-hidden="true">
              {n.ico}
            </span>
            {n.label}
          </button>
        ))}
        <button className={`bnav-btn ${MORE_NAV.some((m) => topKey === m.key) ? 'active' : ''}`} onClick={() => setMoreOpen(true)}>
          <span className="ico" aria-hidden="true">
            ⋯
          </span>
          더보기
        </button>
      </nav>

      <Modal open={moreOpen} title="더보기" onClose={() => setMoreOpen(false)}>
        <div className="grid grid-2">
          {MORE_NAV.map((n) => (
            <button key={n.key} className="nav-item" onClick={() => go(n.key)}>
              <span className="nav-ico" aria-hidden="true">
                {n.ico}
              </span>
              {n.label}
            </button>
          ))}
        </div>
      </Modal>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
