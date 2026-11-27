import express = require('express');
import * as apiKeyController from '../controllers/apiKeyController';
import { requireSession } from '../middleware/authMiddleware';

const router = express.Router();

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
}, requireSession);

router.post('/', apiKeyController.generateApiKey);
router.get('/', apiKeyController.getApiKeys);
router.get('/tables', apiKeyController.getGrantTables);
router.delete('/:id', apiKeyController.revokeApiKey);

export default router;
