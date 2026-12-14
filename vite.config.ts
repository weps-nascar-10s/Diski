import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// 프리뷰 패널 호스트는 세션마다 바뀌므로 DISKI_ALLOWED_HOSTS(쉼표 구분)로 지정한다.
// 로컬 개발은 localhost를 기본 허용한다.
const ALLOWED_HOSTS = [
  'localhost',
  '127.0.0.1',
  ...(process.env.DISKI_ALLOWED_HOSTS ?? '')
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean),
];

/**
 * onnxruntime-web 안의 wasm 주소 표현 때문에 Vite가 29MB짜리 wasm을 한 벌 더 만든다.
 * 앱은 항상 public/ort의 파일을 쓰므로(ort.env.wasm.wasmPaths) 이 사본은 지운다.
 */
function dropUnusedOrtWasm(): Plugin {
  return {
    name: 'diski-drop-unused-ort-wasm',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const key of Object.keys(bundle)) {
        if (/^assets\/ort-wasm-.*\.wasm$/.test(key)) delete bundle[key];
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), dropUnusedOrtWasm()],
  server: { host: '0.0.0.0', port: 3000, strictPort: true, allowedHosts: ALLOWED_HOSTS },
  preview: { host: '0.0.0.0', port: 3000, allowedHosts: ALLOWED_HOSTS },
});