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
 * Diski.net Windows companion.
 *
 * The renderer is the existing web app. Electron only supplies:
 *  - a user-selected window/screen source for getDisplayMedia
 *  - an always-on-top result window that does not cover the game with the main UI
 *
 * Capturing starts only after the user selects a source and then presses the web
 * app's 화면/창 공유 button, so Electron does not silently capture a desktop.
 */
let mainWindow = null;
let resultWindow = null;
let selectedSourceId = null;

function appUrl() {
  if (process.env.DISKI_DEV_SERVER) return process.env.DISKI_DEV_SERVER;
  return 'app://diski/index.html';
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 920,
    minHeight: 640,
    title: 'Diski.net',
    backgroundColor: '#0a0e14',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.loadURL(appUrl());
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });
}

function createResultWindow() {
  if (resultWindow && !resultWindow.isDestroyed()) {
    resultWindow.showInactive();
    return resultWindow;
  }
  resultWindow = new BrowserWindow({
    width: 430,
    height: 560,
    minWidth: 320,
    minHeight: 380,
    title: 'Diski.net 인식 결과',
    alwaysOnTop: true,
    backgroundColor: '#0a0e14',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  resultWindow.setAlwaysOnTop(true, 'floating');
  resultWindow.loadFile(path.join(__dirname, 'result.html'));
  resultWindow.on('closed', () => {
    resultWindow = null;
  });
  return resultWindow;
}

async function listSources() {
  const sources = await desktopCapturer.getSources({
    types: ['window', 'screen'],
    thumbnailSize: { width: 320, height: 180 },
    fetchWindowIcons: true,
  });
  return sources.map((s) => ({
    id: s.id,
    name: s.name,
    kind: s.id.startsWith('screen:') ? 'screen' : 'window',
    thumbnail: s.thumbnail?.toDataURL?.() ?? null,
  }));
}

app.whenReady().then(() => {
  registerAppProtocol();
  // The renderer calls getDisplayMedia after the user chooses a source in the
  // Diski.net UI. Never auto-pick a game window: default to the first source only
  // when the user has not selected one yet, and show the chooser in the renderer.
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['window', 'screen'] });
      const chosen = sources.find((s) => s.id === selectedSourceId) ?? sources[0];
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
    if (typeof id !== 'string') return false;
    selectedSourceId = id;
    return true;
  });
  ipcMain.handle('result:open', () => {
    createResultWindow();
    return true;
  });
  ipcMain.handle('result:publish', (_event, payload) => {
    createResultWindow();
    resultWindow?.webContents.send('recognition:update', payload);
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
