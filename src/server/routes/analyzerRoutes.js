const express = require('express');
const { createAnalyzerController } = require('../controllers/analyzerController');

function analyzerRoutes({ db }) {
  const router = express.Router();
  const controller = createAnalyzerController({ db });

  router.post('/analyze', (req, res, next) => controller.analyze(req, res).catch(next));
  router.post('/optimize', (req, res, next) => controller.optimize(req, res).catch(next));
  router.get('/history', (req, res, next) => controller.history(req, res).catch(next));
  router.get('/saved', (req, res, next) => controller.listSaved(req, res).catch(next));
  router.get('/saved/:id', (req, res, next) => controller.getSaved(req, res).catch(next));
  router.post('/save', (req, res, next) => controller.save(req, res).catch(next));

  return router;
}

module.exports = {
  analyzerRoutes
};
