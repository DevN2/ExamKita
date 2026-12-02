const express = require('express');
const router = express.Router();
const usersController = require('./users.controller');
const authenticateToken = require('../../middleware/auth');
const requireRole = require('../../middleware/role');

router.use(authenticateToken);
router.use(requireRole(['ADMIN']));

router.get('/', usersController.getAllUsers);
router.post('/', usersController.createUser);
router.put('/:id/role', usersController.updateUserRole);
router.put('/:id/password', usersController.updateUserPassword);
router.delete('/:id', usersController.deleteUser);

module.exports = router;
