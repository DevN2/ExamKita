const express = require('express');
const router = express.Router();
const nilaiController = require('./nilai.controller');
const authenticateToken = require('../../middleware/auth');
const requireRole = require('../../middleware/role');

router.use(authenticateToken);

// Detail nilai sesi ujian (Penyelenggara & Admin)
router.get('/sessions/:id/score', requireRole(['ADMIN', 'PENYELENGGARA']), nilaiController.getSessionScore);

// Koreksi esai manual
router.put('/answers/:id/grade', requireRole(['ADMIN', 'PENYELENGGARA']), nilaiController.gradeEssayAnswer);

// Unduh laporan rekapitulasi ujian (CSV / Excel)
router.get('/exams/:id/report', requireRole(['ADMIN', 'PENYELENGGARA']), nilaiController.exportExamReport);

// Hapus jawaban peserta yang sudah dikirim (Admin & Penyelenggara)
router.delete('/sessions/:id/answers', requireRole(['ADMIN', 'PENYELENGGARA']), nilaiController.deleteSessionAnswers);

// Hasil ujian saya (Peserta)
router.get('/my-results', requireRole(['PESERTA', 'ADMIN']), nilaiController.getMyResults);

module.exports = router;
