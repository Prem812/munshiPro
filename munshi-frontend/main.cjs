const { app, BrowserWindow } = require('electron');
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