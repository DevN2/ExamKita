const express = require('express');
const router = express.Router();
const nilaiController = require('./nilai.controller');
const authenticateToken = require('../../middleware/auth');
const requireRole = require('../../middleware/role');

router.use(authenticateToken);

// Detail nilai sesi ujian (Penyelenggara & Admin)
router.get('/sessions/:id/score', requireRole(['ADMIN', 'PENYELENGGARA']), nilaiController.getSessionScore);

// Hapus sesi & jawaban peserta yang sudah mengirim (Penyelenggara & Admin)
router.delete('/sessions/:id', requireRole(['ADMIN', 'PENYELENGGARA']), nilaiController.deleteSession);

// Koreksi esai manual
router.put('/answers/:id/grade', requireRole(['ADMIN', 'PENYELENGGARA']), nilaiController.gradeEssayAnswer);

// Unduh laporan rekapitulasi ujian (CSV / Excel)
router.get('/exams/:id/report', requireRole(['ADMIN', 'PENYELENGGARA']), nilaiController.exportExamReport);

// Hasil ujian saya (Peserta)
router.get('/my-results', requireRole(['PESERTA', 'ADMIN']), nilaiController.getMyResults);

module.exports = router;
