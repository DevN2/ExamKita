const express = require('express');
const router = express.Router();
const authController = require('./auth.controller');
const authenticateToken = require('../../middleware/auth');

router.post('/login', authController.login);
router.post('/register', authController.register);
router.get('/me', authenticateToken, authController.getProfile);

module.exports = router;
