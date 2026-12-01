import {
  app,
  BrowserWindow,
  desktopCapturer,
  globalShortcut,
  ipcMain,
  session,
  shell,
  systemPreferences,
} from 'electron';
import { spawn, type ChildProcess } from 'child_process';
import fs from 'fs';
import net from 'net';
import path from 'path';

const APP_USER_MODEL_ID = 'ai.leonardo.desktop.hud';

let mainWindow: BrowserWindow | null = null;
let embeddedServerProcess: ChildProcess | null = null;
let pythonBackendProcess: ChildProcess | null = null;

if (process.platform === 'win32') {
  app.setAppUserModelId(APP_USER_MODEL_ID);
}

function resolveAppIconPath(): string | undefined {
  const candidates = [
    path.join(process.resourcesPath || '', 'assets', 'icon.png'),
    path.join(process.resourcesPath || '', 'assets', 'icon.ico'),
    path.resolve(__dirname, 'assets', 'icon.png'),
    path.resolve(__dirname, '../assets/icon.png'),
    path.resolve(__dirname, '../assets/icon.ico'),
  ];
  return candidates.find((p) => p && fs.existsSync(p));
}

function findFreePort(preferred = 3456): Promise<number> {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => {
      const fallback = net.createServer();
      fallback.listen(0, '127.0.0.1', () => {
        const addr = fallback.address();
        const port = typeof addr === 'object' && addr ? addr.port : 3457;
        fallback.close(() => resolve(port));
      });
    });
    tester.listen(preferred, '127.0.0.1', () => {
      tester.close(() => resolve(preferred));
    });
  });
}

function seedWritableAgentsDir(targetDir: string) {
  fs.mkdirSync(targetDir, { recursive: true });
  const existing = fs.readdirSync(targetDir);
  if (existing.length > 0) return;

  const candidateSources = [
    path.join(process.resourcesPath || '', 'agents'),
    path.resolve(__dirname, '../../agents'),
  ];
  for (const src of candidateSources) {
    if (src && fs.existsSync(src)) {
      for (const file of fs.readdirSync(src)) {
        if (file.endsWith('.md') || file.endsWith('.json')) {
          fs.copyFileSync(path.join(src, file), path.join(targetDir, file));
        }
      }
      break;
    }
  }
}

async function waitForServerReady(url: string, timeoutMs = 10000): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/telemetry`);
      if (res.ok) return;
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 150));
  }
}

function maybeStartLocalPythonBackend() {
  const candidates = [
    path.join(process.resourcesPath || '', 'backend'),
    path.resolve(__dirname, '../../backend'),
  ];
  for (const backendDir of candidates) {
    const pyExe = path.join(backendDir, '.venv', 'Scripts', 'python.exe');
    const mainPy = path.join(backendDir, 'main.py');
    if (fs.existsSync(pyExe) && fs.existsSync(mainPy)) {
      pythonBackendProcess = spawn(pyExe, [mainPy], {
        cwd: backendDir,
        windowsHide: true,
        stdio: 'ignore',
      });
      break;
    }
  }
}

async function startEmbeddedCopernicServer(): Promise<string> {
  const port = await findFreePort(3456);
  const userData = app.getPath('userData');
  const agentsDir = path.join(userData, 'agents');
  const dataDir = path.join(userData, 'copernic-data');
  seedWritableAgentsDir(agentsDir);
  fs.mkdirSync(dataDir, { recursive: true });

  const envCandidates = [
    path.join(path.dirname(app.getPath('exe')), '.env'),
    path.join(userData, '.env'),
    path.resolve(__dirname, '../../.env'),
  ];
  const envFile = envCandidates.find((p) => fs.existsSync(p)) || '';

  const serverScript = path.join(__dirname, 'server.cjs');
  embeddedServerProcess = spawn(process.execPath, [serverScript], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: String(port),
      COPERNIC_LISTEN_HOST: '127.0.0.1',
      COPERNIC_ROOT_DIR: path.resolve(__dirname, '..'),
      COPERNIC_DIST_DIR: path.join(__dirname, '../dist'),
      COPERNIC_AGENTS_DIR: agentsDir,
      COPERNIC_DATA_DIR: dataDir,
      ...(envFile ? { COPERNIC_ENV_FILE: envFile } : {}),
    },
    windowsHide: true,
    stdio: 'ignore',
  });

  const serverUrl = `http://127.0.0.1:${port}`;
  await waitForServerReady(serverUrl);
  return serverUrl;
}

function configureDesktopPermissions() {
  const allowedPermissions = new Set([
    'media',
    'mediaKeySystem',
    'display-capture',
    'notifications',
    'fullscreen',
    'clipboard-read',
    'clipboard-sanitized-write',
    'accessibility-events',
    'pointerLock',
    'geolocation',
  ]);

  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    return allowedPermissions.has(permission);
  });

  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(allowedPermissions.has(permission));
  });

  // Enable real desktop/screen capture for Copernic vision and recording inside Windows .exe
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] });
      if (sources.length > 0) {
        callback({ video: sources[0], audio: 'loopback' });
      } else {
        callback({});
      }
    } catch {
      callback({});
    }
  });
}

async function createHudWindow() {
  const iconPath = resolveAppIconPath();

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    fullscreen: false,
    frame: false,
    backgroundColor: '#000000',
    title: 'Leonardo AI HUD',
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (process.env.NODE_ENV === 'development') {
    const devUrl = process.env.COPERNIC_HUD_URL || 'http://localhost:3000';
    await mainWindow.loadURL(devUrl);
  } else {
    maybeStartLocalPythonBackend();
    const serverScript = path.join(__dirname, 'server.cjs');
    if (fs.existsSync(serverScript)) {
      const localUrl = await startEmbeddedCopernicServer();
      await mainWindow.loadURL(localUrl);
    } else {
      await mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
    }
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  configureDesktopPermissions();
  await createHudWindow();

  globalShortcut.register('Control+Space', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) {
      mainWindow.focus();
      mainWindow.webContents.send('copernic:toggle-mic');
    } else {
      mainWindow.show();
    }
  });

  ipcMain.handle('copernic:get-startup', () => {
    return app.getLoginItemSettings().openAtLogin;
  });

  ipcMain.handle('copernic:set-startup', (_evt, enabled: boolean) => {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      path: app.getPath('exe'),
      args: ['--hud-autostart'],
    });
    return app.getLoginItemSettings().openAtLogin;
  });

  ipcMain.handle('copernic:check-media-access', async () => {
    const mic = systemPreferences.getMediaAccessStatus('microphone');
    const cam = systemPreferences.getMediaAccessStatus('camera');
    return { microphone: mic, camera: cam };
  });

  ipcMain.handle('copernic:request-permissions', async () => {
    let mic = systemPreferences.getMediaAccessStatus('microphone');
    let cam = systemPreferences.getMediaAccessStatus('camera');
    if (process.platform === 'darwin') {
      if (mic !== 'granted') {
        const ok = await systemPreferences.askForMediaAccess('microphone');
        mic = ok ? 'granted' : 'denied';
      }
      if (cam !== 'granted') {
        const ok = await systemPreferences.askForMediaAccess('camera');
        cam = ok ? 'granted' : 'denied';
      }
    }
    let screenAccess = false;
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen'] });
      screenAccess = sources.length > 0;
    } catch {
      screenAccess = false;
    }
    return {
      microphone: mic,
      camera: cam,
      screenCapture: screenAccess,
      notifications: true,
      appUserModelId: APP_USER_MODEL_ID,
    };
  });

  ipcMain.handle('copernic:open-external', async (_evt, targetUrl: string) => {
    if (typeof targetUrl === 'string' && /^https?:\/\//i.test(targetUrl)) {
      await shell.openExternal(targetUrl);
      return true;
    }
    return false;
  });

  ipcMain.handle('copernic:get-app-info', () => {
    return {
      platform: process.platform,
      arch: process.arch,
      appVersion: app.getVersion(),
      userDataPath: app.getPath('userData'),
      isPackaged: app.isPackaged,
      appUserModelId: APP_USER_MODEL_ID,
    };
  });

  ipcMain.handle('copernic:window-action', (_evt, action: 'minimize' | 'maximize' | 'fullscreen' | 'close') => {
    if (!mainWindow) return;
    if (action === 'minimize') mainWindow.minimize();
    if (action === 'maximize') mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
    if (action === 'fullscreen') mainWindow.setFullScreen(!mainWindow.isFullScreen());
    if (action === 'close') mainWindow.close();
  });
});

function cleanupChildProcesses() {
  if (embeddedServerProcess && !embeddedServerProcess.killed) {
    embeddedServerProcess.kill();
    embeddedServerProcess = null;
  }
  if (pythonBackendProcess && !pythonBackendProcess.killed) {
    pythonBackendProcess.kill();
    pythonBackendProcess = null;
  }
}

app.on('window-all-closed', () => {
  cleanupChildProcesses();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  cleanupChildProcesses();
});
