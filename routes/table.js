const express = require('express');
const { body } = require('express-validator');
const tableController = require('../controllers/tableController');
const { requireSession } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(requireSession);

router.post('/',
  [
    body('name').isString().bail().trim().notEmpty().withMessage('Table name is required'),
    body('databaseId').isInt().withMessage('Valid database ID is required'),
    body('columns').custom((value) => Array.isArray(value) || (value !== null && typeof value === 'object')).withMessage('Columns definition is required')
  ],
  tableController.createTable
);

router.get('/', tableController.getTables);
router.get('/:id', tableController.getTableById);
router.delete('/:id', tableController.deleteTable);

module.exports = router;
