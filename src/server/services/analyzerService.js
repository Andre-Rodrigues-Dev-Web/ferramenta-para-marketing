const fs = require('fs');
const path = require('path');
const { analyzeNicheYouTube } = require('./youtubeService');
const { optimizeTextWithInsights, profileFeedbackFromText } = require('./textOptimizerService');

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
  const filePath = path.join(__dirname, '..', '..', '..', 'data', 'mock_profiles.json');
  const raw = fs.readFileSync(filePath, 'utf-8');
  const parsed = JSON.parse(raw);
  const profiles = Array.isArray(parsed?.profiles) ? parsed.profiles : [];
  return { profiles };
}

function analyzeNiche({ nicheInput, platform, engagementLevel }) {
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
}

module.exports = {
  analyzeNiche,
  analyzeNicheYouTube,
  optimizeTextWithInsights,
  profileFeedbackFromText
};
