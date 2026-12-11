import { defineConfig } from 'vite';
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

export default defineConfig({
  base: './',
  plugins: [react()],
  server: { host: '0.0.0.0', port: 3000, strictPort: true, allowedHosts: ALLOWED_HOSTS },
  preview: { host: '0.0.0.0', port: 3000, allowedHosts: ALLOWED_HOSTS },
});