const db = require('../../db/db');
const { emitToExam } = require('../../sockets/monitoring');

// 1. Ambil Detail Nilai & Jawaban Sesi Ujian (untuk Penyelenggara Mengoreksi)
async function getSessionScore(req, res) {
  try {
    const sessionId = req.params.id;

    const sessions = await db.query(
      `SELECT s.*, e.title as exam_title, u.name as student_name, u.email as student_email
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

    // Ambil semua soal dan jawaban peserta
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

    // Ambil log pelanggaran untuk sesi ini
    const violations = await db.query(
      `SELECT id, violation_type, occurred_at, notes
       FROM violations
       WHERE session_id = ?
       ORDER BY occurred_at ASC`,
      [sessionId]
    );

    return res.json({
      success: true,
      data: {
        session,
        answers,
        violations
      }
    });
  } catch (error) {
    console.error('Get session score error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat data nilai.' });
  }
}

// 2. Beri Nilai Esai Manual (PUT /api/answers/:id/grade - T10 manualGradingSaved)
async function gradeEssayAnswer(req, res) {
  try {
    const answerId = req.params.id;
    const { essay_score } = req.body;

    const numericScore = parseFloat(essay_score);
    if (isNaN(numericScore) || numericScore < 0) {
      return res.status(400).json({ success: false, message: 'Nilai esai harus berupa angka valid >= 0.' });
    }

    // Ambil answer dan bobot soal
    const answers = await db.query(
      `SELECT a.*, q.weight, q.exam_id, s.id as session_id
       FROM answers a
       JOIN questions q ON a.question_id = q.id
       JOIN exam_sessions s ON a.session_id = s.id
       WHERE a.id = ?`,
      [answerId]
    );

    if (answers.length === 0) {
      return res.status(404).json({ success: false, message: 'Jawaban tidak ditemukan.' });
    }

    const answer = answers[0];
    if (numericScore > answer.weight) {
      return res.status(400).json({
        success: false,
        message: `Nilai esai (${numericScore}) tidak boleh melebihi bobot soal (${answer.weight}).`
      });
    }

    // Update nilai jawaban esai
    await db.query(
      `UPDATE answers 
       SET essay_score = ?, graded_by = ?, graded_at = NOW()
       WHERE id = ?`,
      [numericScore, req.user.id, answerId]
    );

    // Hitung ulang total nilai untuk sesi ini
    const sessionId = answer.session_id;
    const allQuestions = await db.query('SELECT * FROM questions WHERE exam_id = ?', [answer.exam_id]);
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

    const calculatedFinalScore = totalWeight > 0 ? ((earnedPoints / totalWeight) * 100).toFixed(2) : 0;
    const newStatus = anyUngradedEssay ? 'UNDER_REVIEW' : 'GRADED';

    await db.query(
      `UPDATE exam_sessions 
       SET final_score = ?, status = ?
       WHERE id = ?`,
      [calculatedFinalScore, newStatus, sessionId]
    );

    emitToExam(answer.exam_id, 'session:update', {
      sessionId,
      status: newStatus,
      finalScore: calculatedFinalScore
    });

    return res.json({
      success: true,
      message: 'Nilai esai berhasil disimpan.',
      data: {
        sessionStatus: newStatus,
        finalScore: calculatedFinalScore
      }
    });
  } catch (error) {
    console.error('Grade essay error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan nilai esai.' });
  }
}

// 3. Unduh Laporan Rekapitulasi Ujian (Excel / CSV)
async function exportExamReport(req, res) {
  try {
    const examId = req.params.id;

    const exams = await db.query('SELECT * FROM exams WHERE id = ?', [examId]);
    if (exams.length === 0) {
      return res.status(404).json({ success: false, message: 'Ujian tidak ditemukan.' });
    }
    const exam = exams[0];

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

    // Buat format CSV dengan UTF-8 BOM agar langsung rapi di Excel
    let csvContent = '\uFEFF';
    csvContent += `Laporan Hasil Ujian: ${exam.title}\n`;
    csvContent += `Durasi: ${exam.duration_minutes} Menit | Waktu Dibuat: ${new Date().toLocaleString('id-ID')}\n\n`;
    csvContent += 'No,Nama Peserta,Email,Status Ujian,Waktu Mulai,Waktu Selesai,Jumlah Pelanggaran,Nilai Akhir\n';

    results.forEach((row, index) => {
      const started = row.started_at ? new Date(row.started_at).toLocaleString('id-ID') : '-';
      const submitted = row.submitted_at ? new Date(row.submitted_at).toLocaleString('id-ID') : '-';
      const score = row.final_score !== null ? row.final_score : (row.status === 'UNDER_REVIEW' ? 'Perlu Koreksi Esai' : '-');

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

// 4. Halaman Nilai Peserta (Nilai Saya)
async function getMyResults(req, res) {
  try {
    const userId = req.user.id;

    const results = await db.query(
      `SELECT s.id as session_id, s.status, s.started_at, s.submitted_at, s.final_score,
              e.id as exam_id, e.title as exam_title, e.duration_minutes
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

// 5. Hapus Jawaban Peserta (DELETE /api/sessions/:id/answers)
// Admin & Penyelenggara dapat menghapus jawaban peserta yang sudah submit
// dan mereset sesi agar bisa dikerjakan ulang
async function deleteSessionAnswers(req, res) {
  try {
    const sessionId = req.params.id;

    // Cek keberadaan sesi
    const sessions = await db.query(
      `SELECT s.*, e.title as exam_title, u.name as student_name
       FROM exam_sessions s
       JOIN exams e ON s.exam_id = e.id
       JOIN users u ON s.user_id = u.id
       WHERE s.id = ?`,
      [sessionId]
    );

    if (sessions.length === 0) {
      return res.status(404).json({ success: false, message: 'Sesi ujian tidak ditemukan.' });
    }

    const session = sessions[0];

    // Hanya bisa hapus jawaban sesi yang sudah dikirim
    if (!['SUBMITTED', 'UNDER_REVIEW', 'GRADED'].includes(session.status)) {
      return res.status(400).json({
        success: false,
        message: `Tidak dapat menghapus jawaban karena status sesi masih '${session.status}'. Hanya sesi yang sudah dikirim (SUBMITTED/UNDER_REVIEW/GRADED) yang bisa dihapus.`
      });
    }

    // Hapus semua jawaban peserta untuk sesi ini
    await db.query('DELETE FROM answers WHERE session_id = ?', [sessionId]);

    // Reset status sesi kembali ke CANCELLED agar peserta tidak bisa langsung masuk kembali
    // tanpa izin penyelenggara
    await db.query(
      `UPDATE exam_sessions 
       SET status = 'CANCELLED', final_score = NULL, submitted_at = NULL
       WHERE id = ?`,
      [sessionId]
    );

    // Emit realtime update
    emitToExam(session.exam_id, 'session:update', {
      sessionId,
      status: 'CANCELLED',
      finalScore: null
    });

    return res.json({
      success: true,
      message: `Jawaban peserta "${session.student_name}" pada ujian "${session.exam_title}" berhasil dihapus. Sesi telah dibatalkan.`,
      data: {
        sessionId,
        studentName: session.student_name,
        examTitle: session.exam_title,
        newStatus: 'CANCELLED'
      }
    });
  } catch (error) {
    console.error('Delete session answers error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menghapus jawaban peserta.' });
  }
}

module.exports = {
  getSessionScore,
  gradeEssayAnswer,
  exportExamReport,
  getMyResults,
  deleteSessionAnswers
};
