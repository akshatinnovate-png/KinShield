// Rakshak desktop app: the web app in a window, with camera, microphone and
// live call listening through Windows' built-in (offline) speech recogniser.
const { app, BrowserWindow, session, shell, ipcMain } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

let win = null, listener = null;

function scriptPath() {
  // listen.ps1 is unpacked next to the app so PowerShell can read it
  const p = path.join(process.resourcesPath || '', 'listen.ps1');
  return fs.existsSync(p) ? p : path.join(__dirname, 'listen.ps1');
}
function stopListener() { if (listener) { try { listener.kill(); } catch (e) { } listener = null; } }

ipcMain.handle('sr-start', (e, lang) => new Promise(resolve => {
  stopListener();
  const culture = lang && lang.startsWith('en') ? 'en-US' : lang;
  const ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath(), culture], { windowsHide: true });
  listener = ps;
  let buf = '', settled = false;
  const done = ok => { if (!settled) { settled = true; resolve(ok); } };
  ps.stdout.setEncoding('utf8');
  ps.stdout.on('data', d => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line || !win) continue;
      const k = line.slice(0, 2), v = line.slice(2);
      if (k === 'R:') done(true);
      else if (k === 'E:') { done(false); }
      else if (k === 'P:') win.webContents.send('sr-result', v, false);
      else if (k === 'F:') win.webContents.send('sr-result', v, true);
      else if (k === 'L:') win.webContents.send('sr-level', +v);
    }
  });
  ps.on('exit', () => { if (listener === ps) listener = null; done(false); });
  setTimeout(() => done(!!listener), 8000);
}));
ipcMain.handle('sr-stop', () => { stopListener(); return true; });
ipcMain.handle('open-external', (e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return true; });

function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 380, minHeight: 600,
    backgroundColor: '#ffffff', title: 'Rakshak', autoHideMenuBar: true,
    icon: path.join(__dirname, 'app', 'assets', 'icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.js') }
  });
  win.loadFile(path.join(__dirname, 'app', require('fs').existsSync(path.join(__dirname, 'app', 'app.html')) ? 'app.html' : 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); shell.openExternal(url); } });
  win.on('closed', () => { stopListener(); win = null; });
}

app.whenReady().then(() => {
  const allow = ['media', 'microphone', 'camera', 'clipboard-read', 'clipboard-sanitized-write'];
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(allow.includes(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => allow.includes(perm));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { stopListener(); if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', stopListener);
