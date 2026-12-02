const express = require('express');
const router = express.Router();
const ujianController = require('./ujian.controller');
const authenticateToken = require('../../middleware/auth');
const requireRole = require('../../middleware/role');

router.use(authenticateToken);

router.get('/my-exams', ujianController.getMyExams);

router.post('/exams/:id/start', requireRole(['PESERTA', 'ADMIN']), ujianController.startExam);

router.put('/sessions/:id/answers', requireRole(['PESERTA', 'ADMIN']), ujianController.saveAnswers);

router.post('/sessions/:id/submit', requireRole(['PESERTA', 'ADMIN']), ujianController.submitExam);

module.exports = router;
