const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');
const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const { startServer } = require('../server/app');

let serverHandle = null;

function isHttpUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function getFilenameFromHeaders(headers, fallbackName) {
  const cd = headers['content-disposition'];
  if (typeof cd === 'string') {
    const match = cd.match(/filename\*?=(?:UTF-8''|")?([^\";]+)"?/i);
    if (match?.[1]) {
      try {
        return decodeURIComponent(match[1]);
      } catch {
        return match[1];
      }
    }
  }
  return fallbackName;
}

function guessFilenameFromUrl(inputUrl, fallbackName) {
  try {
    const u = new URL(inputUrl);
    const base = path.basename(u.pathname);
    return base && base !== '/' ? base : fallbackName;
  } catch {
    return fallbackName;
  }
}

function fetchBytes(url, redirectLeft = 5, maxBytes = 150 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    if (!isHttpUrl(url)) {
      reject(new Error('URL inválida (apenas http/https).'));
      return;
    }

    const requester = url.startsWith('https:') ? https : http;
    const req = requester.request(
      url,
      {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0'
        }
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const location = res.headers.location;

        if (status >= 300 && status < 400 && typeof location === 'string' && redirectLeft > 0) {
          const nextUrl = new URL(location, url).toString();
          res.resume();
          fetchBytes(nextUrl, redirectLeft - 1, maxBytes).then(resolve).catch(reject);
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`Falha ao baixar (${status}).`));
          return;
        }

        const chunks = [];
        let total = 0;

        res.on('data', (chunk) => {
          total += chunk.length;
          if (total > maxBytes) {
            req.destroy(new Error('Arquivo muito grande.'));
            return;
          }
          chunks.push(chunk);
        });

        res.on('end', () => {
          const buffer = Buffer.concat(chunks);
          const contentType = typeof res.headers['content-type'] === 'string' ? res.headers['content-type'] : '';
          const fallbackName = guessFilenameFromUrl(url, 'arquivo');
          const filename = getFilenameFromHeaders(res.headers, fallbackName);
          resolve({
            bytes: buffer,
            contentType,
            filename
          });
        });
      }
    );

    req.on('error', reject);
    req.end();
  });
}

async function createWindow() {
  const userDataDir = app.getPath('userData');
  const dbPath = path.join(userDataDir, 'app.db');
  const staticDir = path.join(__dirname, '..', '..');

  serverHandle = await startServer({
    staticDir,
    dbPath
  });

  const win = new BrowserWindow({
    width: 1100,
    height: 720,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  await win.loadURL(`http://127.0.0.1:${serverHandle.port}/index.html`);
}

app.whenReady().then(() => {
  createWindow();
});

ipcMain.handle('fetch-bytes', async (_event, { url }) => {
  const result = await fetchBytes(url);
  return {
    bytes: Uint8Array.from(result.bytes),
    contentType: result.contentType,
    filename: result.filename
  };
});

ipcMain.handle('save-file', async (_event, payload) => {
  const suggestedName = typeof payload?.suggestedName === 'string' ? payload.suggestedName : 'arquivo';
  const bytes = payload?.bytes;

  if (!bytes || typeof bytes.length !== 'number') {
    throw new Error('Bytes inválidos.');
  }

  const { canceled, filePath } = await dialog.showSaveDialog({
    defaultPath: suggestedName
  });

  if (canceled || !filePath) return null;

  await fs.promises.writeFile(filePath, Buffer.from(bytes));
  return filePath;
});

ipcMain.handle('export-pdf', async (event, payload) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) throw new Error('Janela não encontrada.');

  const suggestedName = typeof payload?.suggestedName === 'string' ? payload.suggestedName : 'relatorio.pdf';
  const { canceled, filePath } = await dialog.showSaveDialog({
    defaultPath: suggestedName,
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  });

  if (canceled || !filePath) return null;

  const pdf = await win.webContents.printToPDF({
    printBackground: true,
    preferCSSPageSize: true
  });

  await fs.promises.writeFile(filePath, pdf);
  return filePath;
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('before-quit', async () => {
  await serverHandle?.close();
});
