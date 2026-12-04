const bcrypt = require('bcryptjs');
const db = require('../../db/db');

async function getAllUsers(req, res) {
  try {
    await db.ensurePlainPasswordColumn();
    const users = await db.query(
      'SELECT id, name, email, role, plain_password, created_at FROM users ORDER BY created_at DESC'
    );
    return res.json({
      success: true,
      data: users,
      message: 'Daftar pengguna berhasil dimuat.'
    });
  } catch (error) {
    console.error('Get all users error:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengambil daftar pengguna.' });
  }
}

async function createUser(req, res) {
  try {
    await db.ensurePlainPasswordColumn();
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const role = req.body.role;

    if (!name || !email || !password || !role) {
      return res.status(400).json({
        success: false,
        message: 'Nama, email, password, dan peran wajib diisi.'
      });
    }

    if (!['ADMIN', 'PENYELENGGARA', 'PESERTA'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Peran pengguna tidak valid.'
      });
    }

    if (password.trim().length < 4) {
      return res.status(400).json({
        success: false,
        message: 'Password minimal 4 karakter.'
      });
    }

    const existing = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Email sudah terdaftar.'
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await db.query(
      'INSERT INTO users (name, email, password, plain_password, role) VALUES (?, ?, ?, ?, ?)',
      [name, email, hashedPassword, password, role]
    );

    return res.status(201).json({
      success: true,
      data: { id: result.insertId, name, email, role, plain_password: password },
      message: 'Pengguna baru berhasil dibuat.'
    });
  } catch (error) {
    console.error('Create user error:', error);
    return res.status(500).json({ success: false, message: 'Gagal membuat pengguna baru.' });
  }
}

async function updateUserRole(req, res) {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (parseInt(id, 10) === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'Tidak dapat mengubah peran akun Anda sendiri saat sedang login.'
      });
    }

    if (!['ADMIN', 'PENYELENGGARA', 'PESERTA'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Peran tidak valid.'
      });
    }

    await db.query('UPDATE users SET role = ? WHERE id = ?', [role, id]);
    return res.json({
      success: true,
      message: 'Peran pengguna berhasil diperbarui.'
    });
  } catch (error) {
    console.error('Update role error:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengubah peran pengguna.' });
  }
}

async function updateUserPassword(req, res) {
  try {
    await db.ensurePlainPasswordColumn();
    const { id } = req.params;
    const { password } = req.body;

    if (!password || String(password).trim().length < 4) {
      return res.status(400).json({
        success: false,
        message: 'Password baru minimal 4 karakter.'
      });
    }

    const newPassword = String(password);
    const existing = await db.query('SELECT id FROM users WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Pengguna tidak ditemukan.'
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await db.query(
      'UPDATE users SET password = ?, plain_password = ? WHERE id = ?',
      [hashedPassword, newPassword, id]
    );

    return res.json({
      success: true,
      message: 'Password pengguna berhasil diperbarui.'
    });
  } catch (error) {
    console.error('Update password error:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengubah password pengguna.' });
  }
}

async function deleteUser(req, res) {
  try {
    const { id } = req.params;
    if (parseInt(id, 10) === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'Tidak dapat menghapus akun Anda sendiri saat sedang login.'
      });
    }

    await db.query('DELETE FROM users WHERE id = ?', [id]);
    return res.json({
      success: true,
      message: 'Pengguna berhasil dihapus.'
    });
  } catch (error) {
    console.error('Delete user error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menghapus pengguna.' });
  }
}

module.exports = {
  getAllUsers,
  createUser,
  updateUserRole,
  updateUserPassword,
  deleteUser
};
