const analyzerRepository = require('../models/analyzerRepository');
const analyzerService = require('../services/analyzerService');

function parseBody(req) {
  const niche = String(req.body?.niche ?? '').trim();
  const platform = String(req.body?.platform ?? 'Todas');
  const engagementLevel = String(req.body?.engagementLevel ?? 'Todos');
  const source = String(req.body?.source ?? 'mock');
  const apiKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '';
  return { niche, platform, engagementLevel, source, apiKey };
}

function createAnalyzerController({ db }) {
  return {
    async analyze(req, res) {
      const { niche, platform, engagementLevel, source, apiKey } = parseBody(req);

      if (source === 'youtube' && !apiKey) {
        res.status(400).json({ error: 'Informe a API Key do YouTube Data API v3.' });
        return;
      }

      const data =
        source === 'youtube'
          ? await analyzerService.analyzeNicheYouTube({ apiKey, nicheInput: niche, engagementLevel })
          : analyzerService.analyzeNiche({ nicheInput: niche, platform, engagementLevel });

      await analyzerRepository.addHistory(db, {
        niche: data.meta.niche,
        platform: data.meta.platform,
        engagementLevel: data.meta.engagementLevel
      });

      res.json(data);
    },

    async optimize(req, res) {
      const niche = String(req.body?.niche ?? '').trim();
      const platform = String(req.body?.platform ?? 'Todas');
      const analysis = req.body?.analysis;
      const text = String(req.body?.text ?? '').trim();
      const bio = String(req.body?.bio ?? '').trim();

      if (!text && !bio) {
        res.status(400).json({ error: 'Informe um texto ou uma bio para otimizar.' });
        return;
      }

      const optimized = analyzerService.optimizeTextWithInsights({
        platform,
        niche,
        originalText: text,
        analysis
      });

      const profileFeedback = analyzerService.profileFeedbackFromText({
        niche,
        platform,
        bioText: bio
      });

      res.json({
        optimized,
        profileFeedback
      });
    },

    async history(_req, res) {
      const items = await analyzerRepository.listHistory(db, 30);
      res.json({ items });
    },

    async listSaved(_req, res) {
      const items = await analyzerRepository.listSaved(db, 20);
      res.json({ items });
    },

    async getSaved(req, res) {
      const id = Number(req.params.id);
      if (!Number.isFinite(id)) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }
      const data = await analyzerRepository.getSavedById(db, id);
      if (!data) {
        res.status(404).json({ error: 'Não encontrado.' });
        return;
      }
      res.json(data);
    },

    async save(req, res) {
      const { niche, platform, engagementLevel } = parseBody(req);
      const data = req.body?.data;
      if (!data) {
        res.status(400).json({ error: 'Dados inválidos.' });
        return;
      }

      const id = await analyzerRepository.saveAnalysis(db, {
        niche: niche || String(data?.meta?.niche ?? '').trim() || 'geral',
        platform: platform || String(data?.meta?.platform ?? 'Todas'),
        engagementLevel: engagementLevel || String(data?.meta?.engagementLevel ?? 'Todos'),
        data
      });

      res.json({ id });
    }
  };
}

module.exports = {
  createAnalyzerController
};
