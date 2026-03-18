const express = require('express');
const cors = require('cors');
const path = require('path');
const { openDb, migrate, closeDb } = require('./models/db');
const { analyzerRoutes } = require('./routes/analyzerRoutes');

function toErrorPayload(err) {
  const message = err && typeof err.message === 'string' ? err.message : 'Erro interno.';
  return { error: message };
}

async function startServer({ staticDir, dbPath }) {
  const db = openDb(dbPath);
  await migrate(db);

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));
  app.use((req, res, next) => {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https:; media-src blob: https:; connect-src 'self' https:; frame-src https://www.youtube-nocookie.com https://www.youtube.com"
    );
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/analyzer', analyzerRoutes({ db }));

  app.use((req, res, next) => {
    const p = String(req.path || '');
    if (p.startsWith('/node_modules/') || p === '/package.json' || p === '/package-lock.json' || p.startsWith('/src/')) {
      res.status(404).end();
      return;
    }
    next();
  });

  app.use(express.static(staticDir, { extensions: ['html'] }));

  app.get('*', (_req, res) => {
    res.sendFile(path.join(staticDir, 'index.html'));
  });

  const server = await new Promise((resolve, reject) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
    s.on('error', reject);
  });

  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : null;
  if (!port) throw new Error('Falha ao iniciar servidor.');

  server.on('clientError', () => {
  });

  app.use((err, _req, res, _next) => {
    res.status(500).json(toErrorPayload(err));
  });

  return {
    port,
    async close() {
      await new Promise((resolve) => server.close(() => resolve()));
      await closeDb(db);
    }
  };
}

module.exports = {
  startServer
};
