const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');

let staticServer = null;

// Mock + análise (preparado para integração futura com APIs externas)
function normalizeText(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

function seedFromString(value) {
  const s = normalizeText(value);
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return function random() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function pickRandom(rng, list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  return list[Math.floor(rng() * list.length)];
}

function pickTopCounts(items, limit = 6) {
  const counts = new Map();
  for (const item of items) {
    const key = String(item ?? '').trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, count]) => ({ label, count }));
}

function computeEngagementRate(profile) {
  const followers = Number(profile.followers) || 0;
  const likes = Number(profile.avgLikes) || 0;
  const comments = Number(profile.avgComments) || 0;
  const shares = Number(profile.avgShares) || 0;
  if (followers <= 0) return 0;
  return (likes + comments + shares) / followers;
}

function loadMockDb() {
  const filePath = path.join(__dirname, 'data', 'mock_profiles.json');
  const raw = fs.readFileSync(filePath, 'utf-8');
  const parsed = JSON.parse(raw);
  const profiles = Array.isArray(parsed?.profiles) ? parsed.profiles : [];
  return { profiles };
}

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();

  switch (ext) {
    case '.html':
      return 'text/html; charset=utf-8';
    case '.js':
      return 'text/javascript; charset=utf-8';
    case '.css':
      return 'text/css; charset=utf-8';
    case '.json':
      return 'application/json; charset=utf-8';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.svg':
      return 'image/svg+xml';
    default:
      return 'application/octet-stream';
  }
}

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

function createStaticServer(rootDir) {
  return http.createServer((req, res) => {
    const requestUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
    const pathname = decodeURIComponent(requestUrl.pathname);
    const relativePath = pathname === '/' ? '/index.html' : pathname;
    const safeRelativePath = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, '');
    const filePath = path.join(rootDir, safeRelativePath);
    const safeRoot = path.resolve(rootDir);
    const resolvedFilePath = path.resolve(filePath);

    if (!resolvedFilePath.startsWith(safeRoot)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    fs.readFile(resolvedFilePath, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }

      res.writeHead(200, { 'Content-Type': getContentType(resolvedFilePath) });
      res.end(data);
    });
  });
}

function createWindow(port) {
  const win = new BrowserWindow({
    width: 800,
    height: 600,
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

  win.loadURL(`http://127.0.0.1:${port}/index.html`);
}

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

ipcMain.handle('analyze-niche', async (_event, payload) => {
  const nicheInput = String(payload?.niche ?? '').trim();
  const platform = String(payload?.platform ?? 'Todas');
  const engagementLevel = String(payload?.engagementLevel ?? 'Todos');

  const niche = nicheInput || 'geral';
  const nicheKey = normalizeText(niche);
  const seed = seedFromString(`${nicheKey}|${platform}|${engagementLevel}`);
  const rng = mulberry32(seed);

  const db = loadMockDb();
  const tokens = nicheKey.split(/\s+/).filter(Boolean);

  const platformFilter = platform !== 'Todas' ? platform : null;

  const byNiche = db.profiles.filter((p) => {
    const niches = Array.isArray(p.niches) ? p.niches.map(normalizeText) : [];
    if (!niches.length) return false;
    if (niches.includes(nicheKey)) return true;
    if (tokens.length >= 2 && tokens.some((t) => niches.includes(t))) return true;
    return false;
  });

  const platformApplied = (byNiche.length ? byNiche : db.profiles).filter((p) => {
    if (!platformFilter) return true;
    return String(p.platform) === platformFilter;
  });

  const enriched = platformApplied.map((p) => {
    const engagementRate = computeEngagementRate(p);
    const noise = (rng() - 0.5) * 0.15;
    const adjustedRate = clamp(engagementRate * (1 + noise), 0.001, 0.4);
    return {
      ...p,
      engagementRate: adjustedRate
    };
  });

  const levelApplied = enriched.filter((p) => {
    if (engagementLevel === 'Todos') return true;
    if (engagementLevel === 'Alto') return p.engagementRate >= 0.03;
    if (engagementLevel === 'Muito alto') return p.engagementRate >= 0.06;
    return true;
  });

  const selected = (levelApplied.length ? levelApplied : enriched)
    .sort((a, b) => b.engagementRate - a.engagementRate)
    .slice(0, 8);

  const allThemes = selected.flatMap((p) => Array.isArray(p.themes) ? p.themes : []);
  const allFormats = selected.flatMap((p) => Array.isArray(p.formats) ? p.formats : []);
  const allVisuals = selected.flatMap((p) => Array.isArray(p.visualPatterns) ? p.visualPatterns : []);
  const allTitles = selected.flatMap((p) => Array.isArray(p.titlePatterns) ? p.titlePatterns : []);

  const topThemes = pickTopCounts(allThemes, 8);
  const topFormats = pickTopCounts(allFormats, 6);
  const topVisuals = pickTopCounts(allVisuals, 6);
  const topTitlePatterns = pickTopCounts(allTitles, 6);

  const avgFollowers = Math.round(selected.reduce((acc, p) => acc + (Number(p.followers) || 0), 0) / Math.max(1, selected.length));
  const avgFreq = selected.reduce((acc, p) => acc + (Number(p.postingFrequencyPerWeek) || 0), 0) / Math.max(1, selected.length);
  const avgEngagementRate = selected.reduce((acc, p) => acc + (Number(p.engagementRate) || 0), 0) / Math.max(1, selected.length);

  const freqRecommendation =
    platformFilter === 'TikTok'
      ? { min: 7, max: 14 }
      : platformFilter === 'Instagram'
        ? { min: 4, max: 7 }
        : platformFilter === 'YouTube'
          ? { min: 2, max: 4 }
          : { min: Math.max(3, Math.round(avgFreq - 1)), max: Math.round(avgFreq + 1) };

  const insights = {
    commonTraits: [
      'Gancho forte no início (primeiros segundos/linhas).',
      'Consistência de temas e repetição de formatos vencedores.',
      'CTA claro para comentário/compartilhamento.',
      'Identidade visual reconhecível e padrão de linguagem.',
      'Conteúdo focado em resolver um problema específico.'
    ],
    bestFormats: topFormats,
    idealFrequencyPerWeek: freqRecommendation,
    titleHooks: topTitlePatterns,
    visualPatterns: topVisuals,
    opportunities: [
      'Criar séries (parte 1/2/3) para aumentar retenção e retorno.',
      'Usar conteúdo “salvável/compartilhável” (checklists, listas, templates).',
      'Responder comentários com novo conteúdo e fixar comentários com CTA.',
      'Reaproveitar o mesmo assunto em formatos diferentes (short, carrossel, thread, vídeo longo).'
    ]
  };

  const improvements = [
    { id: 'bio', label: 'Melhorar bio (clareza de promessa + prova social + CTA)' },
    { id: 'photo', label: 'Ajustar foto de perfil (contraste, legibilidade e consistência)' },
    { id: 'visual', label: 'Criar identidade visual (paleta + tipografia + padrão de capas)' },
    { id: 'freq', label: 'Postar com mais frequência de forma sustentável' },
    { id: 'cta', label: 'Usar chamadas mais fortes (gancho + benefício + curiosidade)' },
    { id: 'short', label: 'Criar conteúdos curtos e compartilháveis (listas, dicas rápidas)' },
    { id: 'thumb', label: 'Usar thumbnails mais chamativas (texto grande + contraste)' },
    { id: 'trends', label: 'Explorar trends do nicho sem perder identidade' },
    { id: 'themes', label: 'Melhorar consistência de temas (pilares + séries)' },
    { id: 'interaction', label: 'Incentivar comentários e interação (perguntas, enquetes)' }
  ];

  const actionPlan = {
    today: [
      'Definir 3 pilares do nicho e um posicionamento em 1 frase.',
      'Revisar bio e foto de perfil para clareza e confiança.',
      'Escolher 1 formato campeão e publicar 1 peça com CTA de comentário.'
    ],
    week: [
      'Montar calendário simples (3–5 ideias por pilar).',
      'Criar 3 variações de thumbnail/capa e padronizar identidade.',
      'Publicar uma série curta (3 partes) e medir retenção/compartilhamentos.'
    ],
    month: [
      'Refinar os formatos vencedores com base nos dados (CTR, retenção, salvamentos).',
      'Testar 2 colaborações com perfis do mesmo nicho.',
      'Organizar playlists/destaques e criar iscas (templates/checklists) para conversão.'
    ]
  };

  const scores = {
    content: clamp(Math.round(60 + rng() * 35), 0, 100),
    frequency: clamp(Math.round(55 + rng() * 40), 0, 100),
    engagement: clamp(Math.round(50 + avgEngagementRate * 800 + rng() * 15), 0, 100),
    branding: clamp(Math.round(50 + rng() * 40), 0, 100),
    authority: clamp(Math.round(45 + rng() * 45), 0, 100)
  };

  const formatPerformance = topFormats.map((f) => ({
    label: f.label,
    score: clamp(Math.round(55 + rng() * 40 + f.count * 4), 0, 100)
  }));

  return {
    meta: {
      niche,
      platform,
      engagementLevel,
      averageFollowers: avgFollowers,
      averageFrequencyPerWeek: Math.round(avgFreq * 10) / 10,
      averageEngagementRate: Math.round(avgEngagementRate * 1000) / 10
    },
    profiles: selected,
    insights,
    improvements,
    actionPlan,
    scores,
    charts: {
      topThemes,
      formatPerformance
    }
  };
});

app.whenReady().then(() => {
  staticServer = createStaticServer(__dirname);
  staticServer.listen(0, '127.0.0.1', () => {
    const address = staticServer.address();
    const port = typeof address === 'object' && address ? address.port : null;

    if (port == null) {
      throw new Error('Falha ao inicializar servidor local.');
    }

    createWindow(port);
  });
});

app.on('before-quit', () => {
  staticServer?.close();
});

app.on('window-all-closed', () => {
  app.quit();
});
