import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { StoreProvider } from './store/store';
import { ErrorBoundary } from './components/ErrorBoundary';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <StoreProvider>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StoreProvider>
  </React.StrictMode>,
);

async function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js')
        .catch((e) => console.warn('서비스 워커 등록 실패(오프라인 캐시 비활성):', e));
    });
    return;
  }

  // 개발/프리뷰: 이전 버전이 캐시한 앱 셸(낡은 JS/HTML)을 제거해 항상 현재 코드를 보여준다.
  try {
    const hadController = !!navigator.serviceWorker.controller;
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    if (hadController && !sessionStorage.getItem('diski.sw-reset')) {
      sessionStorage.setItem('diski.sw-reset', '1');
      window.location.reload();
    }
  } catch (e) {
    console.warn('개발용 서비스 워커 정리 실패:', e);
  }
}

void setupServiceWorker();
