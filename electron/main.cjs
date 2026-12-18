const { app, BrowserWindow, desktopCapturer, ipcMain, protocol, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

// file://에서는 ES 모듈·Web Worker를 불러올 수 없어 로컬 OCR이 CDN으로
// 폴백된다. 패키지 안의 dist를 보안 프로토콜로 제공해 오프라인 엔진을 유지한다.
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
]);

const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function registerAppProtocol() {
  protocol.handle('app', async (request) => {
    try {
      const rel = decodeURIComponent(new URL(request.url).pathname).replace(/^\/+/, '') || 'index.html';
      let file = path.resolve(DIST_DIR, rel);
      if (file !== DIST_DIR && !file.startsWith(`${DIST_DIR}${path.sep}`)) {
        return new Response('Forbidden', { status: 403 });
      }
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST_DIR, 'index.html');
      const data = await fs.promises.readFile(file);
      return new Response(data, {
        headers: { 'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream' },
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

/**
   * Diski Windows companion.
 *
 * The renderer is the existing web app. Electron only supplies a
 * user-selected window/screen source for getDisplayMedia.
 *
 * Capturing starts only after the user selects a source and then presses the web
 * app's 화면/창 공유 button, so Electron does not silently capture a desktop.
 */
let mainWindow = null;
let selectedSourceId = null;
const knownSourceIds = new Set();

function appUrl() {
  if (process.env.DISKI_DEV_SERVER) return process.env.DISKI_DEV_SERVER;
  return 'app://diski/index.html';
}

/** 외부 링크는 http(s)만 연다. */
function safeOpenExternal(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
    void shell.openExternal(parsed.href);
  } catch {
    // 잘못된 URL은 무시한다.
  }
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1680,
    height: 1050,
    minWidth: 1024,
    minHeight: 720,
    title: 'Diski',
    backgroundColor: '#f6faf3',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.loadURL(appUrl());
  mainWindow.maximize();
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    safeOpenExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url === mainWindow.webContents.getURL()) return;
    event.preventDefault();
    safeOpenExternal(url);
  });
}

async function listSources() {
  const sources = await desktopCapturer.getSources({
    types: ['window', 'screen'],
    thumbnailSize: { width: 320, height: 180 },
    fetchWindowIcons: true,
  });
  knownSourceIds.clear();
  for (const s of sources) knownSourceIds.add(s.id);
  return sources.map((s) => ({
    id: s.id,
    name: s.name,
    kind: s.id.startsWith('screen:') ? 'screen' : 'window',
    thumbnail: s.thumbnail?.toDataURL?.() ?? null,
  }));
}

app.whenReady().then(() => {
  registerAppProtocol();
  // 사용자가 명시적으로 선택한 소스만 캡처한다. 선택이 없거나 목록에 없으면
  // 자동으로 첫 화면을 잡지 않고 빈 결과를 돌려 캡처를 시작하지 않는다.
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['window', 'screen'] });
      let chosen = selectedSourceId ? sources.find((s) => s.id === selectedSourceId && knownSourceIds.has(s.id)) : null;
      if (!chosen) {
        callback({});
        return;
      }
      callback({ video: chosen });
    } catch {
      callback({});
    }
  });

  ipcMain.handle('sources:list', listSources);
  ipcMain.handle('sources:select', (_event, id) => {
    if (typeof id !== 'string' || !id || !knownSourceIds.has(id)) return false;
    selectedSourceId = id;
    return true;
  });
  ipcMain.handle('app:version', () => app.getVersion());

  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
