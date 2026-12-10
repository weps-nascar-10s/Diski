import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 프리뷰 패널은 이 VM의 프록시 호스트로 접근한다. 정확한 호스트만 허용한다(와일드카드 금지).
// 세션마다 호스트가 바뀌므로 DISKI_ALLOWED_HOSTS(쉼표 구분)로 추가 호스트를 넣는다.
const ALLOWED_HOSTS = [
  '2dredhmhpq-3000.agent37.app',
  'pv-460ff3b00a49-agent37-d763acb3-8510-4de7-b2eb-54acbb2ecf65.freebuff.site',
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
