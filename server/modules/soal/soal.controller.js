const path = require('path');
const multer = require('multer');
const db = require('../../db/db');
const { emitToExam } = require('../../sockets/monitoring');

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.join(__dirname, '../../uploads/media'));
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'media-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }
});

function formatDateTimeForMysql(val) {
  if (!val || val instanceof Date) return val;
  const s = String(val).trim().replace('T', ' ');
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s)) {
    return `${s}:00`;
  }
  return s;
}

async function createExam(req, res) {
  try {
    await db.ensureShuffleChoicesColumn();

    const { title, description, duration_minutes, start_time, end_time, shuffle_questions, shuffle_choices } = req.body;
    if (!title || !start_time || !end_time) {
      return res.status(400).json({
        success: false,
        message: 'Judul, waktu mulai, dan waktu selesai ujian wajib diisi.'
      });
    }

    const formattedStart = formatDateTimeForMysql(start_time);
    const formattedEnd = formatDateTimeForMysql(end_time);

    if (new Date(end_time) <= new Date(start_time)) {
      return res.status(400).json({
        success: false,
        message: 'Waktu selesai ujian harus lebih lambat dari waktu mulai.'
      });
    }

    const duration = parseInt(duration_minutes, 10) || 60;
    const shuffle = shuffle_questions ? 1 : 0;
    const shuffleChoices = shuffle_choices ? 1 : 0;

    const result = await db.query(
      `INSERT INTO exams (title, description, duration_minutes, start_time, end_time, shuffle_questions, shuffle_choices, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [title, description || '', duration, formattedStart, formattedEnd, shuffle, shuffleChoices, req.user.id]
    );

    return res.status(201).json({
      success: true,
      message: 'Ujian berhasil dibuat.',
      data: { id: result.insertId }
    });
  } catch (error) {
    console.error('Create exam error:', error);
    return res.status(500).json({ success: false, message: 'Gagal membuat ujian baru: ' + error.message });
  }
}

async function getExams(req, res) {
  try {
    let sql = `
      SELECT e.*, u.name as creator_name,
        (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) as question_count,
        (SELECT COUNT(*) FROM exam_sessions s WHERE s.exam_id = e.id) as participant_count,
        (SELECT COUNT(*) FROM exam_sessions s WHERE s.exam_id = e.id AND s.status = 'IN_PROGRESS') as active_count,
        (SELECT COUNT(*) FROM exam_sessions s WHERE s.exam_id = e.id AND s.status IN ('SUBMITTED', 'UNDER_REVIEW', 'GRADED')) as submitted_count
      FROM exams e
      JOIN users u ON e.created_by = u.id
    `;
    const params = [];

    if (req.user.role === 'PENYELENGGARA') {
      sql += ' WHERE e.created_by = ?';
      params.push(req.user.id);
    }

    sql += ' ORDER BY e.created_at DESC';

    const exams = await db.query(sql, params);
    return res.json({
      success: true,
      data: exams
    });
  } catch (error) {
    console.error('Get exams error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat daftar ujian.' });
  }
}

async function getExamById(req, res) {
  try {
    const { id } = req.params;
    const exams = await db.query('SELECT * FROM exams WHERE id = ?', [id]);
    if (exams.length === 0) {
      return res.status(404).json({ success: false, message: 'Ujian tidak ditemukan.' });
    }

    const questions = await db.query(
      'SELECT * FROM questions WHERE exam_id = ? ORDER BY order_index ASC, id ASC',
      [id]
    );

    const parsedQuestions = questions.map((q) => {
      let choices = q.choices;
      if (typeof choices === 'string') {
        try {
          choices = JSON.parse(choices);
        } catch (e) {
          choices = [];
        }
      }
      return { ...q, choices };
    });

    return res.json({
      success: true,
      data: {
        ...exams[0],
        questions: parsedQuestions
      }
    });
  } catch (error) {
    console.error('Get exam detail error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat detail ujian.' });
  }
}

async function updateExam(req, res) {
  try {
    await db.ensureShuffleChoicesColumn();
    const { id } = req.params;
    const existing = await db.query('SELECT * FROM exams WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Ujian tidak ditemukan.' });
    }
    const cur = existing[0];
    const {
      title = cur.title,
      description = cur.description,
      duration_minutes = cur.duration_minutes,
      start_time = cur.start_time,
      end_time = cur.end_time,
      shuffle_questions = cur.shuffle_questions,
      shuffle_choices = cur.shuffle_choices
    } = req.body;

    await db.query(
      `UPDATE exams 
       SET title = ?, description = ?, duration_minutes = ?, start_time = ?, end_time = ?, shuffle_questions = ?, shuffle_choices = ?
       WHERE id = ?`,
      [title, description, duration_minutes, formatDateTimeForMysql(start_time), formatDateTimeForMysql(end_time), shuffle_questions ? 1 : 0, shuffle_choices ? 1 : 0, id]
    );

    return res.json({ success: true, message: 'Data ujian berhasil diperbarui.' });
  } catch (error) {
    console.error('Update exam error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memperbarui ujian.' });
  }
}

async function deleteExam(req, res) {
  try {
    const { id } = req.params;
    await db.query('DELETE FROM exams WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Ujian berhasil dihapus.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Gagal menghapus ujian.' });
  }
}

async function addQuestion(req, res) {
  try {
    const { id } = req.params;
    const { question_text, question_type, weight, choices, correct_answer, order_index } = req.body;

    if (!question_text) {
      return res.status(400).json({ success: false, message: 'Teks soal wajib diisi.' });
    }

    const type = ['MULTIPLE_CHOICE', 'ESSAY'].includes(question_type) ? question_type : 'MULTIPLE_CHOICE';
    const choicesJson = choices ? (typeof choices === 'string' ? choices : JSON.stringify(choices)) : null;

    const result = await db.query(
      `INSERT INTO questions (exam_id, question_text, question_type, weight, choices, correct_answer, order_index)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, question_text, type, parseInt(weight, 10) || 10, choicesJson, correct_answer || null, parseInt(order_index, 10) || 0]
    );

    return res.status(201).json({
      success: true,
      message: 'Soal berhasil ditambahkan.',
      data: { id: result.insertId }
    });
  } catch (error) {
    console.error('Add question error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menambahkan soal.' });
  }
}

async function importQuestions(req, res) {
  try {
    const { id } = req.params;
    const { questions } = req.body;

    if (!Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({ success: false, message: 'Tidak ada data soal yang diimpor.' });
    }

    const examCheck = await db.query('SELECT id FROM exams WHERE id = ?', [id]);
    if (examCheck.length === 0) {
      return res.status(404).json({ success: false, message: 'Ujian tidak ditemukan.' });
    }

    let insertedCount = 0;
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.question_text || !q.question_text.trim()) continue;

      const type = q.question_type === 'ESSAY' ? 'ESSAY' : 'MULTIPLE_CHOICE';
      const weight = parseInt(q.weight, 10) || 10;
      const choicesJson = q.choices ? (typeof q.choices === 'string' ? q.choices : JSON.stringify(q.choices)) : null;
      const correctAnswer = q.correct_answer ? String(q.correct_answer).trim() : null;
      const orderIndex = q.order_index || (i + 1);

      await db.query(
        `INSERT INTO questions (exam_id, question_text, question_type, weight, choices, correct_answer, order_index)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, q.question_text.trim(), type, weight, choicesJson, correctAnswer, orderIndex]
      );
      insertedCount++;
    }

    return res.status(201).json({
      success: true,
      message: `Berhasil mengimpor ${insertedCount} butir soal dari Excel.`,
      data: { count: insertedCount }
    });
  } catch (error) {
    console.error('Import questions error:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengimpor soal dari Excel.' });
  }
}

async function updateQuestion(req, res) {
  try {
    const { id } = req.params;
    const { question_text, question_type, weight, choices, correct_answer, order_index } = req.body;

    const choicesJson = choices ? (typeof choices === 'string' ? choices : JSON.stringify(choices)) : null;

    await db.query(
      `UPDATE questions 
       SET question_text = ?, question_type = ?, weight = ?, choices = ?, correct_answer = ?, order_index = ?
       WHERE id = ?`,
      [question_text, question_type, weight, choicesJson, correct_answer, order_index, id]
    );

    return res.json({ success: true, message: 'Soal berhasil diperbarui.' });
  } catch (error) {
    console.error('Update question error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memperbarui soal.' });
  }
}

async function deleteQuestion(req, res) {
  try {
    const { id } = req.params;
    await db.query('DELETE FROM questions WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Soal berhasil dihapus.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Gagal menghapus soal.' });
  }
}

async function uploadQuestionMedia(req, res) {
  try {
    const { id } = req.params;
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'File media tidak ditemukan.' });
    }

    const fileUrl = `/uploads/media/${req.file.filename}`;
    let mediaType = 'image';
    if (req.file.mimetype.startsWith('audio/')) mediaType = 'audio';
    else if (req.file.mimetype.startsWith('video/')) mediaType = 'video';

    await db.query('UPDATE questions SET media_url = ?, media_type = ? WHERE id = ?', [fileUrl, mediaType, id]);

    return res.json({
      success: true,
      message: 'Media soal berhasil diunggah.',
      data: { media_url: fileUrl, media_type: mediaType }
    });
  } catch (error) {
    console.error('Upload media error:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengunggah media soal.' });
  }
}

async function cancelSession(req, res) {
  try {
    const { id } = req.params;
    const sessions = await db.query('SELECT * FROM exam_sessions WHERE id = ?', [id]);
    if (sessions.length === 0) {
      return res.status(404).json({ success: false, message: 'Sesi ujian tidak ditemukan.' });
    }

    const session = sessions[0];
    if (session.status !== 'SCHEDULED') {
      return res.status(400).json({
        success: false,
        message: `Sesi tidak dapat dibatalkan karena status saat ini adalah '${session.status}'. Pembatalan hanya diperbolehkan saat status 'SCHEDULED'.`
      });
    }

    await db.query('UPDATE exam_sessions SET status = "CANCELLED" WHERE id = ?', [id]);
    emitToExam(session.exam_id, 'session:update', { sessionId: id, status: 'CANCELLED' });

    return res.json({
      success: true,
      message: 'Sesi ujian berhasil dibatalkan (CANCELLED).'
    });
  } catch (error) {
    console.error('Cancel session error:', error);
    return res.status(500).json({ success: false, message: 'Gagal membatalkan sesi ujian.' });
  }
}

module.exports = {
  upload,
  createExam,
  getExams,
  getExamById,
  updateExam,
  deleteExam,
  addQuestion,
  importQuestions,
  updateQuestion,
  deleteQuestion,
  uploadQuestionMedia,
  cancelSession
};
