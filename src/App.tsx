import React, { useEffect, useState } from 'react';
import { navigate, useRoute } from './lib/router';
import { useStore } from './store/store';
import { BeginnerGuide, GUIDE_SEEN_KEY } from './components/BeginnerGuide';
import HomeScreen from './screens/HomeScreen';
import PresetsScreen from './screens/PresetsScreen';
import PresetEditorScreen from './screens/PresetEditorScreen';
import CalculatorScreen from './screens/CalculatorScreen';
import PlannerScreen from './screens/PlannerScreen';
import FarmPlannerScreen from './screens/FarmPlannerScreen';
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
import DamageScreen from './screens/DamageScreen';
import DiskCompareScreen from './screens/DiskCompareScreen';
import InfoAnalysisScreen from './screens/InfoAnalysisScreen';

const SIMPLE_KEYS = new Set(['', 'presets', 'ocr', 'calculator', 'damage', 'records', 'settings']);
const NAV_START_KEYS = new Set(['', 'presets', 'ocr', 'calculator', 'damage']);
const NAV_KEY_ACTIONS = new Set(['presets', 'ocr', 'calculator', 'damage']);

const NAV = [
  { key: '', label: '홈', ico: '🏠' },
  { key: 'presets', label: '프리셋', ico: '🎯' },
  { key: 'calculator', label: '계산기', ico: '🧮' },
  { key: 'damage', label: '데미지·강습 계산기', ico: '⚔️' },
  { key: 'planner', label: '플래너', ico: '🗓️' },
  { key: 'farm', label: '파밍 플래너', ico: '⛏️' },
  { key: 'sim', label: '가상 강화 시뮬', ico: '🎲' },
  { key: 'diskcompare', label: '디스크 비교', ico: '⚖️' },
  { key: 'records', label: '강화 기록', ico: '🗂️' },
  { key: 'search', label: '디스크 데이터 검색', ico: '🔍' },
  { key: 'sets', label: '세트 추천', ico: '🧩' },
  { key: 'stats', label: '통계 대시보드', ico: '📊' },
  { key: 'analysis', label: '데이터베이스', ico: '📈' },
  { key: 'ocr', label: '카메라 OCR', ico: '📷' },
  { key: 'profiles', label: '평가 프로필', ico: '👤' },
  { key: 'settings', label: '설정 · 데이터', ico: '⚙️' },
];

function Screen({ segs, params }: { segs: string[]; params: URLSearchParams }) {
  const [a, b] = segs;
  switch (a) {
    case undefined:
      return <HomeScreen />;
    case 'presets':
      return b ? <PresetEditorScreen id={b} /> : <PresetsScreen />;
    case 'calculator':
      return <CalculatorScreen />;
    case 'damage':
      return <DamageScreen />;
    case 'diskcompare':
      return <DiskCompareScreen />;
    case 'analysis':
      return <InfoAnalysisScreen />;
    case 'planner':
      return <PlannerScreen />;
    case 'farm':
      return <FarmPlannerScreen />;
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
  const [navOpen, setNavOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [navCollapsed, setNavCollapsed] = useState(() => {
    try {
             return localStorage.getItem('diski.nav.collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [online, setOnline] = useState(navigator.onLine);
  const topKey = route.segs[0] ?? '';
  const activePreset = data.presets.find((p) => p.id === data.activePresetId) ?? null;

  // 첫 방문이면 초보자 가이드를 자동으로 연다. 다른 화면에서도 열 수 있게 이벤트를 받는다.
  useEffect(() => {
    try {
      if (!localStorage.getItem(GUIDE_SEEN_KEY)) setShowGuide(true);
    } catch {
      // 저장소를 읽지 못하면 자동으로 열지 않는다.
    }
    const open = () => setShowGuide(true);
    window.addEventListener('diski:open-guide', open);
    return () => window.removeEventListener('diski:open-guide', open);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('diski.nav.collapsed', navCollapsed ? '1' : '0');
    } catch {
      // 저장소를 쓸 수 없어도 접기 상태는 현재 화면에서 유지한다.
    }
  }, [navCollapsed]);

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
    setNavOpen(false);
  }, [route.path]);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 400);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const go = (key: string) => {
    setNavOpen(false);
    navigate(key);
  };

  const isActive = (key: string) =>
    key === '' ? topKey === '' : topKey === key || (key === 'presets' && topKey === 'presets');
  const badgeFor = (key: string) => (key === 'presets' ? data.presets.length : key === 'records' ? data.records.length : 0);

  return (
    <div className="app">
      <header className="topbar">
        <button className="icon-btn menu-btn" onClick={() => setNavOpen(true)} aria-label="메뉴 열기" title="메뉴">
          ☰
        </button>
        <a className="brand" href="#/" aria-label="Diski 홈">
          <span className="brand-mark" aria-hidden="true">
            <img src="./icon-64.png" alt="" width={28} height={28} style={{ borderRadius: 6, display: 'block' }} />
          </span>
          <span className="brand-text">
            <b>Diski</b>
          </span>
        </a>
        <div className="topbar-right">
          <button
            type="button"
            className="icon-btn"
            aria-label="사용 가이드 열기"
            title="사용 가이드"
            onClick={() => setShowGuide(true)}
          >
            ?
          </button>
          <span className={`link-status ${online ? 'on' : 'off'}`} title={online ? '로컬 저장소 연결됨' : '오프라인'}>
            <span className="link-dot" aria-hidden="true" />
            {online ? 'LINK' : 'OFFLINE'}
          </span>
          {activePreset && (
            <button className="chip chip-preset clickable" onClick={() => navigate('presets')} title="활성 프리셋 변경">
              {activePreset.name}
            </button>
          )}
          {!online && <span className="chip chip-warn">오프라인</span>}
        </div>
      </header>

      <div className="layout">
        {navOpen && <button type="button" className="nav-backdrop" aria-label="메뉴 닫기" onClick={() => setNavOpen(false)} />}
        <nav className={`sidebar ${navOpen ? 'open' : ''} ${navCollapsed ? 'collapsed' : ''}`} aria-label="주 메뉴" onKeyDown={(e) => {
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
          const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('.nav-item'));
          const idx = items.indexOf(document.activeElement as HTMLButtonElement);
          const next = e.key === 'ArrowDown' ? idx + 1 : idx - 1;
          if (next >= 0 && next < items.length) {
            e.preventDefault();
            items[next].focus();
          }
        }}>
          <div className="nav-head">
            <div className="nav-head-text">
              <span className="nav-head-kicker">INTER-KNOT</span>
              <strong>DISKI</strong>
            </div>
            <button
              type="button"
              className="nav-collapse"
              aria-label={navCollapsed ? '사이드 메뉴 펼치기' : '사이드 메뉴 접기'}
              aria-expanded={!navCollapsed}
              title={navCollapsed ? '메뉴 펼치기' : '메뉴 접기'}
              onClick={() => setNavCollapsed((v) => !v)}
            >
              {navCollapsed ? '»' : '«'}
            </button>
          </div>
          <div className="nav-section-label">{data.settings.simpleMode ? '간단 메뉴' : 'MAIN TERMINAL'}</div>
          {(() => {
            const visible = data.settings.simpleMode ? NAV.filter((n) => SIMPLE_KEYS.has(n.key)) : NAV;
            const groups = [
              { label: '시작하기', items: visible.filter((n) => NAV_START_KEYS.has(n.key)) },
              { label: '도구', items: visible.filter((n) => !NAV_START_KEYS.has(n.key)) },
            ];
            return groups.map((group) => group.items.length === 0 ? null : (
              <React.Fragment key={group.label}>
                <div className="nav-group-label">{group.label}</div>
                {group.items.map((n) => {
                  const badge = badgeFor(n.key);
                  return (
                    <button
                      key={n.key || 'home'}
                      className={`nav-item ${isActive(n.key) ? 'active' : ''} ${NAV_KEY_ACTIONS.has(n.key) ? 'nav-key' : ''}`}
                      onClick={() => go(n.key)}
                      aria-label={n.label}
                      title={navCollapsed ? n.label : undefined}
                    >
                      <span className="nav-ico" aria-hidden="true">
                        {n.ico}
                      </span>
                      <span className="nav-label">{n.label}</span>
                      {badge > 0 && <span className="nav-badge">{badge > 99 ? '99+' : badge}</span>}
                    </button>
                  );
                })}
              </React.Fragment>
            ));
          })()}
          <div className="nav-foot">
            <span className="nav-foot-dot" aria-hidden="true" />
            <span className="nav-foot-text">LOCAL DATA ONLY</span>
          </div>
          {data.settings.simpleMode && (
            <p className="nav-mode-hint">일부 메뉴는 숨겨져 있습니다. 아래 버튼을 누르면 모두 보입니다.</p>
          )}
          <button
            type="button"
            className={`nav-item nav-mode ${data.settings.simpleMode ? 'nav-mode-advanced' : ''}`}
            onClick={() => setSettings({ simpleMode: !data.settings.simpleMode })}
            title={data.settings.simpleMode ? '모든 메뉴를 보여 줍니다' : '자주 쓰는 메뉴만 보여 줍니다'}
          >
            <span className="nav-ico" aria-hidden="true">{data.settings.simpleMode ? '＋' : '−'}</span>
            <span className="nav-label">{data.settings.simpleMode ? '고급 기능 보기' : '간단 모드로'}</span>
          </button>
        </nav>

        <main className="main">
          <Screen segs={route.segs} params={route.params} />
          <p className="footer-note">
            <strong style={{ fontSize: '1.15em' }}>Diski는 팬메이드 보조 도구입니다.</strong> 인게임 계정·HoYoLAB 연동 및 디스크 인벤토리 관리는 제공하지 않습니다.
            <br />
            표시되는 확률·기대값·효율은 <b>추정 모델</b>이며, 실제 게임 통계가 아닙니다. 세트 효과 수치는 확인되지 않아
            저장하지 않습니다.
          </p>
        </main>
      </div>

      {showTop && (
        <button
          type="button"
          className="back-to-top"
          aria-label="맨 위로"
          title="맨 위로"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          ↑
        </button>
      )}

      <BeginnerGuide open={showGuide} onClose={() => setShowGuide(false)} />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
