import express = require('express');
import { body } from 'express-validator';
import * as databaseController from '../controllers/databaseController';
import { requireSession } from '../middleware/authMiddleware';

const router = express.Router();

router.use(requireSession);

router.post('/',
  [
    body('name').notEmpty().trim().withMessage('Database name is required')
  ],
  databaseController.createDatabase
);

router.get('/', databaseController.getDatabases);
router.get('/stats', databaseController.getDatabaseStats);
router.get('/:id', databaseController.getDatabaseById);
router.delete('/:id', databaseController.deleteDatabase);

export default router;
