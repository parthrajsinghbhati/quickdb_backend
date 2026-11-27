import express = require('express');
import * as dataController from '../controllers/dataController';
import { authenticateRecordRequest } from '../middleware/authMiddleware';

const router = express.Router();

router.use('/:tableId/records', authenticateRecordRequest);

// CRUD operations for records in a table
router.post('/:tableId/records', dataController.createRecord);
router.get('/:tableId/records', dataController.getRecords);
router.get('/:tableId/records/:id', dataController.getRecordById);
router.put('/:tableId/records/:id', dataController.updateRecord);
router.delete('/:tableId/records/:id', dataController.deleteRecord);

export default router;
