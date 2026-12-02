const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT, 10) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'examkita',
  waitForConnections: true,
  connectionLimit: 15,
  queueLimit: 0,
  charset: 'utf8mb4'
});

async function query(sql, params = []) {
  try {
    const [results] = await pool.execute(sql, params);
    return results;
  } catch (error) {
    console.error('Database Query Error:', error.message, 'SQL:', sql);
    throw error;
  }
}

let shuffleChoicesEnsured = false;
let plainPasswordEnsured = false;
let violationImageEnsured = false;

async function ensureShuffleChoicesColumn() {
  if (shuffleChoicesEnsured) return;
  try {
    const [cols] = await pool.query("SHOW COLUMNS FROM exams LIKE 'shuffle_choices'");
    if (cols.length === 0) {
      await pool.query('ALTER TABLE exams ADD COLUMN shuffle_choices TINYINT(1) DEFAULT 0 AFTER shuffle_questions');
    }
    shuffleChoicesEnsured = true;
  } catch (err) {
    console.warn('Peringatan pemeriksaan kolom shuffle_choices:', err.message);
  }
}

async function ensurePlainPasswordColumn() {
  if (plainPasswordEnsured) return;
  try {
    const [cols] = await pool.query("SHOW COLUMNS FROM users LIKE 'plain_password'");
    if (cols.length === 0) {
      await pool.query('ALTER TABLE users ADD COLUMN plain_password VARCHAR(255) NULL AFTER password');
    }
    plainPasswordEnsured = true;
  } catch (err) {
    console.warn('Peringatan pemeriksaan kolom plain_password:', err.message);
  }
}

async function ensureViolationImageColumn() {
  if (violationImageEnsured) return;
  try {
    const [cols] = await pool.query("SHOW COLUMNS FROM violations LIKE 'image_url'");
    if (cols.length === 0) {
      await pool.query('ALTER TABLE violations ADD COLUMN image_url VARCHAR(255) NULL AFTER notes');
    }
    violationImageEnsured = true;
  } catch (err) {
    console.warn('Peringatan pemeriksaan kolom violations.image_url:', err.message);
  }
}

async function testConnection() {
  try {
    const connection = await pool.getConnection();
    console.log('✅ Berhasil terhubung ke database MySQL (' + (process.env.DB_NAME || 'examkita') + ')');
    connection.release();
    await ensureShuffleChoicesColumn();
    await ensurePlainPasswordColumn();
    await ensureViolationImageColumn();
    return true;
  } catch (err) {
    console.error('❌ Gagal terhubung ke MySQL:', err.message);
    console.error('💡 Petunjuk: Pastikan Apache & MySQL di XAMPP Control Panel sudah dalam status START.');
    return false;
  }
}

module.exports = {
  pool,
  query,
  testConnection,
  ensureShuffleChoicesColumn,
  ensurePlainPasswordColumn,
  ensureViolationImageColumn
};
