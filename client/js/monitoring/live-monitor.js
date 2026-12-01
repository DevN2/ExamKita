// Live Anti-Cheat Monitoring Dashboard (Deva - FR-04)
const LiveMonitor = {
  async deleteSession(sessionId) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'Hapus Jawaban Peserta?',
      text: 'Jawaban, nilai, tangkapan kamera, dan log pelanggaran sesi ini akan dihapus permanen.',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Ya, Hapus',
      cancelButtonText: 'Batal'
    });

    if (!confirm.isConfirmed) return;

    try {
      await API.delete(`/api/sessions/${sessionId}`);
      Swal.fire({
        icon: 'success',
        title: 'Terhapus',
        text: 'Jawaban peserta berhasil dihapus.',
        timer: 1500,
        showConfirmButton: false
      });
      await this.fetchMonitoringData(false);
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Gagal Menghapus',
        text: err.message
      });
    }
  },
  currentExamId: null,
  pollTimer: null,

  async openMonitor(examId) {
    this.currentExamId = examId;
    App.showView('view-live-monitor');

    // Bergabung ke room socket ujian ini
    if (App.socket) {
      App.socket.emit('join:exam', { examId });

      // Dengarkan notifikasi pelanggaran realtime
      App.socket.off('violation:new');
      App.socket.on('violation:new', (data) => {
        this.handleIncomingViolation(data);
      });

      // Dengarkan update sesi
      App.socket.off('session:update');
      App.socket.on('session:update', () => {
        this.fetchMonitoringData(false);
      });

      // Dengarkan capture baru
      App.socket.off('capture:new');
      App.socket.on('capture:new', () => {
        this.fetchMonitoringData(false);
      });
    }

    await this.fetchMonitoringData(true);

    // Polling cadangan setiap 10 detik jika socket terputus
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => {
      this.fetchMonitoringData(false);
    }, 10000);
  },

  async fetchMonitoringData(showLoading = false) {
    if (!this.currentExamId) return;

    try {
      const res = await API.get(`/api/exams/${this.currentExamId}/monitor`);
      const { exam, sessions, recentViolations, stats } = res.data;

      document.getElementById('monitor-exam-title').innerText = exam.title;
      document.getElementById('stat-total-students').innerText = stats.totalParticipants;
      document.getElementById('stat-active-students').innerText = stats.inProgressCount;
      document.getElementById('stat-submitted-students').innerText = stats.submittedCount;
      document.getElementById('stat-violations-count').innerText = stats.violationCount;

      this.renderParticipantCards(sessions);
      this.renderViolationsLog(recentViolations);
    } catch (err) {
      console.error('Error fetching monitor data:', err);
    }
  },

  renderParticipantCards(sessions) {
    const grid = document.getElementById('monitor-students-grid');
    if (!grid) return;

    if (sessions.length === 0) {
      grid.innerHTML = `
        <div class="col-span-full text-center py-12 text-slate-400 bg-white rounded-xl border border-dashed border-slate-300">
          <i class="fa-solid fa-user-clock text-3xl mb-2"></i>
          <p>Belum ada peserta yang memulai sesi ujian ini.</p>
        </div>`;

      <div class="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
          <span class="px-2 py-0.5 rounded-full font-semibold text-[11px] ${
            s.status === 'IN_PROGRESS'
              ? 'bg-blue-100 text-blue-700 animate-pulse'
              : s.status === 'GRADED'
              ? 'bg-emerald-100 text-emerald-700'
              : s.status === 'UNDER_REVIEW'
              ? 'bg-amber-100 text-amber-700'
              : 'bg-slate-100 text-slate-600'
          }">
            ${s.status}
          </span>

          <div class="flex items-center gap-2">
            <span class="text-slate-400 text-[11px]">
              Mulai: ${s.started_at ? new Date(s.started_at).toLocaleTimeString('id-ID') : '-'}
            </span>
            ${
              ['SUBMITTED', 'UNDER_REVIEW', 'GRADED'].includes(s.status)
                ? `<button onclick="LiveMonitor.deleteSession(${s.session_id})"
                     class="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                     title="Hapus Jawaban Peserta">
                     <i class="fa-regular fa-trash-can"></i>
                   </button>`
                : ''
            }
          </div>
        </div>
      return;
    }

    grid.innerHTML = sessions
      .map(
        (s) => `
      <div class="bg-white rounded-xl border ${
        s.violation_count > 0 ? 'border-rose-300 shadow-rose-100' : 'border-slate-200'
      } shadow-sm p-4 relative overflow-hidden transition-all hover:shadow-md">
        
        ${
          s.violation_count > 0
            ? `<div class="absolute top-3 right-3 bg-rose-600 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full flex items-center gap-1 shadow-sm">
                <i class="fa-solid fa-triangle-exclamation"></i> ${s.violation_count} Pelanggaran
               </div>`
            : ''
        }

        <div class="flex items-center gap-3 mb-3">
          <div class="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-700 font-bold text-sm">
            ${s.student_name.charAt(0).toUpperCase()}
          </div>
          <div>
            <h4 class="font-bold text-slate-800 text-sm leading-tight">${s.student_name}</h4>
            <p class="text-[11px] text-slate-400">${s.student_email}</p>
          </div>
        </div>

        <!-- Latest Webcam Capture Preview -->
        <div class="bg-slate-900 rounded-lg aspect-video mb-3 flex items-center justify-center overflow-hidden relative group">
          ${
            s.latest_capture_url
              ? `<img src="${s.latest_capture_url}" class="w-full h-full object-cover" alt="Webcam Capture">
                 <div class="absolute bottom-1 right-2 text-[9px] bg-black/60 text-white px-1.5 py-0.5 rounded backdrop-blur">
                   ${new Date(s.latest_capture_time).toLocaleTimeString('id-ID')}
                 </div>`
              : `<div class="text-center text-slate-500 text-xs">
                   <i class="fa-solid fa-camera text-slate-600 text-xl mb-1"></i>
                   <p>Menunggu tangkapan...</p>
                 </div>`
          }
        </div>

        <div class="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
          <span class="px-2 py-0.5 rounded-full font-semibold text-[11px] ${
            s.status === 'IN_PROGRESS'
              ? 'bg-blue-100 text-blue-700 animate-pulse'
              : s.status === 'GRADED'
              ? 'bg-emerald-100 text-emerald-700'
              : s.status === 'UNDER_REVIEW'
              ? 'bg-amber-100 text-amber-700'
              : 'bg-slate-100 text-slate-600'
          }">
            ${s.status}
          </span>

          <span class="text-slate-400 text-[11px]">
            Mulai: ${s.started_at ? new Date(s.started_at).toLocaleTimeString('id-ID') : '-'}
          </span>
        </div>
      </div>
    `
      )
      .join('');
  },

  renderViolationsLog(violations) {
    const logList = document.getElementById('monitor-violations-list');
    if (!logList) return;

    if (violations.length === 0) {
      logList.innerHTML = `<li class="text-center py-4 text-slate-400 text-xs">Tidak ada pelanggaran yang tercatat.</li>`;
      return;
    }

    logList.innerHTML = violations
      .map(
        (v) => `
      <li class="p-2.5 rounded-lg bg-rose-50/70 border border-rose-100 flex items-start gap-2 text-xs">
        <i class="fa-solid fa-circle-exclamation text-rose-500 mt-0.5"></i>
        <div class="flex-1">
          <div class="flex items-center justify-between">
            <span class="font-bold text-rose-900">${v.student_name}</span>
            <span class="text-[10px] text-rose-500">${new Date(v.occurred_at).toLocaleTimeString('id-ID')}</span>
          </div>
          <p class="text-rose-700 font-medium text-[11px]">${v.violation_type} ${v.notes ? '- ' + v.notes : ''}</p>
        </div>
      </li>
    `
      )
      .join('');
  },

  handleIncomingViolation(data) {
    // Tampilkan notifikasi toast langsung
    const toast = Swal.mixin({
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: 4000,
      timerProgressBar: true
    });

    toast.fire({
      icon: 'warning',
      title: `⚠️ Pelanggaran Terdeteksi!`,
      text: `${data.studentName}: ${data.type} ${data.notes ? `(${data.notes})` : ''}`
    });

    // Refresh data monitoring
    this.fetchMonitoringData(false);
  }
};

window.LiveMonitor = LiveMonitor;
