const db = require('../../db/db');
const { emitToExam, emitGlobal } = require('../../sockets/monitoring');

async function finalizeExpiredSessions({ examId = null, userId = null } = {}) {
  try {
    let sql = `
      SELECT s.id
      FROM exam_sessions s
      JOIN exams e ON s.exam_id = e.id
      WHERE s.status = 'IN_PROGRESS'
        AND (
          e.end_time <= NOW()
          OR (s.started_at IS NOT NULL AND TIMESTAMPADD(MINUTE, e.duration_minutes, s.started_at) <= NOW())
        )
    `;
    const params = [];
    if (examId) {
      sql += ' AND s.exam_id = ?';
      params.push(examId);
    }
    if (userId) {
      sql += ' AND s.user_id = ?';
      params.push(userId);
    }

    const expiredRows = await db.query(sql, params);
    for (const row of expiredRows) {
      try {
        await autoSubmitSession(row.id);
      } catch (e) {}
    }
  } catch (err) {
    console.warn('Finalize expired sessions warning:', err.message);
  }
}

async function getMyExams(req, res) {
  try {
    const userId = req.user.id;
    await finalizeExpiredSessions({ userId });

    const exams = await db.query(
      `SELECT e.id, e.title, e.description, e.duration_minutes, e.start_time, e.end_time,
              u.name as creator_name,
              (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) as question_count,
              (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id AND q.question_type = 'MULTIPLE_CHOICE') as pg_count,
              (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id AND q.question_type = 'ESSAY') as essay_count,
              s.id as session_id, s.status as session_status, s.started_at, s.submitted_at, s.final_score
       FROM exams e
       JOIN users u ON e.created_by = u.id
       LEFT JOIN exam_sessions s ON s.exam_id = e.id AND s.user_id = ?
       ORDER BY e.start_time ASC`,
      [userId]
    );

    return res.json({
      success: true,
      data: exams
    });
  } catch (error) {
    console.error('Get my exams error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat daftar ujian.' });
  }
}

async function startExam(req, res) {
  try {
    await db.ensureShuffleChoicesColumn();
    const examId = req.params.id;
    const userId = req.user.id;

    const exams = await db.query('SELECT * FROM exams WHERE id = ?', [examId]);
    if (exams.length === 0) {
      return res.status(404).json({ success: false, message: 'Ujian tidak ditemukan.' });
    }
    const exam = exams[0];

    const now = new Date();
    const startTime = new Date(exam.start_time);
    const endTime = new Date(exam.end_time);

    if (now < startTime) {
      return res.status(400).json({
        success: false,
        message: 'Ujian belum dimulai. Jadwal mulai: ' + startTime.toLocaleString('id-ID')
      });
    }

    if (now > endTime) {
      return res.status(400).json({
        success: false,
        message: 'Jadwal pelaksanaan ujian telah berakhir.'
      });
    }

    const qCountRows = await db.query('SELECT COUNT(*) as total FROM questions WHERE exam_id = ?', [examId]);
    if (!qCountRows[0] || Number(qCountRows[0].total) === 0) {
      return res.status(400).json({
        success: false,
        message: 'Ujian ini belum memiliki soal. Silakan hubungi penyelenggara.'
      });
    }

    let sessions = await db.query(
      'SELECT * FROM exam_sessions WHERE exam_id = ? AND user_id = ?',
      [examId, userId]
    );

    let session;
    if (sessions.length === 0) {
      const insertResult = await db.query(
        `INSERT INTO exam_sessions (exam_id, user_id, status, started_at)
         VALUES (?, ?, 'IN_PROGRESS', NOW())`,
        [examId, userId]
      );
      const newSessions = await db.query('SELECT * FROM exam_sessions WHERE id = ?', [insertResult.insertId]);
      session = newSessions[0];
      emitToExam(examId, 'session:update', { sessionId: session.id, studentId: userId, status: 'IN_PROGRESS' });
    } else {
      session = sessions[0];
      if (['SUBMITTED', 'UNDER_REVIEW', 'GRADED'].includes(session.status)) {
        return res.status(400).json({
          success: false,
          message: 'Anda sudah menyelesaikan dan mengirim ujian ini (status: ' + session.status + ').'
        });
      }
      if (session.status === 'CANCELLED') {
        return res.status(400).json({
          success: false,
          message: 'Sesi ujian Anda telah dibatalkan oleh pengawas.'
        });
      }
      if (session.status === 'SCHEDULED') {
        await db.query(
          'UPDATE exam_sessions SET status = "IN_PROGRESS", started_at = NOW() WHERE id = ?',
          [session.id]
        );
        session.status = 'IN_PROGRESS';
        session.started_at = new Date();
        emitToExam(examId, 'session:update', { sessionId: session.id, studentId: userId, status: 'IN_PROGRESS' });
      }
    }

    const startedAtTime = new Date(session.started_at).getTime();
    const durationExpireTime = startedAtTime + (exam.duration_minutes * 60 * 1000);
    const expireTime = Math.min(durationExpireTime, endTime.getTime());
    const remainingSeconds = Math.max(0, Math.floor((expireTime - now.getTime()) / 1000));

    if (remainingSeconds <= 0) {
      await autoSubmitSession(session.id);
      return res.status(400).json({
        success: false,
        message: 'Waktu pengerjaan ujian telah habis.'
      });
    }

    let questions = await db.query(
      `SELECT id, question_text, question_type, media_url, media_type, weight, choices, order_index
       FROM questions
       WHERE exam_id = ?
       ORDER BY order_index ASC, id ASC`,
      [examId]
    );

    questions = questions.map((q) => {
      let choices = q.choices;
      if (typeof choices === 'string') {
        try { choices = JSON.parse(choices); } catch (e) { choices = []; }
      }
      if (exam.shuffle_choices && q.question_type === 'MULTIPLE_CHOICE' && Array.isArray(choices)) {
        choices = [...choices].sort(() => Math.random() - 0.5);
      }
      return { ...q, choices };
    });

    if (exam.shuffle_questions) {
      questions.sort(() => Math.random() - 0.5);
    }

    const existingAnswers = await db.query(
      'SELECT question_id, student_answer FROM answers WHERE session_id = ?',
      [session.id]
    );

    const answersMap = {};
    for (const a of existingAnswers) {
      answersMap[a.question_id] = a.student_answer;
    }

    const violationRows = await db.query(
      'SELECT COUNT(*) as total FROM violations WHERE session_id = ?',
      [session.id]
    );
    const existingViolationCount = violationRows[0] ? Number(violationRows[0].total) : 0;

    return res.json({
      success: true,
      message: 'Ujian berhasil dimulai.',
      data: {
        session: {
          id: session.id,
          status: session.status,
          started_at: session.started_at,
          remaining_seconds: remainingSeconds,
          violation_count: existingViolationCount
        },
        exam: {
          id: exam.id,
          title: exam.title,
          description: exam.description,
          duration_minutes: exam.duration_minutes,
          shuffle_questions: !!exam.shuffle_questions,
          shuffle_choices: !!exam.shuffle_choices
        },
        questions,
        answers: answersMap
      }
    });
  } catch (error) {
    console.error('Start exam error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memulai ujian.' });
  }
}

async function saveAnswers(req, res) {
  try {
    const sessionId = req.params.id;
    const { answers } = req.body;

    if (!Array.isArray(answers)) {
      return res.status(400).json({ success: false, message: 'Format jawaban tidak valid.' });
    }

    const sessions = await db.query('SELECT * FROM exam_sessions WHERE id = ?', [sessionId]);
    if (sessions.length === 0) {
      return res.status(404).json({ success: false, message: 'Sesi ujian tidak ditemukan.' });
    }

    const session = sessions[0];
    if (Number(session.user_id) !== Number(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak: Anda tidak berhak mengubah jawaban sesi ini.'
      });
    }
    if (session.status !== 'IN_PROGRESS') {
      return res.status(400).json({
        success: false,
        message: 'Tidak dapat menyimpan jawaban karena status sesi adalah ' + session.status
      });
    }

    for (const item of answers) {
      if (!item.questionId) continue;
      await db.query(
        `INSERT INTO answers (session_id, question_id, student_answer)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE student_answer = VALUES(student_answer), updated_at = NOW()`,
        [sessionId, item.questionId, item.answer || '']
      );
    }

    return res.json({
      success: true,
      message: 'Jawaban berhasil disimpan otomatis.'
    });
  } catch (error) {
    console.error('Autosave error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan jawaban.' });
  }
}

async function submitExam(req, res) {
  try {
    const sessionId = req.params.id;
    const sessions = await db.query('SELECT id, user_id FROM exam_sessions WHERE id = ?', [sessionId]);
    if (sessions.length === 0) {
      return res.status(404).json({ success: false, message: 'Sesi ujian tidak ditemukan.' });
    }
    if (Number(sessions[0].user_id) !== Number(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Akses ditolak: Sesi ujian ini bukan milik Anda.' });
    }

    const result = await autoSubmitSession(sessionId);

    return res.json({
      success: true,
      message: 'Ujian berhasil dikirim dan diselesaikan!',
      data: result
    });
  } catch (error) {
    console.error('Submit exam error:', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Gagal mengirim ujian.'
    });
  }
}

async function autoSubmitSession(sessionId) {
  const sessions = await db.query('SELECT * FROM exam_sessions WHERE id = ?', [sessionId]);
  if (sessions.length === 0) throw new Error('Sesi ujian tidak ditemukan.');

  const session = sessions[0];
  if (session.status !== 'IN_PROGRESS') {
    return { status: session.status, final_score: session.final_score };
  }

  const questions = await db.query('SELECT * FROM questions WHERE exam_id = ?', [session.exam_id]);
  const studentAnswers = await db.query('SELECT * FROM answers WHERE session_id = ?', [sessionId]);

  const answerMap = {};
  for (const a of studentAnswers) {
    answerMap[a.question_id] = a.student_answer;
  }

  let totalWeight = 0;
  let earnedScore = 0;
  let hasEssay = false;

  for (const q of questions) {
    totalWeight += q.weight;
    const ans = answerMap[q.id];

    if (q.question_type === 'MULTIPLE_CHOICE') {
      const isCorrect = (ans && q.correct_answer && ans.trim().toUpperCase() === q.correct_answer.trim().toUpperCase()) ? 1 : 0;
      if (isCorrect) {
        earnedScore += q.weight;
      }
      await db.query(
        `INSERT INTO answers (session_id, question_id, student_answer, is_correct)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE is_correct = VALUES(is_correct)`,
        [sessionId, q.id, ans || '', isCorrect]
      );
    } else if (q.question_type === 'ESSAY') {
      hasEssay = true;
      await db.query(
        `INSERT INTO answers (session_id, question_id, student_answer)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE student_answer = COALESCE(student_answer, VALUES(student_answer))`,
        [sessionId, q.id, ans || '']
      );
    }
  }

  const finalStatus = hasEssay ? 'UNDER_REVIEW' : 'GRADED';
  const finalCalculatedScore = totalWeight > 0 ? Math.round((earnedScore / totalWeight) * 100) : 0;

  await db.query(
    `UPDATE exam_sessions 
     SET status = ?, submitted_at = NOW(), final_score = ?
     WHERE id = ?`,
    [finalStatus, hasEssay ? null : finalCalculatedScore, sessionId]
  );

  const submitPayload = {
    examId: session.exam_id,
    sessionId,
    userId: session.user_id,
    status: finalStatus,
    finalScore: hasEssay ? null : finalCalculatedScore
  };
  emitToExam(session.exam_id, 'session:update', submitPayload);
  emitGlobal('session:update', submitPayload);

  return {
    status: finalStatus,
    hasEssay,
    final_score: hasEssay ? null : finalCalculatedScore
  };
}

module.exports = {
  getMyExams,
  startExam,
  saveAnswers,
  submitExam,
  autoSubmitSession,
  finalizeExpiredSessions
};
