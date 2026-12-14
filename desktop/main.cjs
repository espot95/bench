/**
 * Guscio desktop di bench (docs/MODULE_DESKTOP.md) — processo principale Electron.
 * Serve la build di Vite dal protocollo privilegiato app://bench/ e custodisce i
 * salvataggi su FILE (scrittura atomica + copia di riserva) per Steam Cloud.
 */

const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, ipcMain, net, protocol, shell } = require('electron');

const UI_DIST = app.isPackaged
  ? path.join(process.resourcesPath, 'ui')
  : path.join(__dirname, '..', 'ui', 'dist');
const DEV_URL = process.env.BENCH_DEV_URL;
/** Collaudo automatico: app vera, dati in una cartella temporanea, esito su stdout. */
const SMOKE = process.env.BENCH_SMOKE === '1';
if (SMOKE) {
  const os = require('node:os');
  app.setPath('userData', path.join(os.tmpdir(), `bench-smoke-${process.pid}`));
}

// Prima di "ready": app:// si comporta come https (IndexedDB, fetch, moduli ES).
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
]);

// ------------------------------------------------------------------ salvataggi su file

const savesDir = () => path.join(app.getPath('userData'), 'saves');
const ID_OK = /^[A-Za-z0-9_-]{1,64}$/;

function fileOf(id, ext) {
  if (!ID_OK.test(String(id))) throw new Error('Id di salvataggio non valido');
  return path.join(savesDir(), `${id}${ext}`);
}

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

/** Scrittura atomica: tmp → (vecchio in .bak) → rinomina. */
async function writeAtomic(target, text) {
  const tmp = `${target}.tmp`;
  await fs.writeFile(tmp, text, 'utf8');
  if (await exists(target)) await fs.copyFile(target, `${target}.bak`);
  await fs.rename(tmp, target);
}

ipcMain.handle('saves:list', async () => {
  await fs.mkdir(savesDir(), { recursive: true });
  const names = await fs.readdir(savesDir());
  const out = [];
  for (const n of names) {
    if (!n.endsWith('.meta.json')) continue;
    try {
      out.push(JSON.parse(await fs.readFile(path.join(savesDir(), n), 'utf8')));
    } catch {
      // meta illeggibile: il salvataggio resta su disco, solo non elencato
    }
  }
  return out;
});

ipcMain.handle('saves:read', async (_e, id) => {
  const main = fileOf(id, '.bench');
  if (await exists(main)) return fs.readFile(main, 'utf8');
  const bak = `${main}.bak`;
  if (await exists(bak)) return fs.readFile(bak, 'utf8');
  throw new Error('Salvataggio non trovato');
});

ipcMain.handle('saves:write', async (_e, id, text, summaryJson) => {
  await fs.mkdir(savesDir(), { recursive: true });
  await writeAtomic(fileOf(id, '.bench'), String(text));
  await writeAtomic(fileOf(id, '.meta.json'), String(summaryJson));
});

ipcMain.handle('saves:remove', async (_e, id) => {
  for (const ext of ['.bench', '.bench.bak', '.meta.json', '.meta.json.bak']) {
    await fs.rm(fileOf(id, ext), { force: true });
  }
});

ipcMain.handle('saves:dir', () => savesDir());

// ------------------------------------------------------------------ finestra

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#09090b',
    title: 'bench',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  // Link esterni nel browser di sistema; niente navigazione fuori dall'app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    const ours = url.startsWith('app://bench/') || (DEV_URL && url.startsWith(DEV_URL));
    if (!ours) e.preventDefault();
  });
  void win.loadURL(DEV_URL ?? 'app://bench/index.html');
  if (SMOKE) runSmoke(win);
}

/** Il collaudo: la UI si disegna, il ponte c'è, il giro dei salvataggi su file regge. */
function runSmoke(win) {
  const done = (result) => {
    process.stdout.write(`BENCH_SMOKE ${JSON.stringify(result)}\n`);
    app.exit(result.ok ? 0 : 1);
  };
  const timer = setTimeout(() => done({ ok: false, error: 'timeout' }), 60_000);
  win.webContents.on('did-fail-load', (_e, code, desc) => {
    clearTimeout(timer);
    done({ ok: false, error: `did-fail-load ${code} ${desc}` });
  });
  win.webContents.on('did-finish-load', async () => {
    try {
      // Lascia a React il tempo di montare la UI.
      await new Promise((r) => setTimeout(r, 3000));
      const result = await win.webContents.executeJavaScript(`(async () => {
        const api = window.benchDesktop;
        const root = document.getElementById('root');
        const out = { bridge: !!api, uiNodes: root ? root.querySelectorAll('*').length : 0, title: document.title };
        if (!api) return out;
        const meta = { savedAt: new Date().toISOString(), clubName: 'Smoke FC', year: 2026, round: 1 };
        const summary = (bytes) => JSON.stringify({ id: 'smoke_1', meta, updatedAt: meta.savedAt, bytes });
        await api.saves.write('smoke_1', 'primo', summary(5));
        await api.saves.write('smoke_1', 'secondo', summary(7));
        out.listed = (await api.saves.list()).map((s) => s.id);
        out.readBack = await api.saves.read('smoke_1');
        let traversal = 'accettato';
        try { await api.saves.read('../../etc'); } catch { traversal = 'rifiutato'; }
        out.traversal = traversal;
        await api.saves.remove('smoke_1');
        out.afterRemove = (await api.saves.list()).length;
        out.dir = await api.saves.dir();
        return out;
      })()`);
      clearTimeout(timer);
      const ok =
        result.bridge &&
        result.uiNodes > 20 &&
        result.listed?.includes('smoke_1') &&
        result.readBack === 'secondo' &&
        result.traversal === 'rifiutato' &&
        result.afterRemove === 0;
      done({ ok, ...result });
    } catch (err) {
      clearTimeout(timer);
      done({ ok: false, error: String(err) });
    }
  });
}

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const { pathname } = new URL(req.url);
    const rel = decodeURIComponent(pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.normalize(path.join(UI_DIST, rel));
    // Mai fuori dalla build della UI.
    if (!file.startsWith(UI_DIST)) return new Response('Vietato', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
