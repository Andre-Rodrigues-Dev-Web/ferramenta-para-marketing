function normalizeText(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

const STOPWORDS = new Set(
  [
    'a', 'o', 'os', 'as', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das', 'no', 'na', 'nos', 'nas', 'em', 'por', 'para', 'com', 'sem',
    'e', 'ou', 'que', 'quem', 'quando', 'onde', 'como', 'qual', 'quais', 'se', 'sua', 'seu', 'seus', 'suas', 'meu', 'minha', 'meus', 'minhas', 'eu',
    'voce', 'voces', 'você', 'vocês', 'isso', 'essa', 'esse', 'essas', 'esses', 'aqui', 'ali', 'la', 'lá', 'mais', 'menos', 'muito', 'muita', 'muitos',
    'muitas', 'ja', 'já', 'tambem', 'também', 'sobre', 'entre', 'ate', 'até', 'pra', 'pro', 'pela', 'pelo', 'pelos', 'pelas', 'num', 'numa', 'nuns',
    'nesta', 'neste', 'nessa', 'nesse', 'nao', 'não', 'sim', 'ser', 'estar', 'ter', 'fazer', 'vai', 'vão', 'vou', 'sou', 'estou', 'tem', 'têm',
    'hoje', 'agora', 'mostrar', 'mostro', 'mostrando', 'fazer', 'faz', 'faca', 'faça', 'usar', 'use', 'usando',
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

function pickKeywords(text, limit = 8) {
  const tokens = tokenize(text);
  const counts = new Map();
  for (const t of tokens) {
    if (t.length < 3) continue;
    if (STOPWORDS.has(t)) continue;
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([k]) => k);
}

function toHashtag(word) {
  const clean = normalizeText(word).replace(/[^\p{L}\p{N}]/gu, '');
  if (!clean) return null;
  if (clean.length < 3) return null;
  return `#${clean}`;
}

function uniqueHashtags(words, limit = 12) {
  const seen = new Set();
  const out = [];
  for (const w of words) {
    const h = toHashtag(w);
    if (!h) continue;
    if (seen.has(h)) continue;
    seen.add(h);
    out.push(h);
    if (out.length >= limit) break;
  }
  return out;
}

function shortenText(text, maxLen) {
  const raw = String(text ?? '').trim();
  if (!raw) return '';
  if (raw.length <= maxLen) return raw;
  const cut = raw.slice(0, maxLen);
  const idx = cut.lastIndexOf('.');
  if (idx > 80) return cut.slice(0, idx + 1).trim();
  return `${cut.trim()}…`;
}

function makeHook({ niche, platform, topTitleHooks, keywords }) {
  const n = String(niche ?? '').trim();
  const primary = n || (keywords?.[0] ? String(keywords[0]) : 'seu nicho');
  const hookFromData = Array.isArray(topTitleHooks) && topTitleHooks.length ? String(topTitleHooks[0].label ?? '') : '';
  if (hookFromData) return hookFromData;

  if (platform === 'YouTube') return `Antes de publicar sobre ${primary}, veja isso:`;
  if (platform === 'Instagram' || platform === 'TikTok') return `Se você quer crescer em ${primary}, faça isso:`;
  return `3 pontos rápidos para melhorar seus resultados em ${primary}:`;
}

function optimizeTextWithInsights({ platform, niche, originalText, analysis }) {
  const platformName = String(platform ?? 'Todas');
  const nicheText = String(niche ?? '').trim();
  const raw = String(originalText ?? '').trim();

  const themeWords = Array.isArray(analysis?.charts?.topThemes) ? analysis.charts.topThemes.map((t) => t.label) : [];
  const titleHooks = Array.isArray(analysis?.insights?.titleHooks) ? analysis.insights.titleHooks : [];

  const fromText = pickKeywords(raw, 10);
  const fromThemes = themeWords.flatMap((t) => pickKeywords(String(t), 2));
  const combined = [...fromText, ...fromThemes, nicheText];
  const hashtags = uniqueHashtags(combined, platformName === 'X/Twitter' ? 5 : 12);

  const hook = makeHook({ niche: nicheText, platform: platformName, topTitleHooks: titleHooks, keywords: fromText });
  const body = shortenText(raw, platformName === 'X/Twitter' ? 220 : 520);
  const hasQuestion = raw.includes('?');
  const hasCta = /comente|comenta|salve|compartilhe|segue|inscreva|me conta|me diga|o que voce acha|o que você acha/i.test(raw);

  const feedback = [];
  if (!hasCta) feedback.push('Adicionar um CTA claro (pergunta ou pedido de ação).');
  if (!hasQuestion) feedback.push('Incluir uma pergunta no final para incentivar comentários.');
  if (raw.length < 80) feedback.push('Aumentar contexto/valor: inclua 1 dica prática ou exemplo.');
  if (raw.length > 900 && platformName !== 'YouTube') feedback.push('Encurtar o texto para melhorar leitura no feed.');

  const cta = nicheText ? `Qual sua maior dificuldade em ${nicheText}?` : 'Qual sua maior dificuldade hoje?';
  const optimized = [
    hook,
    '',
    body || 'Escreva aqui sua mensagem e eu vou melhorar a estrutura.',
    '',
    cta,
    '',
    hashtags.join(' ')
  ].join('\n');

  const metrics = {
    originalChars: raw.length,
    optimizedChars: optimized.length,
    hashtagCount: hashtags.length,
    platform: platformName
  };

  return {
    optimizedText: optimized,
    hashtags,
    feedback,
    metrics
  };
}

function profileFeedbackFromText({ niche, platform, bioText }) {
  const bio = String(bioText ?? '').trim();
  const n = String(niche ?? '').trim();
  const p = String(platform ?? 'Todas');

  const suggestions = [];
  if (!bio) {
    suggestions.push('Escreva uma bio com promessa + público + prova social + CTA.');
    return { suggestions, score: 0, metrics: { chars: 0 } };
  }

  const chars = bio.length;
  const hasPromise = /ajudo|ensino|mostro|aprenda|dicas|conteudo|conteúdo|estrategia|estratégia|transformo/i.test(bio);
  const hasAudience = /para (quem|voce|você)|pra (quem|voce|você)|iniciantes|profissionais|empresas|criadores/i.test(bio);
  const hasProof = /\d{2,}|anos|clientes|cases|mil|k|m\b/i.test(bio);
  const hasCta = /link|clique|comente|segue|siga|inscreva|mensagem|dm|bio/i.test(bio);

  if (!hasPromise) suggestions.push('Deixar claro o que você entrega (promessa em 1 frase).');
  if (!hasAudience) suggestions.push('Especificar para quem é o perfil (público-alvo).');
  if (!hasProof) suggestions.push('Adicionar prova social (números, cases, credenciais) se tiver.');
  if (!hasCta) suggestions.push('Adicionar CTA (ex.: “Baixe o checklist no link”).');
  if (n && !normalizeText(bio).includes(normalizeText(n))) suggestions.push(`Incluir a palavra do nicho (${n}) na bio para reforçar posicionamento.`);
  if (chars < 60) suggestions.push('Bio muito curta: inclua posicionamento + diferencial + CTA.');
  if (p === 'YouTube' && chars < 80) suggestions.push('Adicionar links e tópicos do canal + cadência de postagem.');

  const score = clamp(
    Math.round(
      (hasPromise ? 22 : 10) +
        (hasAudience ? 18 : 10) +
        (hasProof ? 20 : 10) +
        (hasCta ? 20 : 10) +
        (chars >= 70 ? 20 : 10)
    ),
    0,
    100
  );

  return {
    suggestions,
    score,
    metrics: { chars }
  };
}

module.exports = {
  optimizeTextWithInsights,
  profileFeedbackFromText
};

