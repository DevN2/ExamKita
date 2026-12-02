const fs = require('fs');
const path = require('path');
const db = require('../../db/db');
const { emitToExam } = require('../../sockets/monitoring');

async function reportViolation(req, res) {
  try {
    const sessionId = req.params.id;
    const { type, notes, occurredAt } = req.body;

    if (!type) {
      return res.status(400).json({ success: false, message: 'Tipe pelanggaran wajib disertakan.' });
    }

    const sessions = await db.query(
      `SELECT s.id, s.exam_id, s.user_id, u.name as student_name
       FROM exam_sessions s
       JOIN users u ON s.user_id = u.id
       WHERE s.id = ?`,
      [sessionId]
    );

    if (sessions.length === 0) {
      return res.status(404).json({ success: false, message: 'Sesi ujian tidak ditemukan.' });
    }

    const session = sessions[0];
    const timestamp = occurredAt ? new Date(occurredAt) : new Date();

    const result = await db.query(
      `INSERT INTO violations (session_id, violation_type, occurred_at, notes)
       VALUES (?, ?, ?, ?)`,
      [sessionId, type, timestamp, notes || null]
    );

    const countRows = await db.query(
      'SELECT COUNT(*) as total FROM violations WHERE session_id = ?',
      [sessionId]
    );
    const sessionViolationCount = countRows[0] ? Number(countRows[0].total) : 1;

    const violationData = {
      id: result.insertId,
      sessionId: Number(sessionId),
      examId: session.exam_id,
      studentId: session.user_id,
      studentName: session.student_name,
      type,
      notes: notes || '',
      occurredAt: timestamp,
      sessionViolationCount
    };

    emitToExam(session.exam_id, 'violation:new', violationData);

    return res.status(201).json({
      success: true,
      message: 'Pelanggaran berhasil direkam.',
      data: violationData
    });
  } catch (error) {
    console.error('Report violation error:', error);
    return res.status(500).json({ success: false, message: 'Gagal merekam pelanggaran.' });
  }
}

async function saveCapture(req, res) {
  try {
    const sessionId = req.params.id;
    const { imageBase64, captureType } = req.body;

    if (!imageBase64) {
      return res.status(400).json({ success: false, message: 'Data gambar wajib disertakan.' });
    }

    const sessions = await db.query('SELECT exam_id FROM exam_sessions WHERE id = ?', [sessionId]);
    if (sessions.length === 0) {
      return res.status(404).json({ success: false, message: 'Sesi ujian tidak ditemukan.' });
    }
    const examId = sessions[0].exam_id;

    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');

    const fileName = `capture-${sessionId}-${Date.now()}.jpg`;
    const uploadsDir = path.join(__dirname, '../../uploads/captures');

    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const filePath = path.join(uploadsDir, fileName);
    fs.writeFileSync(filePath, buffer);

    const imageUrl = `/uploads/captures/${fileName}`;
    const type = captureType || 'WEBCAM';

    await db.query(
      `INSERT INTO captures (session_id, capture_type, image_url, captured_at)
       VALUES (?, ?, ?, NOW())`,
      [sessionId, type, imageUrl]
    );

    emitToExam(examId, 'capture:new', {
      sessionId,
      imageUrl,
      capturedAt: new Date()
    });

    return res.json({
      success: true,
      message: 'Tangkapan webcam berhasil disimpan.',
      data: { imageUrl }
    });
  } catch (error) {
    console.error('Save capture error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan tangkapan kamera.' });
  }
}

async function getExamMonitoring(req, res) {
  try {
    const examId = req.params.id;

    const exams = await db.query('SELECT * FROM exams WHERE id = ?', [examId]);
    if (exams.length === 0) {
      return res.status(404).json({ success: false, message: 'Ujian tidak ditemukan.' });
    }

    const sessions = await db.query(
      `SELECT s.id as session_id, s.status, s.started_at, s.submitted_at, s.final_score,
              u.id as user_id, u.name as student_name, u.email as student_email,
              (SELECT COUNT(*) FROM violations v WHERE v.session_id = s.id) as violation_count,
              (SELECT COUNT(*) FROM questions q WHERE q.exam_id = s.exam_id) as total_questions,
              (SELECT COUNT(*) FROM answers a WHERE a.session_id = s.id AND a.student_answer IS NOT NULL AND TRIM(a.student_answer) != '') as answered_count,
              (SELECT COALESCE(SUM(CASE WHEN q.question_type = 'MULTIPLE_CHOICE' AND a.is_correct = 1 THEN q.weight ELSE 0 END), 0)
               FROM questions q LEFT JOIN answers a ON a.question_id = q.id AND a.session_id = s.id
               WHERE q.exam_id = s.exam_id) as pg_score,
              (SELECT COALESCE(SUM(CASE WHEN q.question_type = 'MULTIPLE_CHOICE' THEN q.weight ELSE 0 END), 0)
               FROM questions q WHERE q.exam_id = s.exam_id) as pg_max,
              (SELECT COALESCE(SUM(CASE WHEN q.question_type = 'ESSAY' AND a.essay_score IS NOT NULL THEN a.essay_score ELSE 0 END), 0)
               FROM questions q LEFT JOIN answers a ON a.question_id = q.id AND a.session_id = s.id
               WHERE q.exam_id = s.exam_id) as essay_score,
              (SELECT COALESCE(SUM(CASE WHEN q.question_type = 'ESSAY' THEN q.weight ELSE 0 END), 0)
               FROM questions q WHERE q.exam_id = s.exam_id) as essay_max,
              (SELECT COUNT(*) FROM questions q LEFT JOIN answers a ON a.question_id = q.id AND a.session_id = s.id
               WHERE q.exam_id = s.exam_id AND q.question_type = 'ESSAY' AND a.essay_score IS NULL) as ungraded_essay_count,
              (SELECT image_url FROM captures c WHERE c.session_id = s.id ORDER BY c.id DESC LIMIT 1) as latest_capture_url,
              (SELECT captured_at FROM captures c WHERE c.session_id = s.id ORDER BY c.id DESC LIMIT 1) as latest_capture_time
       FROM exam_sessions s
       JOIN users u ON s.user_id = u.id
       WHERE s.exam_id = ?
       ORDER BY s.started_at DESC, s.id DESC`,
      [examId]
    );

    const recentViolations = await db.query(
      `SELECT v.id, v.session_id, v.violation_type, v.occurred_at, v.notes,
              u.name as student_name
       FROM violations v
       JOIN exam_sessions s ON v.session_id = s.id
       JOIN users u ON s.user_id = u.id
       WHERE s.exam_id = ?
       ORDER BY v.occurred_at DESC
       LIMIT 200`,
      [examId]
    );

    const totalViolations = sessions.reduce((sum, s) => sum + Number(s.violation_count || 0), 0);

    return res.json({
      success: true,
      data: {
        exam: exams[0],
        sessions,
        recentViolations,
        stats: {
          totalParticipants: sessions.length,
          inProgressCount: sessions.filter((s) => s.status === 'IN_PROGRESS').length,
          submittedCount: sessions.filter((s) => ['SUBMITTED', 'UNDER_REVIEW', 'GRADED'].includes(s.status)).length,
          violationCount: totalViolations
        }
      }
    });
  } catch (error) {
    console.error('Get monitoring error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat data monitoring.' });
  }
}

module.exports = {
  reportViolation,
  saveCapture,
  getExamMonitoring
};
