const express = require('express');
const router = express.Router();
const soalController = require('./soal.controller');
const authenticateToken = require('../../middleware/auth');
const requireRole = require('../../middleware/role');

// Guard khusus Penyelenggara & Admin untuk kelola soal dan ujian
const guardPenyelenggara = [authenticateToken, requireRole(['ADMIN', 'PENYELENGGARA'])];

// Kelola Ujian
router.post('/exams', guardPenyelenggara, soalController.createExam);
router.get('/exams', guardPenyelenggara, soalController.getExams);
router.get('/exams/:id', guardPenyelenggara, soalController.getExamById);
router.put('/exams/:id', guardPenyelenggara, soalController.updateExam);
router.delete('/exams/:id', guardPenyelenggara, soalController.deleteExam);

// Kelola Soal
router.post('/exams/:id/questions', guardPenyelenggara, soalController.addQuestion);
router.post('/exams/:id/questions/import', guardPenyelenggara, soalController.importQuestions);
router.put('/questions/:id', guardPenyelenggara, soalController.updateQuestion);
router.delete('/questions/:id', guardPenyelenggara, soalController.deleteQuestion);
router.post('/questions/:id/media', guardPenyelenggara, soalController.upload.single('media'), soalController.uploadQuestionMedia);

// Pembatalan Sesi (T3)
router.post('/sessions/:id/cancel', guardPenyelenggara, soalController.cancelSession);

module.exports = router;
