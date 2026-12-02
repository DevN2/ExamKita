const express = require('express');
const router = express.Router();
const monitoringController = require('./monitoring.controller');
const authenticateToken = require('../../middleware/auth');
const requireRole = require('../../middleware/role');

router.use(authenticateToken);

router.post('/sessions/:id/violations', monitoringController.reportViolation);

router.post('/sessions/:id/captures', monitoringController.saveCapture);

router.get('/exams/:id/monitor', requireRole(['ADMIN', 'PENYELENGGARA']), monitoringController.getExamMonitoring);

module.exports = router;
