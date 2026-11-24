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

// Helper untuk eksekusi query
async function query(sql, params = []) {
  try {
    const [results] = await pool.execute(sql, params);
    return results;
  } catch (error) {
    console.error('Database Query Error:', error.message, 'SQL:', sql);
    throw error;
  }
}

// Cek koneksi awal
async function testConnection() {
  try {
    const connection = await pool.getConnection();
    console.log('✅ Berhasil terhubung ke database MySQL (' + (process.env.DB_NAME || 'examkita') + ')');
    connection.release();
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
  testConnection
};
