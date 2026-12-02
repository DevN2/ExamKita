const fs = require('fs');
const path = require('path');
const db = require('../../db/db');
const { emitToExam } = require('../../sockets/monitoring');

// 1. Rekam Pelanggaran Peserta (T4 / violationDetected)
async function reportViolation(req, res) {
  try {
    const sessionId = req.params.id;
    const { type, notes, occurredAt } = req.body;

    if (!type) {
      return res.status(400).json({ success: false, message: 'Tipe pelanggaran wajib disertakan.' });
    }

    // Ambil info sesi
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

    const violationData = {
      id: result.insertId,
      sessionId,
      examId: session.exam_id,
      studentId: session.user_id,
      studentName: session.student_name,
      type,
      notes: notes || '',
      occurredAt: timestamp
    };

    // Emit realtime ke penyelenggara via Socket.IO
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

// 2. Simpan Tangkapan Webcam Berkala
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

    // Bersihkan prefix base64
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

    // Kirim notifikasi realtime jika ada dashboard yang melihat capture terkini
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

// 3. Dashboard Monitoring Realtime Penyelenggara
async function getExamMonitoring(req, res) {
  try {
    const examId = req.params.id;

    // Ambil info ujian
    const exams = await db.query('SELECT * FROM exams WHERE id = ?', [examId]);
    if (exams.length === 0) {
      return res.status(404).json({ success: false, message: 'Ujian tidak ditemukan.' });
    }

    // Ambil daftar peserta dan status sesi mereka
    const sessions = await db.query(
      `SELECT s.id as session_id, s.status, s.started_at, s.submitted_at, s.final_score,
              u.id as user_id, u.name as student_name, u.email as student_email,
              (SELECT COUNT(*) FROM violations v WHERE v.session_id = s.id) as violation_count,
              (SELECT image_url FROM captures c WHERE c.session_id = s.id ORDER BY c.id DESC LIMIT 1) as latest_capture_url,
              (SELECT captured_at FROM captures c WHERE c.session_id = s.id ORDER BY c.id DESC LIMIT 1) as latest_capture_time
       FROM exam_sessions s
       JOIN users u ON s.user_id = u.id
       WHERE s.exam_id = ?
       ORDER BY s.started_at DESC, s.id DESC`,
      [examId]
    );

    // Ambil log pelanggaran terbaru untuk ujian ini
    const recentViolations = await db.query(
      `SELECT v.id, v.session_id, v.violation_type, v.occurred_at, v.notes,
              u.name as student_name
       FROM violations v
       JOIN exam_sessions s ON v.session_id = s.id
       JOIN users u ON s.user_id = u.id
       WHERE s.exam_id = ?
       ORDER BY v.occurred_at DESC
       LIMIT 50`,
      [examId]
    );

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
          violationCount: recentViolations.length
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
