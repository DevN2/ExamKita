const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const dotenv = require('dotenv');

dotenv.config();

const db = require('./db/db');
const { initSocket } = require('./sockets/monitoring');
const { startCaptureCleanupScheduler } = require('./utils/capture-cleanup');

const authRoutes = require('./modules/auth/auth.routes');
const usersRoutes = require('./modules/users/users.routes');
const soalRoutes = require('./modules/soal/soal.routes');
const ujianRoutes = require('./modules/ujian/ujian.routes');
const monitoringRoutes = require('./modules/monitoring/monitoring.routes');
const nilaiRoutes = require('./modules/nilai/nilai.routes');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE']
  }
});
initSocket(io);

app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

app.use(express.static(path.join(__dirname, '../client')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api', soalRoutes);
app.use('/api', ujianRoutes);
app.use('/api', monitoringRoutes);
app.use('/api', nilaiRoutes);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    app: 'Edulock (ExamKita)',
    timestamp: new Date().toISOString()
  });
});

app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ success: false, message: 'Endpoint API tidak ditemukan.' });
  }
  res.sendFile(path.join(__dirname, '../client/index.html'));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, async () => {
  console.log('====================================================');
  console.log(`🚀 Server Edulock (ExamKita) Berjalan di Port ${PORT}`);
  console.log(`🌐 Buka di browser: http://localhost:${PORT}`);
  console.log('====================================================');

  const connected = await db.testConnection();
  if (connected) {
    startCaptureCleanupScheduler();
  }
});
