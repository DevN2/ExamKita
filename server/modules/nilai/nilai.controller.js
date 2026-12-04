const fs = require('fs');
const path = require('path');
const db = require('../../db/db');
const { emitToExam, emitGlobal } = require('../../sockets/monitoring');
const { finalizeExpiredSessions } = require('../ujian/ujian.controller');

async function getSessionScore(req, res) {
  try {
    await db.ensureViolationImageColumn();
    const sessionId = req.params.id;

    const sessions = await db.query(
      `SELECT s.*, e.title as exam_title, e.created_by as exam_created_by, u.name as student_name, u.email as student_email
       FROM exam_sessions s
       JOIN exams e ON s.exam_id = e.id
       JOIN users u ON s.user_id = u.id
       WHERE s.id = ?`,
      [sessionId]
    );

    if (sessions.length === 0) {
      return res.status(404).json({ success: false, message: 'Sesi tidak ditemukan.' });
    }

    const session = sessions[0];
    if (req.user.role === 'PENYELENGGARA' && Number(session.exam_created_by) !== Number(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Akses ditolak: Anda bukan pembuat ujian ini.' });
    }

    const answers = await db.query(
      `SELECT q.id as question_id, q.question_text, q.question_type, q.weight,
              q.choices, q.correct_answer,
              a.id as answer_id, a.student_answer, a.is_correct, a.essay_score, a.graded_at
       FROM questions q
       LEFT JOIN answers a ON a.question_id = q.id AND a.session_id = ?
       WHERE q.exam_id = ?
       ORDER BY q.order_index ASC, q.id ASC`,
      [sessionId, session.exam_id]
    );

    const violations = await db.query(
      `SELECT v.id, v.violation_type, v.occurred_at, v.notes,
              COALESCE(
                v.image_url,
                (SELECT c.image_url
                 FROM captures c
                 WHERE c.session_id = v.session_id
                   AND ABS(TIMESTAMPDIFF(SECOND, c.captured_at, v.occurred_at)) <= 20
                 ORDER BY ABS(TIMESTAMPDIFF(SECOND, c.captured_at, v.occurred_at)) ASC, c.id DESC
                 LIMIT 1)
              ) as image_url
       FROM violations v
       WHERE v.session_id = ?
       ORDER BY v.occurred_at DESC, v.id DESC`,
      [sessionId]
    );

    const captures = await db.query(
      `SELECT id, capture_type, image_url, captured_at
       FROM captures
       WHERE session_id = ?
       ORDER BY captured_at DESC, id DESC
       LIMIT 20`,
      [sessionId]
    );

    const captureCountRows = await db.query(
      'SELECT COUNT(*) as total FROM captures WHERE session_id = ?',
      [sessionId]
    );
    const totalCaptures = captureCountRows[0] ? Number(captureCountRows[0].total) : captures.length;

    return res.json({
      success: true,
      data: {
        session,
        answers,
        violations,
        captures,
        totalCaptures
      }
    });
  } catch (error) {
    console.error('Get session score error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat data nilai.' });
  }
}

async function gradeEssayAnswer(req, res) {
  try {
    const answerId = req.params.id;
    const { essay_score, session_id, question_id } = req.body;

    const parsedScore = parseFloat(essay_score);
    const numericScore = isNaN(parsedScore) ? NaN : Math.round(parsedScore);
    if (isNaN(numericScore) || numericScore < 0) {
      return res.status(400).json({ success: false, message: 'Nilai esai harus berupa angka bulat valid >= 0.' });
    }

    let answers = [];
    if (answerId && answerId !== '0' && answerId !== 'null') {
      answers = await db.query(
        `SELECT a.*, q.weight, q.exam_id, e.created_by as exam_created_by, s.id as session_id, s.user_id
         FROM answers a
         JOIN questions q ON a.question_id = q.id
         JOIN exams e ON q.exam_id = e.id
         JOIN exam_sessions s ON a.session_id = s.id
         WHERE a.id = ?`,
        [answerId]
      );
    }

    let targetAnswerId = answers.length > 0 ? answers[0].id : null;
    let sessionId;
    let examId;
    let examCreatedBy;
    let studentUserId;
    let questionWeight;

    if (answers.length > 0) {
      sessionId = answers[0].session_id;
      examId = answers[0].exam_id;
      examCreatedBy = answers[0].exam_created_by;
      studentUserId = answers[0].user_id;
      questionWeight = answers[0].weight;
    } else if (session_id && question_id) {
      const meta = await db.query(
        `SELECT s.id as session_id, s.exam_id, e.created_by as exam_created_by, s.user_id, q.weight
         FROM exam_sessions s
         JOIN exams e ON s.exam_id = e.id
         JOIN questions q ON q.id = ? AND q.exam_id = s.exam_id
         WHERE s.id = ?`,
        [question_id, session_id]
      );
      if (meta.length === 0) {
        return res.status(404).json({ success: false, message: 'Sesi atau soal tidak ditemukan.' });
      }
      sessionId = meta[0].session_id;
      examId = meta[0].exam_id;
      examCreatedBy = meta[0].exam_created_by;
      studentUserId = meta[0].user_id;
      questionWeight = meta[0].weight;

      if (req.user.role === 'PENYELENGGARA' && Number(examCreatedBy) !== Number(req.user.id)) {
        return res.status(403).json({ success: false, message: 'Akses ditolak: Anda bukan pembuat ujian ini.' });
      }

      if (numericScore > questionWeight) {
        return res.status(400).json({
          success: false,
          message: `Nilai esai (${numericScore}) tidak boleh melebihi bobot soal (${questionWeight}).`
        });
      }

      await db.query(
        `INSERT INTO answers (session_id, question_id, student_answer, essay_score, graded_by, graded_at)
         VALUES (?, ?, '', ?, ?, NOW())
         ON DUPLICATE KEY UPDATE essay_score = VALUES(essay_score), graded_by = VALUES(graded_by), graded_at = NOW()`,
        [sessionId, question_id, numericScore, req.user.id]
      );
      const inserted = await db.query(
        'SELECT id FROM answers WHERE session_id = ? AND question_id = ? LIMIT 1',
        [sessionId, question_id]
      );
      targetAnswerId = inserted[0] ? inserted[0].id : null;
    } else {
      return res.status(404).json({ success: false, message: 'Jawaban tidak ditemukan.' });
    }

    if (req.user.role === 'PENYELENGGARA' && Number(examCreatedBy) !== Number(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Akses ditolak: Anda bukan pembuat ujian ini.' });
    }

    if (numericScore > questionWeight) {
      return res.status(400).json({
        success: false,
        message: `Nilai esai (${numericScore}) tidak boleh melebihi bobot soal (${questionWeight}).`
      });
    }

    if (answers.length > 0) {
      await db.query(
        `UPDATE answers 
         SET essay_score = ?, graded_by = ?, graded_at = NOW()
         WHERE id = ?`,
        [numericScore, req.user.id, targetAnswerId]
      );
    }

    const allQuestions = await db.query('SELECT * FROM questions WHERE exam_id = ?', [examId]);
    const allAnswers = await db.query('SELECT * FROM answers WHERE session_id = ?', [sessionId]);

    const ansMap = {};
    for (const a of allAnswers) {
      ansMap[a.question_id] = a;
    }

    let totalWeight = 0;
    let earnedPoints = 0;
    let anyUngradedEssay = false;

    for (const q of allQuestions) {
      totalWeight += q.weight;
      const ans = ansMap[q.id];

      if (q.question_type === 'MULTIPLE_CHOICE') {
        if (ans && ans.is_correct) {
          earnedPoints += q.weight;
        }
      } else if (q.question_type === 'ESSAY') {
        if (ans && ans.essay_score !== null && ans.essay_score !== undefined) {
          earnedPoints += parseFloat(ans.essay_score);
        } else {
          anyUngradedEssay = true;
        }
      }
    }

    const calculatedFinalScore = totalWeight > 0 ? Math.round((earnedPoints / totalWeight) * 100) : 0;
    const newStatus = anyUngradedEssay ? 'UNDER_REVIEW' : 'GRADED';
    const storedFinalScore = anyUngradedEssay ? null : calculatedFinalScore;

    await db.query(
      `UPDATE exam_sessions 
       SET final_score = ?, status = ?
       WHERE id = ?`,
      [storedFinalScore, newStatus, sessionId]
    );

    const updatePayload = {
      examId,
      sessionId,
      userId: studentUserId,
      status: newStatus,
      finalScore: storedFinalScore
    };
    emitToExam(examId, 'session:update', updatePayload);
    emitGlobal('session:update', updatePayload);

    return res.json({
      success: true,
      message: 'Nilai esai berhasil disimpan.',
      data: {
        answerId: targetAnswerId,
        sessionStatus: newStatus,
        finalScore: storedFinalScore
      }
    });
  } catch (error) {
    console.error('Grade essay error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan nilai esai.' });
  }
}

async function exportExamReport(req, res) {
  try {
    const examId = req.params.id;

    const exams = await db.query('SELECT * FROM exams WHERE id = ?', [examId]);
    if (exams.length === 0) {
      return res.status(404).json({ success: false, message: 'Ujian tidak ditemukan.' });
    }
    const exam = exams[0];
    if (req.user.role === 'PENYELENGGARA' && Number(exam.created_by) !== Number(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Akses ditolak: Anda bukan pembuat ujian ini.' });
    }

    await finalizeExpiredSessions({ examId });

    const results = await db.query(
      `SELECT s.id, u.name as student_name, u.email as student_email, s.status,
              s.started_at, s.submitted_at, s.final_score,
              (SELECT COUNT(*) FROM violations v WHERE v.session_id = s.id) as total_violations
       FROM exam_sessions s
       JOIN users u ON s.user_id = u.id
       WHERE s.exam_id = ?
       ORDER BY s.final_score DESC, u.name ASC`,
      [examId]
    );

    let csvContent = '\uFEFF';
    csvContent += `Laporan Hasil Ujian: ${exam.title}\n`;
    csvContent += `Durasi: ${exam.duration_minutes} Menit | Waktu Dibuat: ${new Date().toLocaleString('id-ID')}\n\n`;
    csvContent += 'No,Nama Peserta,Email,Status Ujian,Waktu Mulai,Waktu Selesai,Jumlah Pelanggaran,Nilai Akhir\n';

    results.forEach((row, index) => {
      const started = row.started_at ? new Date(row.started_at).toLocaleString('id-ID') : '-';
      const submitted = row.submitted_at ? new Date(row.submitted_at).toLocaleString('id-ID') : '-';
      const score = row.final_score !== null ? Math.round(Number(row.final_score)) : (row.status === 'UNDER_REVIEW' ? 'Perlu Koreksi Esai' : '-');

      csvContent += `${index + 1},"${row.student_name}","${row.student_email}","${row.status}","${started}","${submitted}",${row.total_violations},"${score}"\n`;
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="Rekap_Ujian_${examId}_${Date.now()}.csv"`);
    return res.send(csvContent);
  } catch (error) {
    console.error('Export report error:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengunduh laporan rekapitulasi.' });
  }
}

async function getMyResults(req, res) {
  try {
    const userId = req.user.id;
    await finalizeExpiredSessions({ userId });

    const results = await db.query(
      `SELECT s.id as session_id, s.status, s.started_at, s.submitted_at, s.final_score,
              e.id as exam_id, e.title as exam_title, e.duration_minutes,
              (SELECT COALESCE(SUM(CASE WHEN q.question_type = 'MULTIPLE_CHOICE' AND a.is_correct = 1 THEN q.weight ELSE 0 END), 0)
               FROM questions q LEFT JOIN answers a ON a.question_id = q.id AND a.session_id = s.id
               WHERE q.exam_id = e.id) as pg_score,
              (SELECT COALESCE(SUM(CASE WHEN q.question_type = 'MULTIPLE_CHOICE' THEN q.weight ELSE 0 END), 0)
               FROM questions q WHERE q.exam_id = e.id) as pg_max,
              (SELECT COALESCE(SUM(CASE WHEN q.question_type = 'ESSAY' AND a.essay_score IS NOT NULL THEN a.essay_score ELSE 0 END), 0)
               FROM questions q LEFT JOIN answers a ON a.question_id = q.id AND a.session_id = s.id
               WHERE q.exam_id = e.id) as essay_score,
              (SELECT COALESCE(SUM(CASE WHEN q.question_type = 'ESSAY' THEN q.weight ELSE 0 END), 0)
               FROM questions q WHERE q.exam_id = e.id) as essay_max,
              (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id AND q.question_type = 'ESSAY') as essay_count,
              (SELECT COUNT(*) FROM questions q LEFT JOIN answers a ON a.question_id = q.id AND a.session_id = s.id
               WHERE q.exam_id = e.id AND q.question_type = 'ESSAY' AND a.essay_score IS NULL) as ungraded_essay_count
       FROM exam_sessions s
       JOIN exams e ON s.exam_id = e.id
       WHERE s.user_id = ? AND s.status IN ('SUBMITTED', 'UNDER_REVIEW', 'GRADED')
       ORDER BY s.submitted_at DESC`,
      [userId]
    );

    return res.json({
      success: true,
      data: results
    });
  } catch (error) {
    console.error('Get my results error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat hasil ujian.' });
  }
}

module.exports = {
  getSessionScore,
  gradeEssayAnswer,
  exportExamReport,
  getMyResults,
  deleteSession
};

async function deleteSession(req, res) {
  try {
    const sessionId = req.params.id;

    const sessions = await db.query(
      'SELECT s.id, s.exam_id, s.user_id, s.status, e.created_by FROM exam_sessions s JOIN exams e ON s.exam_id = e.id WHERE s.id = ?',
      [sessionId]
    );

    if (sessions.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Sesi ujian peserta tidak ditemukan.'
      });
    }

    const session = sessions[0];
    if (req.user.role === 'PENYELENGGARA' && Number(session.created_by) !== Number(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak: Anda bukan pembuat ujian ini.'
      });
    }

    await db.ensureViolationImageColumn();

    const captures = await db.query(
      'SELECT image_url FROM captures WHERE session_id = ?',
      [sessionId]
    );

    const violationCaptures = await db.query(
      'SELECT image_url FROM violations WHERE session_id = ? AND image_url IS NOT NULL',
      [sessionId]
    );

    await db.query('DELETE FROM exam_sessions WHERE id = ?', [sessionId]);

    const capturesDir = path.join(__dirname, '../../uploads/captures');
    const fileNamesToDelete = new Set();
    for (const cap of [...captures, ...violationCaptures]) {
      if (cap.image_url) {
        fileNamesToDelete.add(path.basename(cap.image_url));
      }
    }
    for (const fileName of fileNamesToDelete) {
      const filePath = path.join(capturesDir, fileName);
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (fileErr) {
          console.warn('Gagal menghapus file capture:', filePath, fileErr.message);
        }
      }
    }

    const deletePayload = {
      examId: session.exam_id,
      sessionId: Number(sessionId),
      userId: session.user_id,
      deleted: true
    };
    emitToExam(session.exam_id, 'session:update', deletePayload);
    emitGlobal('session:update', deletePayload);

    return res.json({
      success: true,
      message: 'Jawaban dan sesi ujian peserta berhasil dihapus.'
    });
  } catch (error) {
    console.error('Delete session error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal menghapus jawaban peserta.'
    });
  }
}
