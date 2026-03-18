const https = require('https');

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function normalizeText(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

const STOPWORDS = new Set(
  [
    'a', 'o', 'os', 'as', 'um', 'uma', 'de', 'do', 'da', 'dos', 'das', 'no', 'na', 'em', 'por', 'para', 'com', 'sem',
    'e', 'ou', 'que', 'como', 'qual', 'quais', 'se', 'sua', 'seu', 'meu', 'minha', 'voce', 'você', 'isso', 'essa', 'esse',
    'the', 'and', 'or', 'to', 'of', 'in', 'on', 'for', 'with', 'from', 'by', 'is', 'are', 'be', 'you', 'your'
  ].map((w) => normalizeText(w))
);

function tokenize(text) {
  const normalized = normalizeText(text);
  return normalized
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function topKeywordsFromTitles(titles, limit = 8) {
  const counts = new Map();
  for (const title of titles) {
    for (const t of tokenize(title)) {
      if (t.length < 3) continue;
      if (STOPWORDS.has(t)) continue;
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([k]) => k);
}

function fetchJson(url) {
  if (typeof fetch === 'function') {
    return fetch(url, { headers: { Accept: 'application/json' } }).then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = typeof data?.error?.message === 'string' ? data.error.message : `Erro HTTP ${res.status}`;
        throw new Error(msg);
      }
      return data;
    });
  }

  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: { Accept: 'application/json' } }, (res) => {
        let raw = '';
        res.on('data', (d) => {
          raw += d;
        });
        res.on('end', () => {
          try {
            const data = JSON.parse(raw || '{}');
            if (res.statusCode < 200 || res.statusCode >= 300) {
              const msg = typeof data?.error?.message === 'string' ? data.error.message : `Erro HTTP ${res.statusCode}`;
              reject(new Error(msg));
              return;
            }
            resolve(data);
          } catch (e) {
            reject(e);
          }
        });
      })
      .on('error', reject);
  });
}

function toInt(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function computeEngagementRateByViews(videoStats) {
  const totalViews = videoStats.reduce((acc, v) => acc + toInt(v.viewCount), 0);
  const totalLikes = videoStats.reduce((acc, v) => acc + toInt(v.likeCount), 0);
  const totalComments = videoStats.reduce((acc, v) => acc + toInt(v.commentCount), 0);
  if (totalViews <= 0) return 0;
  return (totalLikes + totalComments) / totalViews;
}

function estimatePostsPerWeek(publishedAts) {
  const now = Date.now();
  const days30 = 30 * 24 * 60 * 60 * 1000;
  const recent = publishedAts.filter((d) => {
    const t = Date.parse(d);
    return Number.isFinite(t) && now - t <= days30;
  });
  const perWeek = recent.length / 4.3;
  return Math.max(0.5, Math.round(perWeek * 10) / 10);
}

async function analyzeNicheYouTube({ apiKey, nicheInput, engagementLevel }) {
  const q = String(nicheInput ?? '').trim() || 'geral';
  const key = String(apiKey ?? '').trim();
  if (!key) throw new Error('Informe a API Key do YouTube Data API v3.');

  const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
  searchUrl.searchParams.set('part', 'snippet');
  searchUrl.searchParams.set('type', 'channel');
  searchUrl.searchParams.set('q', q);
  searchUrl.searchParams.set('maxResults', '10');
  searchUrl.searchParams.set('key', key);

  const searchData = await fetchJson(searchUrl.toString());
  const channelIds = (searchData.items || [])
    .map((it) => it?.id?.channelId)
    .filter(Boolean)
    .slice(0, 10);

  if (channelIds.length === 0) {
    return {
      meta: {
        niche: q,
        platform: 'YouTube',
        engagementLevel: engagementLevel || 'Todos',
        averageFollowers: 0,
        averageFrequencyPerWeek: 0,
        averageEngagementRate: 0,
        source: 'youtube'
      },
      profiles: [],
      insights: {
        commonTraits: [],
        bestFormats: [],
        idealFrequencyPerWeek: { min: 2, max: 4 },
        titleHooks: [],
        visualPatterns: [],
        opportunities: []
      },
      improvements: [],
      actionPlan: { today: [], week: [], month: [] },
      scores: { content: 0, frequency: 0, engagement: 0, branding: 0, authority: 0 },
      charts: { topThemes: [], formatPerformance: [] }
    };
  }

  const channelsUrl = new URL('https://www.googleapis.com/youtube/v3/channels');
  channelsUrl.searchParams.set('part', 'snippet,statistics,contentDetails');
  channelsUrl.searchParams.set('id', channelIds.join(','));
  channelsUrl.searchParams.set('maxResults', '10');
  channelsUrl.searchParams.set('key', key);
  const channelsData = await fetchJson(channelsUrl.toString());

  const channels = (channelsData.items || []).map((c) => ({
    id: c.id,
    name: c?.snippet?.title || 'Canal',
    description: c?.snippet?.description || '',
    followers: toInt(c?.statistics?.subscriberCount),
    uploadsPlaylistId: c?.contentDetails?.relatedPlaylists?.uploads || null,
    url: c?.id ? `https://www.youtube.com/channel/${c.id}` : null
  }));

  const topForVideos = channels
    .sort((a, b) => b.followers - a.followers)
    .slice(0, 6);

  const enriched = [];

  for (const ch of topForVideos) {
    if (!ch.uploadsPlaylistId) continue;

    const playlistUrl = new URL('https://www.googleapis.com/youtube/v3/playlistItems');
    playlistUrl.searchParams.set('part', 'contentDetails');
    playlistUrl.searchParams.set('playlistId', ch.uploadsPlaylistId);
    playlistUrl.searchParams.set('maxResults', '10');
    playlistUrl.searchParams.set('key', key);
    const playlistData = await fetchJson(playlistUrl.toString());
    const items = playlistData.items || [];

    const videoIds = items.map((it) => it?.contentDetails?.videoId).filter(Boolean);
    const publishedAts = items.map((it) => it?.contentDetails?.videoPublishedAt).filter(Boolean);

    const videosUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
    videosUrl.searchParams.set('part', 'snippet,statistics');
    videosUrl.searchParams.set('id', videoIds.join(','));
    videosUrl.searchParams.set('maxResults', '10');
    videosUrl.searchParams.set('key', key);
    const videosData = await fetchJson(videosUrl.toString());

    const titles = (videosData.items || []).map((v) => v?.snippet?.title).filter(Boolean);
    const videoStats = (videosData.items || []).map((v) => ({
      viewCount: v?.statistics?.viewCount,
      likeCount: v?.statistics?.likeCount,
      commentCount: v?.statistics?.commentCount,
      title: v?.snippet?.title
    }));

    const avgLikes = Math.round(videoStats.reduce((acc, v) => acc + toInt(v.likeCount), 0) / Math.max(1, videoStats.length));
    const avgComments = Math.round(videoStats.reduce((acc, v) => acc + toInt(v.commentCount), 0) / Math.max(1, videoStats.length));
    const avgViews = Math.round(videoStats.reduce((acc, v) => acc + toInt(v.viewCount), 0) / Math.max(1, videoStats.length));
    const engagementRate = computeEngagementRateByViews(videoStats);
    const postingFrequencyPerWeek = estimatePostsPerWeek(publishedAts);
    const themes = topKeywordsFromTitles(titles, 8);

    enriched.push({
      id: ch.id,
      name: ch.name,
      platform: 'YouTube',
      followers: ch.followers,
      avgLikes,
      avgComments,
      avgShares: 0,
      postingFrequencyPerWeek,
      engagementRate,
      contentStyle: ch.description ? ch.description.slice(0, 140) : 'Canal do nicho',
      themes,
      formats: ['Vídeo', 'Shorts', 'Live'].slice(0, 3),
      visualPatterns: [],
      titlePatterns: titles.slice(0, 6),
      notes: avgViews ? `Média de views (últimos vídeos): ${avgViews}` : '',
      url: ch.url
    });
  }

  const levelApplied = enriched.filter((p) => {
    if (engagementLevel === 'Todos' || !engagementLevel) return true;
    if (engagementLevel === 'Alto') return p.engagementRate >= 0.02;
    if (engagementLevel === 'Muito alto') return p.engagementRate >= 0.04;
    return true;
  });

  const selected = (levelApplied.length ? levelApplied : enriched)
    .sort((a, b) => b.engagementRate - a.engagementRate)
    .slice(0, 8);

  const avgFollowers = Math.round(selected.reduce((acc, p) => acc + (Number(p.followers) || 0), 0) / Math.max(1, selected.length));
  const avgFreq = selected.reduce((acc, p) => acc + (Number(p.postingFrequencyPerWeek) || 0), 0) / Math.max(1, selected.length);
  const avgEngagementRate = selected.reduce((acc, p) => acc + (Number(p.engagementRate) || 0), 0) / Math.max(1, selected.length);

  const allThemes = selected.flatMap((p) => Array.isArray(p.themes) ? p.themes : []);
  const topThemes = [...new Set(allThemes)].slice(0, 10).map((label) => ({ label, count: 1 }));

  const insights = {
    commonTraits: [
      'Títulos claros e orientados a benefício.',
      'Cadência consistente de publicação.',
      'Chamadas para ação no final (comentário/inscrição).',
      'Conteúdo focado em um conjunto pequeno de temas.'
    ],
    bestFormats: [{ label: 'Vídeo', count: 1 }, { label: 'Shorts', count: 1 }],
    idealFrequencyPerWeek: { min: 2, max: 4 },
    titleHooks: selected.flatMap((p) => (Array.isArray(p.titlePatterns) ? p.titlePatterns.slice(0, 2) : [])).slice(0, 6).map((label) => ({ label, count: 1 })),
    visualPatterns: [],
    opportunities: ['Criar séries e playlists por tema.', 'Aprimorar thumbnail/CTR e retenção.']
  };

  const improvements = [
    { id: 'bio', label: 'Melhorar bio/descrição (promessa + prova + CTA)' },
    { id: 'thumb', label: 'Thumbnails com alto contraste e texto curto' },
    { id: 'hooks', label: 'Gancho forte nos 15s iniciais' },
    { id: 'series', label: 'Séries e playlists para aumentar watchtime' }
  ];

  const actionPlan = {
    today: ['Definir 3 temas principais do nicho e 5 títulos por tema.', 'Ajustar descrição do canal com CTA.'],
    week: ['Publicar 2–4 vídeos com padrão visual consistente.', 'Testar 2 estilos de thumbnail.'],
    month: ['Transformar vídeos com melhor retenção em série.', 'Analisar CTR/retensão e ajustar formato vencedor.']
  };

  const scores = {
    content: clamp(Math.round(60 + avgEngagementRate * 600), 0, 100),
    frequency: clamp(Math.round(40 + avgFreq * 12), 0, 100),
    engagement: clamp(Math.round(30 + avgEngagementRate * 1200), 0, 100),
    branding: 65,
    authority: clamp(Math.round(40 + Math.log10(Math.max(10, avgFollowers)) * 18), 0, 100)
  };

  return {
    meta: {
      niche: q,
      platform: 'YouTube',
      engagementLevel: engagementLevel || 'Todos',
      averageFollowers: avgFollowers,
      averageFrequencyPerWeek: Math.round(avgFreq * 10) / 10,
      averageEngagementRate: Math.round(avgEngagementRate * 1000) / 10,
      source: 'youtube'
    },
    profiles: selected,
    insights,
    improvements,
    actionPlan,
    scores,
    charts: {
      topThemes,
      formatPerformance: []
    }
  };
}

module.exports = {
  analyzeNicheYouTube
};

