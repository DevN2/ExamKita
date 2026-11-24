const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

async function initDatabase() {
  const host = process.env.DB_HOST || 'localhost';
  const port = parseInt(process.env.DB_PORT, 10) || 3306;
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || '';
  const dbName = process.env.DB_NAME || 'examkita';

  console.log(`\n⏳ Menghubungkan ke MySQL di ${host}:${port}...`);
  let connection;

  try {
    connection = await mysql.createConnection({
      host,
      port,
      user,
      password,
      multipleStatements: true
    });
    console.log('✅ Terhubung ke MySQL server!');

    // 1. Buat database jika belum ada
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
    console.log(`✅ Database '${dbName}' siap.`);

    await connection.changeUser({ database: dbName });

    // 2. Baca dan jalankan schema.sql
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await connection.query(schemaSql);
    console.log('✅ Semua tabel schema berhasil dibuat / diperiksa.');

    // 3. Seed akun default (Admin, Penyelenggara, Peserta)
    console.log('🌱 Menyiapkan akun default...');
    const hashedAdminPass = await bcrypt.hash('admin123', 10);
    const hashedGuruPass = await bcrypt.hash('guru123', 10);
    const hashedSiswaPass = await bcrypt.hash('siswa123', 10);

    const usersSeed = [
      { name: 'Administrator Edulock', email: 'admin@examkita.com', password: hashedAdminPass, role: 'ADMIN' },
      { name: 'Bpk. Hendra S.Kom (Penyelenggara)', email: 'guru@examkita.com', password: hashedGuruPass, role: 'PENYELENGGARA' },
      { name: 'Deva Naufal (Peserta Ujian)', email: 'siswa@examkita.com', password: hashedSiswaPass, role: 'PESERTA' },
      { name: 'Siswa Contoh 2', email: 'siswa2@examkita.com', password: hashedSiswaPass, role: 'PESERTA' }
    ];

    for (const u of usersSeed) {
      await connection.execute(
        `INSERT INTO users (name, email, password, role)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), role = VALUES(role);`,
        [u.name, u.email, u.password, u.role]
      );
    }
    console.log('✅ Akun default berhasil di-seed:');
    console.log('   - Admin: admin@examkita.com / admin123');
    console.log('   - Guru : guru@examkita.com / guru123');
    console.log('   - Siswa: siswa@examkita.com / siswa123');

    // 4. Seed contoh ujian jika belum ada
    const [existingExams] = await connection.execute('SELECT id FROM exams LIMIT 1');
    if (existingExams.length === 0) {
      console.log('🌱 Menyiapkan contoh ujian dan bank soal...');
      const [guru] = await connection.execute('SELECT id FROM users WHERE role = "PENYELENGGARA" LIMIT 1');
      const guruId = guru[0].id;

      const now = new Date();
      const startTime = new Date(now.getTime() - 10 * 60000); // 10 menit lalu
      const endTime = new Date(now.getTime() + 7 * 24 * 3600000); // 7 hari ke depan

      const [examResult] = await connection.execute(
        `INSERT INTO exams (title, description, duration_minutes, start_time, end_time, shuffle_questions, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          'Ujian Akhir Semester - Rekayasa Perangkat Lunak',
          'Ujian online anti-curang mata kuliah Rekayasa Perangkat Lunak (Edulock). Pastikan webcam aktif dan dilarang berpindah tab!',
          60,
          startTime,
          endTime,
          1,
          guruId
        ]
      );
      const examId = examResult.insertId;

      // Seed questions (Pilihan Ganda & Esai)
      const sampleQuestions = [
        {
          exam_id: examId,
          question_text: 'Model pengembangan perangkat lunak yang menggunakan siklus sekuensial linear dan fase berurutan adalah...',
          question_type: 'MULTIPLE_CHOICE',
          weight: 20,
          choices: JSON.stringify([
            { key: 'A', text: 'Waterfall Model' },
            { key: 'B', text: 'Agile Scrum' },
            { key: 'C', text: 'Extreme Programming' },
            { key: 'D', text: 'Spiral Model' }
          ]),
          correct_answer: 'A',
          order_index: 1
        },
        {
          exam_id: examId,
          question_text: 'Diagram UML yang digunakan untuk memodelkan aspek dinamis dari sistem dan siklus hidup (lifecycle) suatu objek adalah...',
          question_type: 'MULTIPLE_CHOICE',
          weight: 20,
          choices: JSON.stringify([
            { key: 'A', text: 'Class Diagram' },
            { key: 'B', text: 'State Machine Diagram' },
            { key: 'C', text: 'Component Diagram' },
            { key: 'D', text: 'Deployment Diagram' }
          ]),
          correct_answer: 'B',
          order_index: 2
        },
        {
          exam_id: examId,
          question_text: 'Dalam HTTP REST API, method yang tepat digunakan untuk memperbarui sebagian data sumber daya (seperti autosave jawaban ujian) adalah...',
          question_type: 'MULTIPLE_CHOICE',
          weight: 20,
          choices: JSON.stringify([
            { key: 'A', text: 'GET' },
            { key: 'B', text: 'DELETE' },
            { key: 'C', text: 'PUT atau PATCH' },
            { key: 'D', text: 'OPTIONS' }
          ]),
          correct_answer: 'C',
          order_index: 3
        },
        {
          exam_id: examId,
          question_text: 'Jelaskan mengapa fitur penguncian layar penuh (fullscreen) dan deteksi pergantian tab sangat penting dalam sistem ujian online berbasis browser!',
          question_type: 'ESSAY',
          weight: 40,
          choices: null,
          correct_answer: 'Kunci jawaban: Mencegah peserta mencari jawaban di Google/tab lain, menjaga integritas akademik, dan merekam pelanggaran secara objektif.',
          order_index: 4
        }
      ];

      for (const q of sampleQuestions) {
        await connection.execute(
          `INSERT INTO questions (exam_id, question_text, question_type, weight, choices, correct_answer, order_index)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [q.exam_id, q.question_text, q.question_type, q.weight, q.choices, q.correct_answer, q.order_index]
        );
      }
      console.log('✅ Contoh ujian dan soal berhasil ditambahkan.');
    }

    console.log('\n🎉 Inisialisasi Database Selesai dengan Sukses!');
  } catch (err) {
    console.error('\n❌ Terjadi kesalahan saat inisialisasi database:', err.message);
    if (err.code === 'ECONNREFUSED') {
      console.error('👉 Pastikan MySQL di XAMPP Control Panel sudah dinyalakan (klik tombol START pada MySQL).');
    }
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

if (require.main === module) {
  initDatabase();
}

module.exports = initDatabase;
