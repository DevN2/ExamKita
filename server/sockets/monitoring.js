let ioInstance = null;

function initSocket(io) {
  ioInstance = io;

  io.on('connection', (socket) => {
    // Penyelenggara atau peserta join room ujian tertentu
    socket.on('join:exam', (data) => {
      const examId = data?.examId;
      if (examId) {
        const roomName = `exam_${examId}`;
        socket.join(roomName);
      }
    });

    // Ketika peserta mengirim pelanggaran real-time
    socket.on('violation:report', (payload) => {
      if (payload?.examId) {
        io.to(`exam_${payload.examId}`).emit('violation:new', payload);
      }
    });

    socket.on('disconnect', () => {
      // Disconnect handling
    });
  });

  return io;
}

function getIO() {
  return ioInstance;
}

function emitToExam(examId, eventName, data) {
  if (ioInstance && examId) {
    ioInstance.to(`exam_${examId}`).emit(eventName, data);
  }
}

module.exports = {
  initSocket,
  getIO,
  emitToExam
};
