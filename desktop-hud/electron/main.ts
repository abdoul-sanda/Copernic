import { app, BrowserWindow, globalShortcut, ipcMain, systemPreferences } from 'electron';
import path from 'path';

let mainWindow: BrowserWindow | null = null;

function createHudWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    fullscreen: false,
    frame: false,
    backgroundColor: '#000000',
    title: 'Copernic AI HUD',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.COPERNIC_HUD_URL || 'http://localhost:3000';
  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createHudWindow();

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

  ipcMain.handle('copernic:window-action', (_evt, action: 'minimize' | 'maximize' | 'fullscreen' | 'close') => {
    if (!mainWindow) return;
    if (action === 'minimize') mainWindow.minimize();
    if (action === 'maximize') mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
    if (action === 'fullscreen') mainWindow.setFullScreen(!mainWindow.isFullScreen());
    if (action === 'close') mainWindow.close();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});
