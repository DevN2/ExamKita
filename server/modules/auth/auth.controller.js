const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../../db/db');

async function login(req, res) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email dan password wajib diisi.'
      });
    }

    const users = await db.query('SELECT * FROM users WHERE email = ? LIMIT 1', [email]);
    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah.'
      });
    }

    const user = users[0];
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah.'
      });
    }

    const tokenPayload = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    };

    const token = jwt.sign(tokenPayload, process.env.JWT_SECRET || 'supersecret_examkita_jwt_token_key_2026', {
      expiresIn: '12h'
    });

    return res.json({
      success: true,
      message: 'Login berhasil.',
      data: {
        token,
        user: tokenPayload
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan pada server saat login.'
    });
  }
}

async function register(req, res) {
  try {
    const rawName = String(req.body.name || '').trim();
    const rawEmail = String(req.body.email || '').trim().toLowerCase();
    const rawPassword = String(req.body.password || '');

    if (!rawName || !rawEmail || !rawPassword) {
      return res.status(400).json({
        success: false,
        message: 'Nama, email, dan password wajib diisi.'
      });
    }

    if (rawPassword.trim().length < 4) {
      return res.status(400).json({
        success: false,
        message: 'Password minimal 4 karakter.'
      });
    }

    const existing = await db.query('SELECT id FROM users WHERE email = ?', [rawEmail]);
    if (existing.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Email sudah terdaftar.'
      });
    }

    await db.ensurePlainPasswordColumn();
    const userRole = 'PESERTA';
    const hashedPassword = await bcrypt.hash(rawPassword, 10);

    const result = await db.query(
      'INSERT INTO users (name, email, password, plain_password, role) VALUES (?, ?, ?, ?, ?)',
      [rawName, rawEmail, hashedPassword, rawPassword, userRole]
    );

    return res.status(201).json({
      success: true,
      message: 'Registrasi akun berhasil.',
      data: {
        id: result.insertId,
        name: rawName,
        email: rawEmail,
        role: userRole
      }
    });
  } catch (error) {
    console.error('Register error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal melakukan pendaftaran akun.'
    });
  }
}

async function getProfile(req, res) {
  try {
    const users = await db.query('SELECT id, name, email, role, created_at FROM users WHERE id = ?', [req.user.id]);
    if (users.length === 0) {
      return res.status(404).json({ success: false, message: 'User tidak ditemukan.' });
    }
    return res.json({
      success: true,
      data: users[0]
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Gagal mengambil profil user.' });
  }
}

module.exports = {
  login,
  register,
  getProfile
};
