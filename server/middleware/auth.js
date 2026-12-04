const jwt = require('jsonwebtoken');

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Akses ditolak: Token autentikasi tidak ditemukan.'
    });
  }

  jwt.verify(token, process.env.JWT_SECRET || 'supersecret_examkita_jwt_token_key_2026', (err, user) => {
    if (err) {
      return res.status(401).json({
        success: false,
        message: 'Sesi kedaluwarsa atau token tidak valid. Silakan login kembali.'
      });
    }
    req.user = user;
    next();
  });
}

module.exports = authenticateToken;
