const express = require('express');
const apiKeyController = require('../controllers/apiKeyController');
const { requireSession } = require('../middleware/authMiddleware');

const router = express.Router();

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
}, requireSession);

router.post('/', apiKeyController.generateApiKey);
router.get('/', apiKeyController.getApiKeys);
router.get('/tables', apiKeyController.getGrantTables);
router.delete('/:id', apiKeyController.revokeApiKey);

module.exports = router;
