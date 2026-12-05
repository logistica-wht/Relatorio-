// Janela do aplicativo instalado no Windows.
const { app, BrowserWindow, Menu, ipcMain, shell } = require('electron');
const path = require('path');

function abrir() {
  const janela = new BrowserWindow({
    width: 1200, height: 850, minWidth: 700, minHeight: 500,
    icon: path.join(__dirname, '..', 'icons', 'icon-512.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  janela.loadFile(path.join(__dirname, '..', 'index.html'));
  // o aplicativo não navega para fora nem abre outras janelas
  janela.webContents.on('will-navigate', (e, url) => { if (url !== janela.webContents.getURL()) e.preventDefault(); });
  janela.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
}

// no Windows, depois de uma caixa de confirmação o teclado pode "travar": devolve o foco à janela
ipcMain.on('refocar', e => { const j = BrowserWindow.fromWebContents(e.sender); if (j) { j.blur(); j.focus(); } });

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { const j = BrowserWindow.getAllWindows()[0]; if (j) { if (j.isMinimized()) j.restore(); j.focus(); } });
  app.whenReady().then(() => { Menu.setApplicationMenu(null); abrir(); });
  app.on('window-all-closed', () => app.quit());
}
