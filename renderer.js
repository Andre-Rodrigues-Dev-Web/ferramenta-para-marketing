function assertApi() {
  if (!window.api?.fetchBytes || !window.api?.saveFile) {
    throw new Error('API do app não disponível.');
  }
  return window.api;
}

function assertAnalyzerApi() {
  if (!window.api?.exportPdf) {
    throw new Error('API de exportação não disponível.');
  }
  return window.api;
}

async function apiGetJson(urlPath) {
  const res = await fetch(urlPath, { method: 'GET', headers: { Accept: 'application/json' } });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const msg = typeof data?.error === 'string' ? data.error : `Erro HTTP ${res.status}`;
    throw new Error(msg);
  }
  return res.json();
}

async function apiPostJson(urlPath, payload) {
  const res = await fetch(urlPath, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload ?? {})
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const msg = typeof data?.error === 'string' ? data.error : `Erro HTTP ${res.status}`;
    throw new Error(msg);
  }
  return res.json();
}

function normalizeUrl(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

function storageGetJson(key, fallbackValue) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallbackValue;
    return JSON.parse(raw);
  } catch {
    return fallbackValue;
  }
}

function storageSetJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
  }
}

function applyTheme(theme) {
  document.body.classList.toggle('theme-dark', theme === 'dark');
}

function initTheme() {
  const theme = storageGetJson('theme_v1', 'light');
  applyTheme(theme);
}

function formatCompactNumber(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '-';
  return new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

function formatPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '-';
  return `${(n * 100).toFixed(1)}%`;
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function extractYouTubeVideoId(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) return raw;

  const normalized = normalizeUrl(raw);
  if (!normalized) return null;

  try {
    const u = new URL(normalized);
    const host = u.hostname.toLowerCase();
    const isYouTube =
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtu.be' ||
      host.endsWith('.youtu.be');

    if (!isYouTube) return null;

    if (host.includes('youtu.be')) {
      const id = u.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }

    const v = u.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;

    const parts = u.pathname.split('/').filter(Boolean);
    const idx = parts.findIndex((p) => p === 'shorts' || p === 'embed' || p === 'live');
    if (idx >= 0 && parts[idx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[idx + 1])) return parts[idx + 1];

    return null;
  } catch {
    return null;
  }
}

function buildYouTubeEmbedUrl(videoId) {
  const origin = window.location.origin;
  const params = new URLSearchParams({
    modestbranding: '1',
    rel: '0',
    origin
  });
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}

function buildYouTubeThumbUrls(videoId) {
  const base = `https://i.ytimg.com/vi/${videoId}`;
  return {
    maxres: `${base}/maxresdefault.jpg`,
    hq: `${base}/hqdefault.jpg`,
    mq: `${base}/mqdefault.jpg`
  };
}

function bytesToHuman(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n)) return '-';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = n;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

function baseName(filename) {
  const value = String(filename ?? '');
  const dot = value.lastIndexOf('.');
  if (dot <= 0) return value || 'arquivo';
  return value.slice(0, dot) || 'arquivo';
}

function extName(filename) {
  const value = String(filename ?? '');
  const dot = value.lastIndexOf('.');
  if (dot <= 0) return '';
  return value.slice(dot).toLowerCase();
}

function guessTypeFromName(filename) {
  const ext = extName(filename);
  if (['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext)) return 'image';
  if (['.mp4', '.mov', '.webm', '.mkv'].includes(ext)) return 'video';
  return null;
}

function createPageRoot() {
  const root = document.getElementById('page-root');
  if (!root) throw new Error('page-root não encontrado');
  return root;
}

function setTitle(text) {
  const el = document.getElementById('page-title');
  if (el) el.textContent = text;
}

function setActiveNav(route) {
  const items = Array.from(document.querySelectorAll('.nav-item'));
  for (const item of items) {
    const isActive = item.getAttribute('data-route') === route;
    item.classList.toggle('is-active', isActive);
  }
}

function clearNode(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue;
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child == null) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function createStatus() {
  return el('div', { className: 'status hidden', id: 'status' });
}

function showStatus(statusEl, message) {
  statusEl.textContent = String(message ?? '');
  statusEl.classList.toggle('hidden', !message);
}

function createDownloaderPage({ platformName, presets }) {
  const root = createPageRoot();
  clearNode(root);

  const statusEl = createStatus();

  let lastAsset = null;
  let previewUrl = null;

  function clearPreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    lastAsset = null;
  }

  function createPresetOptions() {
    const select = el('select', { id: 'preset' });
    for (const p of presets) {
      const label = p.width && p.height ? `${p.label} (${p.width}x${p.height})` : p.label;
      const opt = el('option', { value: p.id, text: label });
      select.appendChild(opt);
    }
    return select;
  }

  const postRow = el('div', { className: 'row' }, [
    el('div', { className: 'field' }, [
      el('label', { for: 'post-url', text: `Link do post (${platformName})` }),
      el('input', { id: 'post-url', type: 'url', placeholder: `Cole o link do post do ${platformName}` })
    ]),
    el('div', { className: 'actions' }, [
      el('button', { className: 'btn secondary', id: 'open-post', type: 'button', text: 'Abrir no navegador' })
    ])
  ]);

  const directRow = el('div', { className: 'row' }, [
    el('div', { className: 'field' }, [
      el('label', { for: 'direct-url', text: 'URL direta do arquivo (jpg/png/webp/mp4)' }),
      el('input', { id: 'direct-url', type: 'url', placeholder: 'https://.../arquivo.jpg ou https://.../video.mp4' })
    ]),
    el('div', { className: 'actions' }, [
      el('button', { className: 'btn', id: 'analyze', type: 'button', text: 'Analisar' }),
      el('button', { className: 'btn secondary', id: 'download-original', type: 'button', text: 'Baixar original' })
    ])
  ]);

  const optimizeRow = el('div', { className: 'row' }, [
    el('div', { className: 'field' }, [
      el('label', { for: 'preset', text: 'Tamanho alvo' }),
      createPresetOptions()
    ]),
    el('div', { className: 'actions' }, [
      el('button', { className: 'btn', id: 'download-optimized', type: 'button', text: 'Baixar otimizada (imagem)' })
    ])
  ]);

  const formatRow = el('div', { className: 'row' }, [
    el('div', { className: 'field' }, [
      el('label', { for: 'format', text: 'Formato (imagem)' }),
      el('select', { id: 'format' }, [
        el('option', { value: 'image/jpeg', text: 'JPEG' }),
        el('option', { value: 'image/webp', text: 'WebP' }),
        el('option', { value: 'image/png', text: 'PNG' })
      ])
    ]),
    el('div', { className: 'field' }, [
      el('label', { for: 'quality', text: 'Qualidade (JPEG/WebP)' }),
      el('input', { id: 'quality', type: 'number', min: '0.4', max: '1', step: '0.05', value: '0.85' })
    ])
  ]);

  const metaBox = el('div', { className: 'card' }, [
    el('div', { className: 'muted', id: 'meta', text: 'Cole uma URL direta e clique em Analisar.' }),
    statusEl
  ]);

  const preview = el('div', { className: 'card' }, [
    el('div', { className: 'preview' }, [
      el('div', { className: 'box' }, [
        el('div', { className: 'muted', text: 'Prévia' }),
        el('div', { id: 'preview-area' })
      ]),
      el('div', { className: 'box' }, [
        el('div', { className: 'muted', text: 'Dica' }),
        el(
          'div',
          {
            className: 'muted',
            text:
              'Este app baixa/otimiza quando você informa a URL direta do arquivo. Para links de post (TikTok/Instagram/Facebook), use as APIs oficiais ou exporte conteúdo que você tem direito de baixar.'
          },
          []
        )
      ])
    ])
  ]);

  const card = el('div', { className: 'card' }, [
    el('div', { className: 'muted', text: `Baixe e otimize imagens/vídeos do ${platformName} usando URL direta do arquivo.` }),
    el('div', { className: 'spacer spacer-12' }),
    postRow,
    el('div', { className: 'spacer spacer-12' }),
    directRow,
    el('div', { className: 'spacer spacer-12' }),
    optimizeRow,
    el('div', { className: 'spacer spacer-12' }),
    formatRow
  ]);

  root.appendChild(card);
  root.appendChild(metaBox);
  root.appendChild(preview);

  const postInput = document.getElementById('post-url');
  const directInput = document.getElementById('direct-url');
  const metaEl = document.getElementById('meta');
  const previewArea = document.getElementById('preview-area');
  const presetEl = document.getElementById('preset');
  const formatEl = document.getElementById('format');
  const qualityEl = document.getElementById('quality');

  function renderPreview(asset) {
    if (!previewArea) return;
    clearPreview();
    clearNode(previewArea);

    previewUrl = URL.createObjectURL(new Blob([asset.bytes], { type: asset.contentType || 'application/octet-stream' }));
    lastAsset = asset;

    const kind = asset.kind;
    if (kind === 'image') {
      const img = el('img', { src: previewUrl, alt: 'Prévia da imagem' });
      previewArea.appendChild(img);
    } else if (kind === 'video') {
      const video = el('video', { src: previewUrl, controls: 'true' });
      previewArea.appendChild(video);
    } else {
      previewArea.appendChild(el('div', { className: 'muted', text: 'Prévia indisponível.' }));
    }
  }

  async function analyzeDirect() {
    showStatus(statusEl, '');
    const directUrl = normalizeUrl(directInput?.value);
    if (!directUrl) {
      showStatus(statusEl, 'URL direta inválida.');
      return;
    }

    metaEl.textContent = 'Baixando para analisar...';
    clearPreview();

    try {
      const api = assertApi();
      const result = await api.fetchBytes(directUrl);
      const bytes = result.bytes;
      const contentType = String(result.contentType ?? '');
      const filename = String(result.filename ?? 'arquivo');
      const inferred = contentType.startsWith('image/')
        ? 'image'
        : contentType.startsWith('video/')
          ? 'video'
          : guessTypeFromName(filename);

      const asset = { url: directUrl, bytes, contentType, filename, kind: inferred };

      if (asset.kind === 'image') {
        const bitmap = await createImageBitmap(new Blob([asset.bytes], { type: asset.contentType || 'image/*' }));
        asset.width = bitmap.width;
        asset.height = bitmap.height;
        bitmap.close?.();
      } else if (asset.kind === 'video') {
        const blobUrl = URL.createObjectURL(new Blob([asset.bytes], { type: asset.contentType || 'video/*' }));
        const video = document.createElement('video');
        await new Promise((resolve, reject) => {
          video.preload = 'metadata';
          video.src = blobUrl;
          video.onloadedmetadata = () => resolve();
          video.onerror = () => reject(new Error('Falha ao ler metadados do vídeo.'));
        });
        asset.width = video.videoWidth || null;
        asset.height = video.videoHeight || null;
        asset.duration = video.duration || null;
        URL.revokeObjectURL(blobUrl);
      }

      const infoParts = [
        `Arquivo: ${asset.filename}`,
        contentType ? `Tipo: ${contentType}` : null,
        `Tamanho: ${bytesToHuman(asset.bytes.length)}`
      ].filter(Boolean);

      if (asset.width && asset.height) infoParts.push(`Dimensões: ${asset.width}x${asset.height}`);
      if (asset.kind === 'video' && asset.duration) infoParts.push(`Duração: ${asset.duration.toFixed(1)}s`);

      metaEl.textContent = infoParts.join(' • ');
      renderPreview(asset);
      showStatus(statusEl, '');
    } catch (err) {
      metaEl.textContent = 'Falha ao analisar.';
      showStatus(statusEl, err?.message || 'Erro inesperado.');
      clearPreview();
    }
  }

  async function downloadOriginal() {
    showStatus(statusEl, '');
    const directUrl = normalizeUrl(directInput?.value);
    if (!directUrl) {
      showStatus(statusEl, 'URL direta inválida.');
      return;
    }

    try {
      const api = assertApi();
      const result = await api.fetchBytes(directUrl);
      const filename = String(result.filename ?? 'arquivo');
      await api.saveFile({ suggestedName: filename, bytes: result.bytes });
      showStatus(statusEl, 'Salvo.');
    } catch (err) {
      showStatus(statusEl, err?.message || 'Erro ao baixar.');
    }
  }

  async function optimizeAndDownloadImage() {
    showStatus(statusEl, '');

    const directUrl = normalizeUrl(directInput?.value);
    if (!directUrl) {
      showStatus(statusEl, 'URL direta inválida.');
      return;
    }

    try {
      const api = assertApi();
      const result = await api.fetchBytes(directUrl);
      const filename = String(result.filename ?? 'imagem');
      const contentType = String(result.contentType ?? '');
      const isImage = contentType.startsWith('image/') || guessTypeFromName(filename) === 'image';
      if (!isImage) {
        showStatus(statusEl, 'A URL não parece ser de uma imagem.');
        return;
      }

      const presetId = String(presetEl?.value ?? 'original');
      const preset = presets.find((p) => p.id === presetId) ?? presets[0];
      const outType = String(formatEl?.value ?? 'image/jpeg');
      const quality = Math.min(1, Math.max(0.4, Number(qualityEl?.value ?? 0.85)));

      const inputBlob = new Blob([result.bytes], { type: contentType || 'image/*' });
      const bitmap = await createImageBitmap(inputBlob);

      const targetW = preset.width || bitmap.width;
      const targetH = preset.height || bitmap.height;

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas indisponível.');

      const isOpaque = outType === 'image/jpeg';
      if (isOpaque) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
      }

      const scale = Math.min(targetW / bitmap.width, targetH / bitmap.height);
      const drawW = Math.round(bitmap.width * scale);
      const drawH = Math.round(bitmap.height * scale);
      const dx = Math.round((targetW - drawW) / 2);
      const dy = Math.round((targetH - drawH) / 2);

      ctx.drawImage(bitmap, dx, dy, drawW, drawH);
      bitmap.close?.();

      const blob = await new Promise((resolve, reject) => {
        const q = outType === 'image/png' ? undefined : quality;
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar imagem.'))), outType, q);
      });

      const outBytes = new Uint8Array(await blob.arrayBuffer());

      const outExt = outType === 'image/webp' ? '.webp' : outType === 'image/png' ? '.png' : '.jpg';
      const outName = `${baseName(filename)}_${targetW}x${targetH}${outExt}`;

      await api.saveFile({ suggestedName: outName, bytes: outBytes });
      showStatus(statusEl, 'Salvo.');
    } catch (err) {
      showStatus(statusEl, err?.message || 'Erro ao otimizar.');
    }
  }

  document.getElementById('open-post')?.addEventListener('click', () => {
    const postUrl = normalizeUrl(postInput?.value);
    if (!postUrl) {
      showStatus(statusEl, 'Link do post inválido.');
      return;
    }
    window.open(postUrl, '_blank', 'noopener,noreferrer');
  });

  document.getElementById('analyze')?.addEventListener('click', () => {
    analyzeDirect();
  });

  document.getElementById('download-original')?.addEventListener('click', () => {
    downloadOriginal();
  });

  document.getElementById('download-optimized')?.addEventListener('click', () => {
    optimizeAndDownloadImage();
  });
}

function renderYouTubeTools() {
  const root = createPageRoot();
  clearNode(root);

  const statusEl = createStatus();
  const savedState = storageGetJson('yt_tools_state_v1', {});

  const card = el('div', { className: 'card' }, [
    el('div', { className: 'muted', text: 'Cole a URL do vídeo para ver thumbnails e prévia do player.' }),
    el('div', { className: 'spacer spacer-12' }),
    el('div', { className: 'row' }, [
      el('div', { className: 'field' }, [
        el('label', { for: 'yt-url', text: 'Link do vídeo (YouTube)' }),
        el('input', { id: 'yt-url', type: 'url', placeholder: 'https://www.youtube.com/watch?v=...', value: savedState.videoUrl || '' })
      ]),
      el('div', { className: 'actions' }, [
        el('button', { className: 'btn', id: 'yt-preview', type: 'button', text: 'Carregar' }),
        el('button', { className: 'btn secondary', id: 'yt-open', type: 'button', text: 'Abrir no navegador' }),
        el('button', { className: 'btn secondary', id: 'yt-studio', type: 'button', text: 'Abrir Studio' })
      ])
    ]),
    statusEl
  ]);

  const thumbsCard = el('div', { className: 'card' }, [
    el('div', { className: 'muted', id: 'yt-meta', text: 'Aguardando link do vídeo.' }),
    el('div', { className: 'spacer spacer-12' }),
    el('div', { className: 'thumbs', id: 'yt-thumbs' })
  ]);

  const playerCard = el('div', { className: 'card' }, [
    el('div', { className: 'muted', text: 'Player' }),
    el('div', { className: 'spacer spacer-12' }),
    el('iframe', { className: 'embed', id: 'yt-embed', src: 'about:blank', allowfullscreen: 'true' })
  ]);

  const checklistItems = [
    { id: 'hook', label: 'Gancho forte nos 5–15s iniciais' },
    { id: 'title', label: 'Título claro e com palavra-chave' },
    { id: 'thumb', label: 'Thumbnail 1280x720, legível no mobile' },
    { id: 'desc', label: 'Descrição com CTA + links + capítulos (quando fizer sentido)' },
    { id: 'chapters', label: 'Capítulos/timestamps (conteúdo longo)' },
    { id: 'end', label: 'Tela final e cards configurados' },
    { id: 'pinned', label: 'Comentário fixado com CTA' },
    { id: 'shorts', label: 'Shorts/recorte com link para o vídeo' }
  ];

  const checklistState = storageGetJson('yt_checklist_v1', {});
  const checklistCard = el('div', { className: 'card' }, [
    el('div', { className: 'muted', text: 'Checklist de engajamento (legítimo)' }),
    el('div', { className: 'spacer spacer-12' }),
    el('div', { className: 'checklist', id: 'yt-checklist' }),
    el('div', { className: 'spacer spacer-12' }),
    el('div', { className: 'actions' }, [
      el('button', { className: 'btn secondary', id: 'yt-checklist-reset', type: 'button', text: 'Resetar' })
    ]),
    el('div', { className: 'muted', id: 'yt-checklist-score', text: '' })
  ]);

  const generatorCard = el('div', { className: 'card' }, [
    el('div', { className: 'muted', text: 'Gerador (título/descrição/tags) baseado em template' }),
    el('div', { className: 'spacer spacer-12' }),
    el('div', { className: 'row' }, [
      el('div', { className: 'field' }, [
        el('label', { for: 'yt-topic', text: 'Tema' }),
        el('input', { id: 'yt-topic', type: 'text', placeholder: 'Ex.: Como editar vídeos no CapCut', value: savedState.topic || '' })
      ]),
      el('div', { className: 'field' }, [
        el('label', { for: 'yt-keywords', text: 'Palavras-chave (separadas por vírgula)' }),
        el('input', { id: 'yt-keywords', type: 'text', placeholder: 'capcut, edição, reels, tutorial', value: savedState.keywords || '' })
      ])
    ]),
    el('div', { className: 'spacer spacer-12' }),
    el('div', { className: 'row' }, [
      el('div', { className: 'field' }, [
        el('label', { for: 'yt-cta', text: 'CTA' }),
        el('input', { id: 'yt-cta', type: 'text', placeholder: 'Inscreva-se para mais dicas', value: savedState.cta || '' })
      ]),
      el('div', { className: 'field' }, [
        el('label', { for: 'yt-links', text: 'Links (um por linha)' }),
        el('textarea', { id: 'yt-links', className: 'textarea', rows: '3', placeholder: 'https://seusite.com\nhttps://instagram.com/...' }, [])
      ])
    ]),
    el('div', { className: 'spacer spacer-12' }),
    el('div', { className: 'actions' }, [
      el('button', { className: 'btn', id: 'yt-generate', type: 'button', text: 'Gerar' }),
      el('button', { className: 'btn secondary', id: 'yt-copy', type: 'button', text: 'Copiar' })
    ]),
    el('div', { className: 'spacer spacer-12' }),
    el('textarea', { id: 'yt-output', className: 'textarea code', rows: '12', readonly: 'true' })
  ]);

  const thumbCheckCard = el('div', { className: 'card' }, [
    el('div', { className: 'muted', text: 'Validador de thumbnail (arquivo local)' }),
    el('div', { className: 'spacer spacer-12' }),
    el('div', { className: 'row' }, [
      el('div', { className: 'field' }, [
        el('label', { for: 'yt-thumb-file', text: 'Escolher imagem' }),
        el('input', { id: 'yt-thumb-file', type: 'file', accept: 'image/*' })
      ]),
      el('div', { className: 'actions' }, [
        el('button', { className: 'btn secondary', id: 'yt-thumb-export', type: 'button', text: 'Exportar 1280x720 (JPEG)' })
      ])
    ]),
    el('div', { className: 'spacer spacer-12' }),
    el('div', { className: 'thumbs' }, [
      el('div', { className: 'thumb' }, [
        el('div', { className: 'thumb-title', text: 'Prévia' }),
        el('div', { id: 'yt-thumb-preview' })
      ]),
      el('div', { className: 'thumb' }, [
        el('div', { className: 'thumb-title', text: 'Status' }),
        el('div', { className: 'muted', id: 'yt-thumb-status', text: 'Selecione uma imagem.' })
      ])
    ])
  ]);

  const policyCard = el('div', { className: 'card' }, [
    el('div', { className: 'muted', text: 'Não consigo ajudar a gerar visualizações artificiais/automatizadas. Posso ajudar com prévias, assets e melhorias legítimas de engajamento.' })
  ]);

  root.appendChild(card);
  root.appendChild(thumbsCard);
  root.appendChild(playerCard);
  root.appendChild(checklistCard);
  root.appendChild(generatorCard);
  root.appendChild(thumbCheckCard);
  root.appendChild(policyCard);

  const urlInput = document.getElementById('yt-url');
  const metaEl = document.getElementById('yt-meta');
  const thumbsEl = document.getElementById('yt-thumbs');
  const embedEl = document.getElementById('yt-embed');
  const checklistEl = document.getElementById('yt-checklist');
  const checklistScoreEl = document.getElementById('yt-checklist-score');

  const topicEl = document.getElementById('yt-topic');
  const keywordsEl = document.getElementById('yt-keywords');
  const ctaEl = document.getElementById('yt-cta');
  const linksEl = document.getElementById('yt-links');
  const outputEl = document.getElementById('yt-output');

  const thumbFileEl = document.getElementById('yt-thumb-file');
  const thumbPreviewEl = document.getElementById('yt-thumb-preview');
  const thumbStatusEl = document.getElementById('yt-thumb-status');
  let thumbObjectUrl = null;
  let thumbFileBytes = null;
  let thumbFileName = null;

  function setStatus(message) {
    showStatus(statusEl, message);
  }

  function clearThumbs() {
    if (thumbsEl) clearNode(thumbsEl);
  }

  function createThumbBox(label, url) {
    const img = document.createElement('img');
    img.alt = label;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.src = url;

    const downloadBtn = el('button', { className: 'btn secondary', type: 'button', text: 'Baixar' });
    downloadBtn.addEventListener('click', async () => {
      try {
        const api = assertApi();
        const result = await api.fetchBytes(url);
        const suggestedName = String(result.filename ?? `${label}.jpg`);
        await api.saveFile({ suggestedName, bytes: result.bytes });
        setStatus('Thumbnail salva.');
      } catch (err) {
        setStatus(err?.message || 'Erro ao baixar thumbnail.');
      }
    });

    const openBtn = el('button', { className: 'btn secondary', type: 'button', text: 'Abrir' });
    openBtn.addEventListener('click', () => {
      window.open(url, '_blank', 'noopener,noreferrer');
    });

    const actions = el('div', { className: 'actions' }, [downloadBtn, openBtn]);

    return el('div', { className: 'thumb' }, [el('div', { className: 'thumb-title', text: label }), img, el('div', { className: 'spacer spacer-12' }), actions]);
  }

  function applyVideo(videoId) {
    setStatus('');
    clearThumbs();

    if (!videoId) {
      metaEl.textContent = 'Link inválido.';
      embedEl.setAttribute('src', 'about:blank');
      return;
    }

    const thumbUrls = buildYouTubeThumbUrls(videoId);
    metaEl.textContent = `Video ID: ${videoId}`;
    embedEl.setAttribute('src', buildYouTubeEmbedUrl(videoId));
    embedEl.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
    embedEl.setAttribute('referrerpolicy', 'origin');

    const maxBox = createThumbBox('MaxRes', thumbUrls.maxres);
    const hqBox = createThumbBox('HQ', thumbUrls.hq);

    const maxImg = maxBox.querySelector('img');
    if (maxImg) {
      maxImg.addEventListener('error', () => {
        maxImg.src = thumbUrls.hq;
      });
    }

    thumbsEl.appendChild(maxBox);
    thumbsEl.appendChild(hqBox);
  }

  function persistState() {
    storageSetJson('yt_tools_state_v1', {
      videoUrl: urlInput?.value ?? '',
      topic: topicEl?.value ?? '',
      keywords: keywordsEl?.value ?? '',
      cta: ctaEl?.value ?? ''
    });
  }

  function renderChecklist() {
    if (!checklistEl) return;
    clearNode(checklistEl);

    for (const item of checklistItems) {
      const checked = Boolean(checklistState[item.id]);
      const input = el('input', { type: 'checkbox', id: `chk-${item.id}` });
      input.checked = checked;
      input.addEventListener('change', () => {
        checklistState[item.id] = input.checked;
        storageSetJson('yt_checklist_v1', checklistState);
        renderChecklistScore();
      });

      const label = el('label', { for: `chk-${item.id}`, text: item.label });
      const row = el('div', { className: 'check-item' }, [input, label]);
      checklistEl.appendChild(row);
    }

    renderChecklistScore();
  }

  function renderChecklistScore() {
    if (!checklistScoreEl) return;
    const total = checklistItems.length;
    const done = checklistItems.filter((i) => checklistState[i.id]).length;
    checklistScoreEl.textContent = `Progresso: ${done}/${total}`;
  }

  function splitKeywords(value) {
    return String(value ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);
  }

  function generateTemplates() {
    const topic = String(topicEl?.value ?? '').trim();
    const keywords = splitKeywords(keywordsEl?.value);
    const main = keywords[0] || topic || 'seu tema';
    const secondary = keywords[1] || '';
    const year = new Date().getFullYear();
    const cta = String(ctaEl?.value ?? '').trim() || 'Inscreva-se e ative o sininho.';
    const links = String(linksEl?.value ?? '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 10);

    const titles = [
      `${main}: guia direto ao ponto (${year})`,
      `Como ${main} sem complicação${secondary ? ` | ${secondary}` : ''}`,
      `${main} (passo a passo) + erros que você deve evitar`
    ];

    const hashtags = keywords.slice(0, 3).map((k) => `#${k.replace(/\s+/g, '')}`);
    const tagLine = keywords.join(', ');

    const descriptionLines = [
      topic ? `Tema: ${topic}` : null,
      '',
      'Resumo:',
      `- ${titles[0]}`,
      '',
      'Links:',
      ...links.map((l) => `- ${l}`),
      '',
      'Capítulos (edite):',
      '00:00 Introdução',
      '00:30 Parte 1',
      '02:00 Parte 2',
      '05:00 Conclusão',
      '',
      `CTA: ${cta}`,
      '',
      hashtags.length ? hashtags.join(' ') : null
    ].filter((l) => l != null);

    const out = [
      'Títulos sugeridos:',
      ...titles.map((t, i) => `${i + 1}. ${t}`),
      '',
      'Descrição (template):',
      ...descriptionLines,
      '',
      'Tags:',
      tagLine || '-'
    ].join('\n');

    outputEl.value = out;
    persistState();
  }

  async function copyOutput() {
    try {
      await navigator.clipboard.writeText(String(outputEl?.value ?? ''));
      setStatus('Copiado.');
    } catch {
      setStatus('Não foi possível copiar automaticamente.');
    }
  }

  function clearThumbFilePreview() {
    if (thumbObjectUrl) URL.revokeObjectURL(thumbObjectUrl);
    thumbObjectUrl = null;
    thumbFileBytes = null;
    thumbFileName = null;
    if (thumbPreviewEl) clearNode(thumbPreviewEl);
    if (thumbStatusEl) thumbStatusEl.textContent = 'Selecione uma imagem.';
  }

  async function handleThumbFile(file) {
    clearThumbFilePreview();
    if (!file) return;

    thumbFileName = file.name || 'thumbnail';
    thumbFileBytes = new Uint8Array(await file.arrayBuffer());
    thumbObjectUrl = URL.createObjectURL(file);
    const img = el('img', { src: thumbObjectUrl, alt: 'Thumbnail escolhida' });
    thumbPreviewEl.appendChild(img);

    try {
      const bitmap = await createImageBitmap(file);
      const w = bitmap.width;
      const h = bitmap.height;
      const aspect = w / h;
      const size = bytesToHuman(file.size);
      bitmap.close?.();

      const is169 = Math.abs(aspect - 16 / 9) < 0.02;
      const is1280x720 = w === 1280 && h === 720;
      const under2mb = file.size <= 2 * 1024 * 1024;

      const parts = [
        `Dimensões: ${w}x${h}`,
        `Proporção: ${aspect.toFixed(3)}${is169 ? ' (≈16:9)' : ''}`,
        `Tamanho: ${size}${under2mb ? ' (OK ≤ 2MB)' : ' (acima de 2MB)'}`
      ];

      thumbStatusEl.textContent = `${parts.join(' • ')}${is1280x720 ? ' • 1280x720 OK' : ''}`;
    } catch (err) {
      thumbStatusEl.textContent = err?.message || 'Falha ao ler a imagem.';
    }
  }

  async function exportThumb1280() {
    if (!thumbFileBytes) {
      setStatus('Selecione uma imagem primeiro.');
      return;
    }

    try {
      const api = assertApi();
      const blob = new Blob([thumbFileBytes], { type: 'image/*' });
      const bitmap = await createImageBitmap(blob);
      const targetW = 1280;
      const targetH = 720;

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas indisponível.');

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, targetW, targetH);

      const scale = Math.min(targetW / bitmap.width, targetH / bitmap.height);
      const drawW = Math.round(bitmap.width * scale);
      const drawH = Math.round(bitmap.height * scale);
      const dx = Math.round((targetW - drawW) / 2);
      const dy = Math.round((targetH - drawH) / 2);
      ctx.drawImage(bitmap, dx, dy, drawW, drawH);
      bitmap.close?.();

      const outBlob = await new Promise((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar JPEG.'))), 'image/jpeg', 0.9);
      });

      const outBytes = new Uint8Array(await outBlob.arrayBuffer());
      const outName = `${baseName(thumbFileName)}_1280x720.jpg`;
      await api.saveFile({ suggestedName: outName, bytes: outBytes });
      setStatus('Thumbnail exportada.');
    } catch (err) {
      setStatus(err?.message || 'Erro ao exportar.');
    }
  }

  document.getElementById('yt-preview')?.addEventListener('click', () => {
    const videoId = extractYouTubeVideoId(urlInput?.value);
    applyVideo(videoId);
    persistState();
  });

  document.getElementById('yt-open')?.addEventListener('click', () => {
    const url = normalizeUrl(urlInput?.value);
    if (!url) {
      setStatus('Link inválido.');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
    persistState();
  });

  document.getElementById('yt-studio')?.addEventListener('click', () => {
    window.open('https://studio.youtube.com/', '_blank', 'noopener,noreferrer');
  });

  urlInput?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      const videoId = extractYouTubeVideoId(urlInput?.value);
      applyVideo(videoId);
      persistState();
    }
  });

  document.getElementById('yt-checklist-reset')?.addEventListener('click', () => {
    for (const item of checklistItems) checklistState[item.id] = false;
    storageSetJson('yt_checklist_v1', checklistState);
    renderChecklist();
  });

  document.getElementById('yt-generate')?.addEventListener('click', () => {
    generateTemplates();
  });

  document.getElementById('yt-copy')?.addEventListener('click', () => {
    copyOutput();
  });

  thumbFileEl?.addEventListener('change', () => {
    const file = thumbFileEl.files?.[0] || null;
    handleThumbFile(file);
  });

  document.getElementById('yt-thumb-export')?.addEventListener('click', () => {
    exportThumb1280();
  });

  if (linksEl && typeof savedState.links === 'string') linksEl.value = savedState.links;
  linksEl?.addEventListener('input', () => {
    storageSetJson('yt_tools_state_v1', {
      videoUrl: urlInput?.value ?? '',
      topic: topicEl?.value ?? '',
      keywords: keywordsEl?.value ?? '',
      cta: ctaEl?.value ?? '',
      links: linksEl?.value ?? ''
    });
  });

  renderChecklist();
}

function renderEngagedProfilesAnalyzer() {
  const root = createPageRoot();
  clearNode(root);

  // Estado e persistência
  const stateKey = 'engaged_analyzer_state_v1';
  const apiKeyKey = 'youtube_api_key_v1';

  const savedState = storageGetJson(stateKey, {
    niche: '',
    platform: 'Todas',
    engagementLevel: 'Todos',
    source: 'mock'
  });

  const statusEl = createStatus();
  let lastAnalysis = null;

  function setStatus(message) {
    showStatus(statusEl, message);
  }

  function persistState(next) {
    storageSetJson(stateKey, next);
  }

  const platformOptions = ['Todas', 'Instagram', 'TikTok', 'YouTube', 'Facebook', 'X/Twitter'];
  const engagementOptions = ['Todos', 'Alto', 'Muito alto'];

  function makeOptions(selectEl, options) {
    for (const opt of options) {
      selectEl.appendChild(el('option', { value: opt, text: opt }));
    }
  }

  const nicheInput = el('input', {
    id: 'an-niche',
    type: 'text',
    placeholder: 'Ex.: tecnologia, culinária, humor, agronegócio, moda, fitness...',
    value: savedState.niche || ''
  });

  const platformSelect = el('select', { id: 'an-platform' });
  makeOptions(platformSelect, platformOptions);
  platformSelect.value = savedState.platform || 'Todas';

  const engagementSelect = el('select', { id: 'an-engagement' });
  makeOptions(engagementSelect, engagementOptions);
  engagementSelect.value = savedState.engagementLevel || 'Todos';

  const sourceSelect = el('select', { id: 'an-source' }, [
    el('option', { value: 'mock', text: 'Mock (demo)' }),
    el('option', { value: 'youtube', text: 'YouTube (real - API)' })
  ]);
  sourceSelect.value = savedState.source || 'mock';

  const apiKeyInput = el('input', {
    id: 'an-api-key',
    type: 'password',
    placeholder: 'YouTube API Key (fica salva localmente)',
    value: storageGetJson(apiKeyKey, '')
  });

  const themeSelect = el('select', { id: 'an-theme' }, [
    el('option', { value: 'light', text: 'Modo claro' }),
    el('option', { value: 'dark', text: 'Modo escuro' })
  ]);
  themeSelect.value = storageGetJson('theme_v1', 'light');

  const headerCard = el('div', { className: 'card' }, [
    el('div', { className: 'an-title' }, [
      el('div', { className: 'an-title-text', text: 'Analisador de Perfis Engajados' }),
      el('div', { className: 'muted', text: 'Use Mock para demo. Para dados reais: YouTube via API oficial. Outras plataformas exigem integração específica.' })
    ]),
    el('div', { className: 'spacer spacer-12' }),
    el('div', { className: 'an-controls' }, [
      el('div', { className: 'field' }, [el('label', { for: 'an-niche', text: 'Nicho' }), nicheInput]),
      el('div', { className: 'field' }, [el('label', { for: 'an-platform', text: 'Plataforma' }), platformSelect]),
      el('div', { className: 'field' }, [el('label', { for: 'an-engagement', text: 'Nível de engajamento' }), engagementSelect]),
      el('div', { className: 'field' }, [el('label', { for: 'an-source', text: 'Fonte' }), sourceSelect]),
      el('div', { className: 'field' }, [el('label', { for: 'an-theme', text: 'Tema' }), themeSelect]),
      el('div', { className: 'field', id: 'an-api-key-wrap' }, [el('label', { for: 'an-api-key', text: 'API Key (YouTube)' }), apiKeyInput]),
      el('div', { className: 'actions an-actions' }, [
        el('button', { className: 'btn', id: 'an-run', type: 'button', text: 'Analisar Nicho' }),
        el('button', { className: 'btn secondary', id: 'an-clear', type: 'button', text: 'Limpar' }),
        el('button', { className: 'btn secondary', id: 'an-save', type: 'button', text: 'Salvar análise' }),
        el('button', { className: 'btn secondary', id: 'an-export', type: 'button', text: 'Exportar PDF' }),
        el('button', { className: 'btn secondary', id: 'an-export-json', type: 'button', text: 'Exportar JSON' })
      ])
    ]),
    statusEl
  ]);

  const loading = el('div', { className: 'an-loading hidden', id: 'an-loading' }, [
    el('div', { className: 'spinner' }),
    el('div', { className: 'muted', text: 'Analisando o nicho...' })
  ]);

  const resultsRoot = el('div', { className: 'an-layout' }, [
    el('div', { className: 'an-main', id: 'an-main' }),
    el('div', { className: 'an-side', id: 'an-side' })
  ]);

  root.appendChild(headerCard);
  root.appendChild(loading);
  root.appendChild(resultsRoot);

  const mainEl = document.getElementById('an-main');
  const sideEl = document.getElementById('an-side');

  function setLoading(on) {
    const elLoading = document.getElementById('an-loading');
    if (elLoading) elLoading.classList.toggle('hidden', !on);
  }

  function renderEmpty() {
    clearNode(mainEl);
    clearNode(sideEl);

    mainEl.appendChild(
      el('div', { className: 'card' }, [
        el('div', { className: 'muted', text: 'Digite um nicho e clique em “Analisar Nicho” para ver perfis de referência e recomendações.' })
      ])
    );

    renderHistory();
  }

  async function renderHistory() {
    clearNode(sideEl);

    const historyList = el('div', { className: 'an-list' });
    historyList.appendChild(el('div', { className: 'muted', text: 'Carregando...' }));

    const savedList = el('div', { className: 'an-list' });
    savedList.appendChild(el('div', { className: 'muted', text: 'Carregando...' }));

    sideEl.appendChild(
      el('div', { className: 'card' }, [
        el('div', { className: 'muted', text: 'Histórico (clique para reanalisar)' }),
        el('div', { className: 'spacer spacer-12' }),
        historyList
      ])
    );

    sideEl.appendChild(
      el('div', { className: 'card' }, [
        el('div', { className: 'muted', text: 'Análises salvas' }),
        el('div', { className: 'spacer spacer-12' }),
        savedList
      ])
    );

    try {
      const historyRes = await apiGetJson('/api/analyzer/history');
      const items = Array.isArray(historyRes?.items) ? historyRes.items : [];
      clearNode(historyList);

      if (items.length === 0) {
        historyList.appendChild(el('div', { className: 'muted', text: 'Sem histórico ainda.' }));
      } else {
        for (const item of items.slice(0, 10)) {
          const btn = el('button', { className: 'an-list-item', type: 'button' }, [
            el('div', { className: 'an-list-title', text: item.niche || 'Nicho' }),
            el('div', { className: 'muted', text: `${item.platform} • ${item.engagementLevel}` })
          ]);
          btn.addEventListener('click', () => {
            nicheInput.value = item.niche || '';
            platformSelect.value = item.platform || 'Todas';
            engagementSelect.value = item.engagementLevel || 'Todos';
            runAnalysis();
          });
          historyList.appendChild(btn);
        }
      }

      const savedRes = await apiGetJson('/api/analyzer/saved');
      const savedItems = Array.isArray(savedRes?.items) ? savedRes.items : [];
      clearNode(savedList);

      if (savedItems.length === 0) {
        savedList.appendChild(el('div', { className: 'muted', text: 'Sem análises salvas.' }));
      } else {
        for (const item of savedItems.slice(0, 8)) {
          const btn = el('button', { className: 'an-list-item', type: 'button' }, [
            el('div', { className: 'an-list-title', text: item.niche || 'Análise' }),
            el('div', { className: 'muted', text: `${item.platform || 'Todas'} • ${new Date(item.ts).toLocaleString('pt-BR')}` })
          ]);
          btn.addEventListener('click', async () => {
            try {
              setStatus('');
              setLoading(true);
              const savedData = await apiGetJson(`/api/analyzer/saved/${item.id}`);
              if (savedData?.data) {
                lastAnalysis = savedData.data;
                renderAnalysis(savedData.data);
                setStatus('Análise carregada.');
              } else {
                setStatus('Falha ao carregar análise.');
              }
            } catch (err) {
              setStatus(err?.message || 'Erro ao carregar.');
            } finally {
              setLoading(false);
            }
          });
          savedList.appendChild(btn);
        }
      }
    } catch (err) {
      clearNode(historyList);
      historyList.appendChild(el('div', { className: 'muted', text: err?.message || 'Erro ao carregar histórico.' }));
      clearNode(savedList);
      savedList.appendChild(el('div', { className: 'muted', text: err?.message || 'Erro ao carregar salvos.' }));
    }
  }

  function pill(text) {
    return el('span', { className: 'pill', text });
  }

  function kpi(label, value) {
    return el('div', { className: 'kpi' }, [
      el('div', { className: 'kpi-label', text: label }),
      el('div', { className: 'kpi-value', text: value })
    ]);
  }

  function progressRow(label, value) {
    const pct = clamp(Number(value) || 0, 0, 100);
    return el('div', { className: 'progress-row' }, [
      el('div', { className: 'progress-label', text: label }),
      el('div', { className: 'progress-track' }, [el('div', { className: 'progress-fill', 'data-value': String(pct) })]),
      el('div', { className: 'progress-value', text: `${pct}%` })
    ]);
  }

  function renderProfiles(profiles) {
    const grid = el('div', { className: 'profile-grid' });

    for (const p of profiles) {
      const rate = formatPercent(p.engagementRate);
      const freq = `${p.postingFrequencyPerWeek}/semana`;
      const themes = Array.isArray(p.themes) ? p.themes.slice(0, 3) : [];

      grid.appendChild(
        el('div', { className: 'profile-card' }, [
          el('div', { className: 'profile-head' }, [
            el('div', { className: 'profile-name', text: p.name }),
            el('div', { className: 'profile-pills' }, [pill(p.platform), pill(rate)])
          ]),
          el('div', { className: 'muted', text: p.contentStyle || '' }),
          el('div', { className: 'spacer spacer-12' }),
          el('div', { className: 'kpi-row' }, [
            kpi('Seguidores', formatCompactNumber(p.followers)),
            kpi('Curtidas', formatCompactNumber(p.avgLikes)),
            kpi('Comentários', formatCompactNumber(p.avgComments)),
            kpi('Frequência', freq)
          ]),
          el('div', { className: 'spacer spacer-12' }),
          el('div', { className: 'muted', text: `Temas: ${themes.join(', ')}` })
        ])
      );
    }

    return grid;
  }

  function renderBarChart(items) {
    const max = Math.max(1, ...items.map((i) => Number(i.score) || 0));
    const chart = el('div', { className: 'bar-chart' });
    for (const item of items) {
      const width = Math.round(((Number(item.score) || 0) / max) * 100);
      chart.appendChild(
        el('div', { className: 'bar-row' }, [
          el('div', { className: 'bar-label', text: item.label }),
          el('div', { className: 'bar-track' }, [el('div', { className: 'bar-fill', 'data-width': String(width) })]),
          el('div', { className: 'bar-value', text: `${item.score}` })
        ])
      );
    }
    return chart;
  }

  function renderInsights(data) {
    const insights = data.insights;
    const themes = data.charts?.topThemes || [];
    const formats = data.charts?.formatPerformance || [];

    return el('div', { className: 'card' }, [
      el('div', { className: 'muted', text: 'Insights e recomendações' }),
      el('div', { className: 'spacer spacer-12' }),
      el('div', { className: 'insights-grid' }, [
        el('div', { className: 'insight-box' }, [
          el('div', { className: 'insight-title', text: 'O que esses perfis fazem em comum' }),
          el('ul', { className: 'list' }, insights.commonTraits.map((t) => el('li', { text: t })))
        ]),
        el('div', { className: 'insight-box' }, [
          el('div', { className: 'insight-title', text: 'Frequência ideal (estimada)' }),
          el('div', { className: 'muted', text: `${insights.idealFrequencyPerWeek.min}–${insights.idealFrequencyPerWeek.max} posts/semana` }),
          el('div', { className: 'spacer spacer-12' }),
          el('div', { className: 'insight-title', text: 'Formatos que mais performam' }),
          renderBarChart(formats)
        ])
      ]),
      el('div', { className: 'spacer spacer-12' }),
      el('div', { className: 'insights-grid' }, [
        el('div', { className: 'insight-box' }, [
          el('div', { className: 'insight-title', text: 'Chamadas/títulos que atraem atenção' }),
          el('ul', { className: 'list' }, insights.titleHooks.map((t) => el('li', { text: t.label })))
        ]),
        el('div', { className: 'insight-box' }, [
          el('div', { className: 'insight-title', text: 'Padrões visuais mais usados' }),
          el('ul', { className: 'list' }, insights.visualPatterns.map((t) => el('li', { text: t.label })))
        ])
      ]),
      el('div', { className: 'spacer spacer-12' }),
      el('div', { className: 'insight-box' }, [
        el('div', { className: 'insight-title', text: 'Principais temas do nicho' }),
        el('div', { className: 'chips' }, themes.map((t) => pill(`${t.label}`)))
      ])
    ]);
  }

  function renderImprovements(items) {
    const key = 'engaged_analyzer_improvements_v1';
    const state = storageGetJson(key, {});

    const list = el('div', { className: 'checklist' });
    for (const it of items) {
      const input = el('input', { type: 'checkbox', id: `imp-${it.id}` });
      input.checked = Boolean(state[it.id]);
      input.addEventListener('change', () => {
        state[it.id] = input.checked;
        storageSetJson(key, state);
      });
      list.appendChild(el('div', { className: 'check-item' }, [input, el('label', { for: `imp-${it.id}`, text: it.label })]));
    }

    return el('div', { className: 'card' }, [
      el('div', { className: 'muted', text: 'O que melhorar no meu perfil' }),
      el('div', { className: 'spacer spacer-12' }),
      list
    ]);
  }

  function renderActionPlan(plan) {
    const col = (title, items) =>
      el('div', { className: 'plan-col' }, [
        el('div', { className: 'plan-title', text: title }),
        el('ul', { className: 'list' }, items.map((t) => el('li', { text: t })))
      ]);

    return el('div', { className: 'card' }, [
      el('div', { className: 'muted', text: 'Plano de ação recomendado' }),
      el('div', { className: 'spacer spacer-12' }),
      el('div', { className: 'plan-grid' }, [col('Hoje', plan.today), col('Esta semana', plan.week), col('Este mês', plan.month)])
    ]);
  }

  function renderScores(scores) {
    return el('div', { className: 'card' }, [
      el('div', { className: 'muted', text: 'Pontuação visual do perfil ideal' }),
      el('div', { className: 'spacer spacer-12' }),
      progressRow('Conteúdo', scores.content),
      progressRow('Frequência', scores.frequency),
      progressRow('Engajamento', scores.engagement),
      progressRow('Branding', scores.branding),
      progressRow('Autoridade', scores.authority)
    ]);
  }

  function renderSummary(meta) {
    return el('div', { className: 'card' }, [
      el('div', { className: 'muted', text: 'Resumo do nicho' }),
      el('div', { className: 'spacer spacer-12' }),
      el('div', { className: 'kpi-row' }, [
        kpi('Média de seguidores', formatCompactNumber(meta.averageFollowers)),
        kpi('Frequência média', `${meta.averageFrequencyPerWeek}/semana`),
        kpi('Engajamento médio', `${meta.averageEngagementRate}%`)
      ])
    ]);
  }

  function animateBars() {
    const fills = Array.from(document.querySelectorAll('.progress-fill'));
    for (const fill of fills) {
      const value = Number(fill.getAttribute('data-value') || 0);
      fill.style.width = '0%';
      requestAnimationFrame(() => {
        fill.style.width = `${value}%`;
      });
    }

    const bars = Array.from(document.querySelectorAll('.bar-fill'));
    for (const bar of bars) {
      const value = Number(bar.getAttribute('data-width') || 0);
      bar.style.width = '0%';
      requestAnimationFrame(() => {
        bar.style.width = `${value}%`;
      });
    }
  }

  function renderAnalysis(data) {
    clearNode(mainEl);
    renderHistory();

    mainEl.appendChild(renderSummary(data.meta));
    mainEl.appendChild(el('div', { className: 'card' }, [el('div', { className: 'muted', text: 'Perfis/canais de referência' }), el('div', { className: 'spacer spacer-12' }), renderProfiles(data.profiles)]));
    mainEl.appendChild(renderInsights(data));
    mainEl.appendChild(renderImprovements(data.improvements));
    mainEl.appendChild(renderActionPlan(data.actionPlan));
    mainEl.appendChild(renderScores(data.scores));
    mainEl.appendChild(renderCopyOptimizer(data));

    animateBars();
  }

  function renderCopyOptimizer(data) {
    const wrapper = el('div', { className: 'card' }, [
      el('div', { className: 'muted', text: 'Otimização de texto (baseado nos perfis analisados)' }),
      el('div', { className: 'spacer spacer-12' }),
      el('div', { className: 'an-opt-grid' }, [
        el('div', { className: 'field' }, [
          el('label', { for: 'an-bio', text: 'Bio/descrição do seu perfil (opcional)' }),
          el('textarea', { id: 'an-bio', className: 'textarea', rows: '4', placeholder: 'Cole sua bio/descrição aqui...' })
        ]),
        el('div', { className: 'field' }, [
          el('label', { for: 'an-text', text: 'Texto do post/legenda (cole aqui)' }),
          el('textarea', { id: 'an-text', className: 'textarea', rows: '6', placeholder: 'Cole seu texto aqui...' })
        ])
      ]),
      el('div', { className: 'spacer spacer-12' }),
      el('div', { className: 'actions' }, [
        el('button', { className: 'btn', id: 'an-optimize', type: 'button', text: 'Gerar versão mais eficiente' }),
        el('button', { className: 'btn secondary', id: 'an-opt-copy', type: 'button', text: 'Copiar resultado' })
      ]),
      el('div', { className: 'spacer spacer-12' }),
      el('div', { className: 'an-opt-grid' }, [
        el('div', { className: 'field' }, [
          el('label', { for: 'an-out', text: 'Texto otimizado + hashtags' }),
          el('textarea', { id: 'an-out', className: 'textarea code', rows: '10', readonly: 'true' })
        ]),
        el('div', { className: 'field' }, [
          el('label', { for: 'an-feedback', text: 'Feedback e melhorias' }),
          el('div', { id: 'an-feedback', className: 'an-feedback' }, [el('div', { className: 'muted', text: 'Clique em “Gerar versão mais eficiente”.' })])
        ])
      ])
    ]);

    const bioEl = wrapper.querySelector('#an-bio');
    const textEl = wrapper.querySelector('#an-text');
    const outEl = wrapper.querySelector('#an-out');
    const feedbackEl = wrapper.querySelector('#an-feedback');

    async function runOptimize() {
      setStatus('');
      try {
        const payload = {
          niche: String(nicheInput.value ?? '').trim(),
          platform: String(platformSelect.value ?? 'Todas'),
          text: String(textEl?.value ?? ''),
          bio: String(bioEl?.value ?? ''),
          analysis: data
        };

        const result = await apiPostJson('/api/analyzer/optimize', payload);
        const optimized = result?.optimized;
        const profileFeedback = result?.profileFeedback;

        outEl.value = String(optimized?.optimizedText ?? '');

        clearNode(feedbackEl);
        const blocks = [];

        const copyFeedback = Array.isArray(optimized?.feedback) ? optimized.feedback : [];
        if (copyFeedback.length) {
          blocks.push(
            el('div', { className: 'an-feedback-block' }, [
              el('div', { className: 'an-feedback-title', text: 'Texto' }),
              el('ul', { className: 'list' }, copyFeedback.map((t) => el('li', { text: t })))
            ])
          );
        }

        const profileSuggestions = Array.isArray(profileFeedback?.suggestions) ? profileFeedback.suggestions : [];
        if (profileSuggestions.length) {
          blocks.push(
            el('div', { className: 'an-feedback-block' }, [
              el('div', { className: 'an-feedback-title', text: 'Perfil' }),
              el('div', { className: 'muted', text: `Pontuação (estimada): ${profileFeedback?.score ?? 0}/100` }),
              el('div', { className: 'spacer spacer-8' }),
              el('ul', { className: 'list' }, profileSuggestions.map((t) => el('li', { text: t })))
            ])
          );
        }

        if (!blocks.length) {
          blocks.push(el('div', { className: 'muted', text: 'Sem sugestões no momento.' }));
        }

        for (const b of blocks) feedbackEl.appendChild(b);

        setStatus('Texto gerado.');
      } catch (err) {
        setStatus(err?.message || 'Erro ao otimizar.');
      }
    }

    wrapper.querySelector('#an-optimize')?.addEventListener('click', () => runOptimize());
    wrapper.querySelector('#an-opt-copy')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(String(outEl.value ?? ''));
        setStatus('Copiado.');
      } catch {
        setStatus('Não foi possível copiar automaticamente.');
      }
    });

    return wrapper;
  }

  async function runAnalysis() {
    setStatus('');
    setLoading(true);
    clearNode(mainEl);

    const niche = String(nicheInput.value ?? '').trim();
    const platform = String(platformSelect.value ?? 'Todas');
    const engagementLevel = String(engagementSelect.value ?? 'Todos');
    const source = String(sourceSelect.value ?? 'mock');
    const apiKey = String(apiKeyInput.value ?? '').trim();

    persistState({ niche, platform, engagementLevel, source });
    if (source === 'youtube' && apiKey) storageSetJson(apiKeyKey, apiKey);

    try {
      const data = await apiPostJson('/api/analyzer/analyze', {
        niche,
        platform: source === 'youtube' ? 'YouTube' : platform,
        engagementLevel,
        source,
        apiKey: source === 'youtube' ? apiKey : ''
      });
      lastAnalysis = data;
      renderAnalysis(data);
      setStatus('Análise concluída.');
    } catch (err) {
      setStatus(err?.message || 'Erro ao analisar.');
      renderEmpty();
    } finally {
      setLoading(false);
    }
  }

  function clearAll() {
    nicheInput.value = '';
    platformSelect.value = 'Todas';
    engagementSelect.value = 'Todos';
    sourceSelect.value = 'mock';
    apiKeyInput.value = storageGetJson(apiKeyKey, '');
    persistState({ niche: '', platform: 'Todas', engagementLevel: 'Todos', source: 'mock' });
    setStatus('');
    renderEmpty();
  }

  async function exportPdf() {
    try {
      const api = assertAnalyzerApi();
      const niche = String(nicheInput.value ?? 'analise').trim() || 'analise';
      const platform = String(platformSelect.value ?? 'Todas');
      const filePath = await api.exportPdf({ suggestedName: `analise_${niche}_${platform}.pdf` });
      if (filePath) setStatus('PDF exportado.');
    } catch (err) {
      setStatus(err?.message || 'Erro ao exportar PDF.');
    }
  }

  async function exportJson() {
    try {
      const api = assertApi();
      const niche = String(nicheInput.value ?? 'analise').trim() || 'analise';
      const platform = String(platformSelect.value ?? 'Todas');
      const data = lastAnalysis;
      if (!data) {
        setStatus('Execute uma análise antes de exportar.');
        return;
      }

      const encoder = new TextEncoder();
      const bytes = encoder.encode(JSON.stringify(data, null, 2));
      await api.saveFile({ suggestedName: `analise_${niche}_${platform}.json`, bytes });
      setStatus('JSON exportado.');
    } catch (err) {
      setStatus(err?.message || 'Erro ao exportar JSON.');
    }
  }

  function saveAnalysis() {
    setStatus('Use “Salvar análise”.');
  }

  document.getElementById('an-run')?.addEventListener('click', () => runAnalysis());
  document.getElementById('an-clear')?.addEventListener('click', () => clearAll());
  document.getElementById('an-export')?.addEventListener('click', () => exportPdf());
  document.getElementById('an-export-json')?.addEventListener('click', () => exportJson());

  document.getElementById('an-save')?.addEventListener('click', async () => {
    try {
      if (!lastAnalysis) {
        setStatus('Execute uma análise antes de salvar.');
        return;
      }
      await apiPostJson('/api/analyzer/save', {
        niche: String(nicheInput.value ?? '').trim(),
        platform: String(platformSelect.value ?? 'Todas'),
        engagementLevel: String(engagementSelect.value ?? 'Todos'),
        data: lastAnalysis
      });
      await renderHistory();
      setStatus('Análise salva.');
    } catch (err) {
      setStatus(err?.message || 'Erro ao salvar.');
    }
  });

  nicheInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') runAnalysis();
  });

  function updateSourceUi() {
    const isYouTube = String(sourceSelect.value) === 'youtube';
    platformSelect.disabled = isYouTube;
    if (isYouTube) platformSelect.value = 'YouTube';
    const wrap = document.getElementById('an-api-key-wrap');
    wrap?.classList.toggle('hidden', !isYouTube);
  }

  sourceSelect.addEventListener('change', () => {
    updateSourceUi();
  });

  themeSelect.addEventListener('change', () => {
    const next = themeSelect.value === 'dark' ? 'dark' : 'light';
    storageSetJson('theme_v1', next);
    applyTheme(next);
  });

  updateSourceUi();
  renderEmpty();
}

function renderHome() {
  const root = createPageRoot();
  clearNode(root);

  root.appendChild(
    el('div', { className: 'card' }, [
      el('div', { className: 'muted', text: 'Escolha uma plataforma no menu para baixar e preparar criativos.' })
    ])
  );
  root.appendChild(
    el('div', { className: 'card' }, [
      el('div', { className: 'muted', text: 'Imagens: redimensiona para presets e exporta em JPEG/WebP/PNG.' }),
      el('div', { className: 'spacer spacer-8' }),
      el('div', { className: 'muted', text: 'Vídeos: faz download do arquivo original quando você fornece a URL direta.' })
    ])
  );
}

const presetsCommon = [
  { id: 'original', label: 'Original', width: null, height: null },
  { id: 'ig_feed_1080x1350', label: 'Instagram Feed', width: 1080, height: 1350 },
  { id: 'ig_square_1080', label: 'Instagram Quadrado', width: 1080, height: 1080 },
  { id: 'story_1080x1920', label: 'Story/Reels/TikTok', width: 1080, height: 1920 },
  { id: 'fb_1200x630', label: 'Facebook Link/Feed', width: 1200, height: 630 }
];

const routes = {
  home: { title: 'Início', render: renderHome },
  analisador: { title: 'Analisador', render: renderEngagedProfilesAnalyzer },
  youtube: { title: 'YouTube', render: renderYouTubeTools },
  tiktok: { title: 'TikTok', render: () => createDownloaderPage({ platformName: 'TikTok', presets: presetsCommon }) },
  instagram: { title: 'Instagram', render: () => createDownloaderPage({ platformName: 'Instagram', presets: presetsCommon }) },
  facebook: { title: 'Facebook', render: () => createDownloaderPage({ platformName: 'Facebook', presets: presetsCommon }) }
};

function navigate(route) {
  const r = routes[route] ? route : 'home';
  window.location.hash = `#${r}`;
}

function renderRoute() {
  const hash = String(window.location.hash || '#home');
  const route = hash.startsWith('#') ? hash.slice(1) : hash;
  const def = routes[route] ?? routes.home;
  setTitle(def.title);
  setActiveNav(route in routes ? route : 'home');
  def.render();
}

document.addEventListener('click', (e) => {
  const target = e.target;
  if (!(target instanceof Element)) return;
  const btn = target.closest('.nav-item');
  if (!btn) return;
  const route = btn.getAttribute('data-route');
  if (!route) return;
  navigate(route);
});

window.addEventListener('hashchange', () => {
  renderRoute();
});

document.getElementById('theme-toggle')?.addEventListener('click', () => {
  const current = storageGetJson('theme_v1', 'light');
  const next = current === 'dark' ? 'light' : 'dark';
  storageSetJson('theme_v1', next);
  applyTheme(next);
});

initTheme();
renderRoute();
