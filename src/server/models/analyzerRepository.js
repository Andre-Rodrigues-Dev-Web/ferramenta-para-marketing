const { all, get, run } = require('./db');

async function addHistory(db, { niche, platform, engagementLevel }) {
  await run(
    db,
    `INSERT INTO analysis_history (created_at, niche, platform, engagement_level)
     VALUES (?, ?, ?, ?)`,
    [new Date().toISOString(), niche, platform, engagementLevel]
  );
}

async function listHistory(db, limit = 30) {
  const rows = await all(
    db,
    `SELECT id, created_at, niche, platform, engagement_level
     FROM analysis_history
     ORDER BY id DESC
     LIMIT ?`,
    [limit]
  );
  return rows.map((r) => ({
    id: r.id,
    ts: r.created_at,
    niche: r.niche,
    platform: r.platform,
    engagementLevel: r.engagement_level
  }));
}

async function saveAnalysis(db, { niche, platform, engagementLevel, data }) {
  const json = JSON.stringify(data);
  const result = await run(
    db,
    `INSERT INTO analyses (created_at, niche, platform, engagement_level, data_json)
     VALUES (?, ?, ?, ?, ?)`,
    [new Date().toISOString(), niche, platform, engagementLevel, json]
  );
  return result.lastID;
}

async function listSaved(db, limit = 20) {
  const rows = await all(
    db,
    `SELECT id, created_at, niche, platform, engagement_level
     FROM analyses
     ORDER BY id DESC
     LIMIT ?`,
    [limit]
  );
  return rows.map((r) => ({
    id: r.id,
    ts: r.created_at,
    niche: r.niche,
    platform: r.platform,
    engagementLevel: r.engagement_level
  }));
}

async function getSavedById(db, id) {
  const row = await get(
    db,
    `SELECT id, created_at, niche, platform, engagement_level, data_json
     FROM analyses
     WHERE id = ?`,
    [id]
  );
  if (!row) return null;
  return {
    id: row.id,
    ts: row.created_at,
    niche: row.niche,
    platform: row.platform,
    engagementLevel: row.engagement_level,
    data: JSON.parse(row.data_json)
  };
}

module.exports = {
  addHistory,
  listHistory,
  saveAnalysis,
  listSaved,
  getSavedById
};

