const express = require('express');
const router = express.Router();
const soalController = require('./soal.controller');
const authenticateToken = require('../../middleware/auth');
const requireRole = require('../../middleware/role');

// Guard untuk Admin & Penyelenggara (kelola & lihat ujian, batalkan sesi)
const guardPenyelenggara = [authenticateToken, requireRole(['ADMIN', 'PENYELENGGARA'])];

// Guard khusus Penyelenggara / Guru (Admin tidak diperbolehkan menambah/mengelola soal)
const guardGuruOnly = [authenticateToken, requireRole(['PENYELENGGARA'])];

// Kelola Ujian
router.post('/exams', guardPenyelenggara, soalController.createExam);
router.get('/exams', guardPenyelenggara, soalController.getExams);
router.get('/exams/:id', guardPenyelenggara, soalController.getExamById);
router.put('/exams/:id', guardPenyelenggara, soalController.updateExam);
router.delete('/exams/:id', guardPenyelenggara, soalController.deleteExam);

// Kelola Soal (Khusus Penyelenggara / Guru)
router.post('/exams/:id/questions', guardGuruOnly, soalController.addQuestion);
router.post('/exams/:id/questions/import', guardGuruOnly, soalController.importQuestions);
router.put('/questions/:id', guardGuruOnly, soalController.updateQuestion);
router.delete('/questions/:id', guardGuruOnly, soalController.deleteQuestion);
router.post('/questions/:id/media', guardGuruOnly, soalController.upload.single('media'), soalController.uploadQuestionMedia);

// Pembatalan Sesi (T3)
router.post('/sessions/:id/cancel', guardPenyelenggara, soalController.cancelSession);

module.exports = router;
