const express = require('express');
const router = express.Router();
const monitoringController = require('./monitoring.controller');
const authenticateToken = require('../../middleware/auth');
const requireRole = require('../../middleware/role');

router.use(authenticateToken);

// Peserta mengirim pelanggaran (FR-04)
router.post('/sessions/:id/violations', monitoringController.reportViolation);

// Peserta mengirim tangkapan kamera berkala
router.post('/sessions/:id/captures', monitoringController.saveCapture);

// Penyelenggara & Admin memonitor ujian secara realtime
router.get('/exams/:id/monitor', requireRole(['ADMIN', 'PENYELENGGARA']), monitoringController.getExamMonitoring);

module.exports = router;
