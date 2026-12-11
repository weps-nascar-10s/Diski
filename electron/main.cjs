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
const knownSourceIds = new Set();

function appUrl() {
  if (process.env.DISKI_DEV_SERVER) return process.env.DISKI_DEV_SERVER;
  return 'app://diski/index.html';
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1680,
    height: 1050,
    minWidth: 1024,
    minHeight: 720,
    title: 'Diski',
    backgroundColor: '#080b09',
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
    title: 'Diski 인식 결과',
    backgroundColor: '#080b09',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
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
  knownSourceIds.clear();
  for (const s of sources) knownSourceIds.add(s.id);
  return sources.map((s) => ({
    id: s.id,
    name: s.name,
    kind: s.id.startsWith('screen:') ? 'screen' : 'window',
    thumbnail: s.thumbnail?.toDataURL?.() ?? null,
  }));
}

function sanitizeRecognitionPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  let serialized;
  try {
    serialized = JSON.stringify(payload);
  } catch {
    return null;
  }
  if (!serialized || serialized.length > 256 * 1024) return null;
  let parsed;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    return null;
  }
  const clampText = (value, max = 500) =>
    typeof value === 'string' ? value.slice(0, max) : null;
  const clampNumber = (value) =>
    typeof value === 'number' && Number.isFinite(value) ? value : null;
  const sanitizeSubstat = (item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    return {
      id: clampText(item.id, 64),
      label: clampText(item.label, 64),
      value: clampNumber(item.value),
      confidence: clampNumber(item.confidence),
      needsReview: typeof item.needsReview === 'boolean' ? item.needsReview : null,
    };
  };
  const substats = Array.isArray(parsed.substats)
    ? parsed.substats.map(sanitizeSubstat).filter(Boolean).slice(0, 8)
    : [];
  const warnings = Array.isArray(parsed.warnings)
    ? parsed.warnings.filter((w) => typeof w === 'string').map((w) => w.slice(0, 300)).slice(0, 20)
    : [];
  return {
    slot: clampNumber(parsed.slot),
    level: clampNumber(parsed.level),
    grade: clampText(parsed.grade, 16),
    name: clampText(parsed.name, 128),
    mainStat: clampText(parsed.mainStat, 64),
    mainValue: clampNumber(parsed.mainValue),
    source: parsed.source === 'screen' ? 'screen' : parsed.source === 'camera' ? 'camera' : null,
    substats,
    confidence:
      parsed.confidence && typeof parsed.confidence === 'object' && !Array.isArray(parsed.confidence)
        ? {
            overall: clampNumber(parsed.confidence.overall),
            text: clampNumber(parsed.confidence.text),
            layout: clampNumber(parsed.confidence.layout),
            metadata: clampNumber(parsed.confidence.metadata),
          }
        : null,
    fieldConfidence:
      parsed.fieldConfidence && typeof parsed.fieldConfidence === 'object' && !Array.isArray(parsed.fieldConfidence)
        ? Object.fromEntries(
            Object.entries(parsed.fieldConfidence)
              .filter(([k, v]) => typeof k === 'string' && typeof v === 'number' && Number.isFinite(v))
              .slice(0, 64),
          )
        : null,
    warnings,
    needsReview: typeof parsed.needsReview === 'boolean' ? parsed.needsReview : null,
    fingerprint: clampText(parsed.fingerprint, 256),
    detected: typeof parsed.detected === 'boolean' ? parsed.detected : null,
  };
}

app.whenReady().then(() => {
  registerAppProtocol();
  // The renderer calls getDisplayMedia after the user chooses a source in the
  // Diski UI. Never auto-pick a game window: default to the first source only
  // when the user has not selected one yet, and show the chooser in the renderer.
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['window', 'screen'] });
      // 사용자가 명시적으로 선택한 소스만 연결한다. 선택이 없거나 목록에 없으면
      // 자동으로 첫 화면을 잡지 않고 빈 결과를 돌려 캡처를 시작하지 않는다.
      let chosen = selectedSourceId ? sources.find((s) => s.id === selectedSourceId && knownSourceIds.has(s.id)) : null;
      if (!chosen && sources.length) {
        // 선택이 없으면 첫 번째 소스로 폴백해 화면 공유가 조용히 실패하지 않게 한다.
        chosen = sources[0];
        selectedSourceId = chosen.id;
        knownSourceIds.add(chosen.id);
      }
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
  ipcMain.handle('result:open', () => {
    createResultWindow();
    return true;
  });
  ipcMain.handle('result:publish', (_event, payload) => {
    const safe = sanitizeRecognitionPayload(payload);
    if (!safe) return false;
    createResultWindow();
    resultWindow?.webContents.send('recognition:update', safe);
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
