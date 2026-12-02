const express = require('express');
const router = express.Router();
const ujianController = require('./ujian.controller');
const authenticateToken = require('../../middleware/auth');
const requireRole = require('../../middleware/role');

// Peserta & Admin
router.use(authenticateToken);

// Daftar ujian peserta
router.get('/my-exams', ujianController.getMyExams);

// Memulai ujian
router.post('/exams/:id/start', requireRole(['PESERTA', 'ADMIN']), ujianController.startExam);

// Autosave jawaban
router.put('/sessions/:id/answers', requireRole(['PESERTA', 'ADMIN']), ujianController.saveAnswers);

// Submit ujian
router.post('/sessions/:id/submit', requireRole(['PESERTA', 'ADMIN']), ujianController.submitExam);

module.exports = router;
