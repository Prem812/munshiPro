const { app, BrowserWindow, shell } = require('electron');
const path = require('path');

async function createWindow() {
  // 🔥 FIX: electron-is-dev ko dynamic import ke saath load karein
  const isDev = (await import('electron-is-dev')).default;

  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      // Pages load remote scripts (Razorpay, QR), so they must not get Node access
      nodeIntegration: false,
      contextIsolation: true,
    },
    icon: path.join(__dirname, 'dist', 'icon-512.png')
  });

  // Links to WhatsApp or the GST portal open in the normal browser, never inside the app window
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });

  win.loadURL(
    isDev 
      ? 'http://localhost:5173' 
      : `file://${path.join(__dirname, 'dist', 'index.html')}`
  );
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});