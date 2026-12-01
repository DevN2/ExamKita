const express = require('express');
const router = express.Router();
const nilaiController = require('./nilai.controller');
const authenticateToken = require('../../middleware/auth');
const requireRole = require('../../middleware/role');

router.use(authenticateToken);

router.get('/sessions/:id/score', requireRole(['ADMIN', 'PENYELENGGARA']), nilaiController.getSessionScore);

router.delete('/sessions/:id', requireRole(['ADMIN', 'PENYELENGGARA']), nilaiController.deleteSession);

router.put('/answers/:id/grade', requireRole(['ADMIN', 'PENYELENGGARA']), nilaiController.gradeEssayAnswer);

router.get('/exams/:id/report', requireRole(['ADMIN', 'PENYELENGGARA']), nilaiController.exportExamReport);

router.get('/my-results', requireRole(['PESERTA', 'ADMIN']), nilaiController.getMyResults);

module.exports = router;
