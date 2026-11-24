function requireRole(allowedRoles = []) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Akses tidak berwenang: Pengguna belum terautentikasi.'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Akses ditolak: Peran '${req.user.role}' tidak memiliki izin untuk mengakses resource ini.`
      });
    }

    next();
  };
}

module.exports = requireRole;
