const express = require('express');
const { body } = require('express-validator');
const authController = require('../controllers/authController');

const limit = require('../middleware/authRateLimit');
const { requireSession } = require('../middleware/authMiddleware');
const router = express.Router();
router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// Register route
router.post('/register',
  limit('register', 10),
  [
    body('name').notEmpty().trim().withMessage('Name is required'),
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('password').isString().bail().isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
  ],
  authController.register
);

// Login route
router.post('/login',
  [
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('password').isString().bail().notEmpty().withMessage('Password is required')
  ],
  limit('login', 30),
  authController.login
);

router.post('/logout', requireSession, authController.logout);

module.exports = router;