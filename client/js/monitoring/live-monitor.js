const LiveMonitor = {
  currentExamId: null,
  currentReviewSessionId: null,
  currentExamData: null,
  sessionsData: [],
  violationsData: [],
  currentFilter: 'ALL',
  searchQuery: '',
  showAllViolations: false,
  pollTimer: null,

  async initFromSidebar() {
    const selectEl = document.getElementById('monitor-exam-select');
    try {
      const res = await API.get('/api/exams');
      const exams = res.data || [];
      if (selectEl) {
        selectEl.innerHTML = exams.length
          ? exams.map((e) => `<option value="${e.id}">${e.title}</option>`).join('')
          : '<option value="">Belum ada ujian</option>';
      }

      if (exams.length === 0) {
        this.currentExamId = null;
        this.currentExamData = null;
        this.sessionsData = [];
        this.violationsData = [];
        document.getElementById('monitor-exam-title').innerText = 'Belum Ada Ujian';
        const codeEl = document.getElementById('monitor-exam-code');
        if (codeEl) codeEl.innerText = '-';
        const metaEl = document.getElementById('monitor-exam-meta');
        if (metaEl) metaEl.innerText = '';
        ['stat-total-students', 'stat-active-students', 'stat-submitted-students', 'stat-violations-count'].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.innerText = '0';
        });
        this.updateFilterCounts();
        document.getElementById('monitor-students-table-body').innerHTML =
          '<tr><td colspan="5" class="text-center py-8 text-slate-400">Belum ada ujian yang dibuat.</td></tr>';
        document.getElementById('monitor-violations-list').innerHTML =
          '<li class="text-center py-6 text-slate-400 text-xs">Tidak ada pelanggaran.</li>';
        return;
      }

      const targetId = this.currentExamId && exams.some((e) => Number(e.id) === Number(this.currentExamId))
        ? this.currentExamId
        : exams[0].id;
      if (selectEl) selectEl.value = String(targetId);
      await this.openMonitor(targetId);
    } catch (err) {
      console.error('Monitor init error:', err);
    }
  },

  async openMonitor(examId) {
    if (!examId) return;
    this.currentExamId = Number(examId);
    App.showView('view-live-monitor');

    const selectEl = document.getElementById('monitor-exam-select');
    if (selectEl && (!selectEl.options.length || selectEl.value !== String(examId))) {
      try {
        const examsRes = await API.get('/api/exams');
        const exams = examsRes.data || [];
        selectEl.innerHTML = exams.map((e) => `<option value="${e.id}">${e.title}</option>`).join('');
        selectEl.value = String(examId);
      } catch (e) {}
    }

    if (App.socket) {
      App.socket.emit('join:exam', { examId: this.currentExamId });

      App.socket.off('connect', this._onSocketConnect);
      this._onSocketConnect = () => {
        if (this.currentExamId) {
          App.socket.emit('join:exam', { examId: this.currentExamId });
        }
      };
      App.socket.on('connect', this._onSocketConnect);

      App.socket.off('violation:new');
      App.socket.on('violation:new', (data) => {
        this.handleIncomingViolation(data);
      });

      App.socket.off('session:update');
      App.socket.on('session:update', () => {
        this.fetchMonitoringData(false);
        if (App.currentView === 'view-monitor-student' && this.currentReviewSessionId) {
          this.openStudentReview(this.currentReviewSessionId, true);
        }
      });

      App.socket.off('capture:new');
      App.socket.on('capture:new', () => {
        this.fetchMonitoringData(false);
        if (App.currentView === 'view-monitor-student' && this.currentReviewSessionId) {
          this.openStudentReview(this.currentReviewSessionId, true);
        }
      });
    }

    await this.fetchMonitoringData(true);

    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => {
      if (App.currentView === 'view-live-monitor') {
        this.fetchMonitoringData(false);
      } else if (App.currentView === 'view-monitor-student' && this.currentReviewSessionId) {
        this.openStudentReview(this.currentReviewSessionId, true);
      }
    }, 8000);
  },

  async fetchMonitoringData(showLoading = false) {
    if (!this.currentExamId) return;

    try {
      const res = await API.get(`/api/exams/${this.currentExamId}/monitor`);
      const { exam, sessions, recentViolations, stats } = res.data;

      this.currentExamData = exam;
      this.sessionsData = sessions || [];
      this.violationsData = recentViolations || [];

      document.getElementById('monitor-exam-title').innerText = 'Monitoring Ujian';
      const codeEl = document.getElementById('monitor-exam-code');
      if (codeEl) codeEl.innerText = `EX-${String(exam.id).padStart(3, '0')}`;
      const metaEl = document.getElementById('monitor-exam-meta');
      if (metaEl) {
        metaEl.innerText = `${exam.title} • ${new Date(exam.start_time).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} • ${exam.duration_minutes} Menit`;
      }

      document.getElementById('stat-total-students').innerText = stats.totalParticipants;
      document.getElementById('stat-active-students').innerText = stats.inProgressCount;
      document.getElementById('stat-submitted-students').innerText = stats.submittedCount;
      document.getElementById('stat-violations-count').innerText = stats.violationCount;

      this.updateFilterCounts();
      this.renderParticipantTable();
      this.renderViolationsLog();
    } catch (err) {
      console.error('Error fetching monitor data:', err);
    }
  },

  setFilter(filter) {
    this.currentFilter = filter;
    document.querySelectorAll('.monitor-filter-btn').forEach((btn) => {
      const active = btn.getAttribute('data-mfilter') === filter;
      btn.className = active
        ? 'monitor-filter-btn px-3 py-1.5 rounded-lg text-xs font-bold examkita-btn-primary'
        : 'monitor-filter-btn px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-white';
    });
    this.renderParticipantTable();
  },

  setSearch(q) {
    this.searchQuery = (q || '').trim().toLowerCase();
    this.renderParticipantTable();
  },

  toggleAllViolations() {
    this.showAllViolations = !this.showAllViolations;
    const btn = document.getElementById('btn-monitor-all-logs');
    if (btn) btn.innerText = this.showAllViolations ? 'Tampilkan ringkas' : 'Lihat semua log >';
    this.renderViolationsLog();
  },

  updateFilterCounts() {
    const set = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.innerText = String(v);
    };
    set('mcount-all', this.sessionsData.length);
    set('mcount-active', this.sessionsData.filter((s) => s.status === 'IN_PROGRESS').length);
    set('mcount-flagged', this.sessionsData.filter((s) => Number(s.violation_count) > 0).length);
    set('mcount-done', this.sessionsData.filter((s) => ['SUBMITTED', 'UNDER_REVIEW', 'GRADED'].includes(s.status)).length);
  },

  renderParticipantTable() {
    const tbody = document.getElementById('monitor-students-table-body');
    if (!tbody) return;

    const filtered = this.sessionsData.filter((s) => {
      let matchFilter = true;
      if (this.currentFilter === 'IN_PROGRESS') matchFilter = s.status === 'IN_PROGRESS';
      else if (this.currentFilter === 'FLAGGED') matchFilter = Number(s.violation_count) > 0;
      else if (this.currentFilter === 'DONE') matchFilter = ['SUBMITTED', 'UNDER_REVIEW', 'GRADED'].includes(s.status);

      const matchQuery = !this.searchQuery ||
        (s.student_name || '').toLowerCase().includes(this.searchQuery) ||
        (s.student_email || '').toLowerCase().includes(this.searchQuery);
      return matchFilter && matchQuery;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" class="text-center py-10 text-slate-400">
            <i class="fa-solid fa-user-clock text-2xl mb-2 block"></i>
            Belum ada peserta yang sesuai dengan filter.
          </td>
        </tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((s) => {
        const vCount = Number(s.violation_count || 0);
        const vBadgeClass = vCount > 0
          ? 'border border-rose-500 text-rose-600 bg-rose-50'
          : 'border border-slate-300 text-slate-600 bg-slate-100';

        let statusPill = '<span class="px-3 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-300">Dijadwalkan</span>';
        if (s.status === 'IN_PROGRESS') {
          statusPill = '<span class="px-3 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-500">Mengerjakan</span>';
        } else if (['SUBMITTED', 'UNDER_REVIEW', 'GRADED'].includes(s.status)) {
          statusPill = '<span class="px-3 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-400">Selesai</span>';
        } else if (s.status === 'CANCELLED') {
          statusPill = '<span class="px-3 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-400">Dibatalkan</span>';
        }

        const activityTime = s.latest_capture_time || s.submitted_at || s.started_at;
        const activityStr = activityTime
          ? new Date(activityTime).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
          : '-';

        return `
          <tr class="hover:bg-slate-50/80 transition-colors">
            <td class="py-3 pr-3">
              <div class="font-bold text-[#1967ab]">${App.escapeHtml(s.student_name)}</div>
              <div class="text-[11px] text-slate-400">${App.escapeHtml(s.student_email)}</div>
            </td>
            <td class="py-3 px-3 text-center">
              <span class="inline-block min-w-[32px] px-2.5 py-0.5 rounded-md font-bold text-xs ${vBadgeClass}">${vCount}</span>
            </td>
            <td class="py-3 px-3 text-center">${statusPill}</td>
            <td class="py-3 px-3 text-center text-slate-500">${activityStr}</td>
            <td class="py-3 pl-3 text-right">
              <button type="button" onclick="LiveMonitor.openStudentReview(${s.session_id})"
                class="px-3.5 py-1 rounded-lg bg-[#eef4fa] hover:bg-[#1967ab] text-[#1967ab] hover:text-white border border-[#1967ab]/40 font-bold text-xs transition-colors">
                Tinjau
              </button>
            </td>
          </tr>
        `;
      })
      .join('');
  },

  renderViolationsLog() {
    const logList = document.getElementById('monitor-violations-list');
    if (!logList) return;

    if (this.violationsData.length === 0) {
      logList.innerHTML = '<li class="text-center py-6 text-slate-400 text-xs">Tidak ada pelanggaran yang tercatat.</li>';
      return;
    }

    const list = this.showAllViolations ? this.violationsData : this.violationsData.slice(0, 6);
    logList.innerHTML = list
      .map((v, idx) => {
        const barColor = idx === 0 ? 'bg-rose-600' : v.violation_type === 'LOOKING_AWAY' ? 'bg-amber-500' : 'bg-rose-500';
        const timeStr = new Date(v.occurred_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
        return `
          <li onclick="LiveMonitor.openStudentReview(${v.session_id})" class="py-2.5 flex items-stretch gap-2.5 cursor-pointer hover:bg-rose-50/40 px-1 rounded transition-colors">
            <span class="w-1 rounded-full ${barColor} shrink-0"></span>
            <div class="min-w-0">
              <p class="text-[10px] text-slate-400 font-medium">${timeStr}</p>
              <p class="text-xs font-bold text-slate-900 truncate">${App.escapeHtml(v.student_name)}</p>
              <p class="text-[11px] text-slate-600 truncate">${App.escapeHtml(v.violation_type)}${v.notes ? ' — ' + App.escapeHtml(v.notes) : ''}</p>
            </div>
          </li>
        `;
      })
      .join('');
  },

  async openStudentReview(sessionId, silent = false) {
    this.currentReviewSessionId = Number(sessionId);
    if (!silent) App.showView('view-monitor-student');
    const violationsContainer = document.getElementById('review-violations-list');
    if (violationsContainer && !silent) {
      violationsContainer.innerHTML = '<div class="text-center py-8 text-slate-400 text-xs"><i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Memuat detail peserta...</div>';
    }

    try {
      const res = await API.get(`/api/sessions/${sessionId}/score`);
      const { session, answers, violations, captures, totalCaptures } = res.data;
      const summaryRow = this.sessionsData.find((s) => Number(s.session_id) === Number(sessionId));
      const captureTotalCount = totalCaptures !== undefined ? Number(totalCaptures) : (captures || []).length;

      document.getElementById('review-exam-meta').innerText =
        `${session.exam_title} • ${session.started_at ? 'Mulai ' + new Date(session.started_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : ''}`;
      document.getElementById('review-student-avatar').innerText = App.getInitials(session.student_name);
      document.getElementById('review-student-name').innerText = session.student_name;
      document.getElementById('review-student-meta').innerText =
        `${session.student_email} • Mulai ${session.started_at ? new Date(session.started_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-'}`;

      const statusEl = document.getElementById('review-student-status');
      if (statusEl) {
        statusEl.innerText = session.status === 'IN_PROGRESS' ? 'Mengerjakan' : session.status;
      }

      const totalQ = (answers || []).length;
      const answeredQ = (answers || []).filter((a) => a.student_answer && String(a.student_answer).trim() !== '').length;
      document.getElementById('review-answered-count').innerHTML = `${answeredQ} <span class="text-xs font-semibold text-slate-400">/${totalQ}</span>`;
      document.getElementById('review-violation-count').innerText = String((violations || []).length);

      const delBtn = document.getElementById('review-delete-session-btn');
      if (delBtn) {
        delBtn.onclick = () => this.deleteSession(sessionId);
      }

      const latestCap = (captures && captures[0]) || (summaryRow && summaryRow.latest_capture_url ? { image_url: summaryRow.latest_capture_url, captured_at: summaryRow.latest_capture_time, capture_type: 'WEBCAM' } : null);
      const sessionAgeMs = session.started_at ? Date.now() - new Date(session.started_at).getTime() : 0;
      const isOlderThan3Days = sessionAgeMs >= 3 * 24 * 60 * 60 * 1000;
      const capContainer = document.getElementById('review-latest-capture');
      if (capContainer) {
        capContainer.innerHTML = latestCap && latestCap.image_url
          ? `<img src="${latestCap.image_url}" onclick="LiveMonitor.previewCapture(this.src, 'Tangkapan Kamera Terbaru')" class="w-full h-full object-cover cursor-zoom-in" alt="Tangkapan Webcam">`
          : `<div class="text-center text-slate-400 p-4"><i class="fa-solid ${isOlderThan3Days ? 'fa-clock-rotate-left' : 'fa-camera'} text-2xl mb-1 block"></i>${isOlderThan3Days ? 'Foto kamera telah dihapus otomatis (>3 hari)' : 'Belum ada tangkapan kamera'}</div>`;
      }

      const capMeta = document.getElementById('review-capture-meta');
      if (capMeta) {
        const lastViolation = violations && violations[0];
        const lastLabel = lastViolation ? lastViolation.violation_type : 'Normal';
        capMeta.innerHTML = `
          <div class="bg-[#eef4fa] rounded-xl p-2.5 min-w-0">
            <span class="text-[10px] text-slate-400 block">Terakhir</span>
            <span class="text-xs font-bold text-[#1967ab] truncate block" title="${lastLabel}">${lastLabel}</span>
          </div>
          <div class="bg-[#eef4fa] rounded-xl p-2.5">
            <span class="text-[10px] text-slate-400 block">Tangkapan</span>
            <span class="text-xs font-bold text-[#1967ab]">${captureTotalCount} Foto</span>
          </div>
          <div class="bg-[#eef4fa] rounded-xl p-2.5">
            <span class="text-[10px] text-slate-400 block">Waktu</span>
            <span class="text-xs font-bold text-[#1967ab]">${latestCap && latestCap.captured_at ? new Date(latestCap.captured_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-'}</span>
          </div>
        `;
      }

      if (violationsContainer) {
        if (!violations || violations.length === 0) {
          violationsContainer.innerHTML = `
            <div class="py-10 text-center bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-xs font-semibold">
              <i class="fa-solid fa-shield-check text-2xl mb-2 block text-emerald-500"></i>
              Tidak ada pelanggaran tercatat pada sesi peserta ini.
            </div>`;
        } else {
          violationsContainer.innerHTML = violations
            .map((v) => {
              const thumb = v.image_url || null;
              const occurredMs = v.occurred_at ? new Date(v.occurred_at).getTime() : 0;
              const isExpiredPhoto = !thumb && occurredMs > 0 && (Date.now() - occurredMs >= 3 * 24 * 60 * 60 * 1000);
              const occurredText = new Date(v.occurred_at).toLocaleString('id-ID');
              const captionText = `${v.violation_type} (${occurredText})`.replace(/'/g, '');
              return `
                <div class="p-3.5 rounded-xl border border-sky-200 bg-[#eef5fc]/60 flex flex-col sm:flex-row gap-3.5 items-start">
                  <div class="w-full sm:w-40 aspect-video rounded-lg bg-[#0e4980] overflow-hidden shrink-0 flex items-center justify-center text-blue-200 text-[10px] text-center px-2">
                    ${thumb
                      ? `<img src="${thumb}" onclick="LiveMonitor.previewCapture(this.src, '${captionText}')" class="w-full h-full object-cover cursor-zoom-in" alt="Bukti">`
                      : isExpiredPhoto
                      ? '<span><i class="fa-solid fa-clock-rotate-left mr-1"></i>Foto Dihapus (&gt;3 Hari)</span>'
                      : '<span><i class="fa-solid fa-camera-slash mr-1"></i>Tanpa Foto</span>'}
                  </div>
                  <div class="flex-1 min-w-0">
                    <p class="text-[11px] text-slate-400 font-medium">${occurredText}</p>
                    <h4 class="font-bold text-slate-900 text-sm mt-0.5">${v.violation_type}</h4>
                    <p class="text-xs text-slate-600 mt-0.5">${v.notes || 'Aktivitas mencurigakan terdeteksi oleh sistem pengawas.'}</p>
                    <div class="flex items-center gap-2 mt-2.5">
                      <span class="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-300">Tercatat</span>
                    </div>
                  </div>
                </div>
              `;
            })
            .join('');
        }
      }
    } catch (err) {
      if (violationsContainer) {
        violationsContainer.innerHTML = `<div class="text-center text-rose-500 py-8 text-xs">${err.message}</div>`;
      }
    }
  },

  previewCapture(imageUrl, caption) {
    if (!imageUrl) return;
    Swal.fire({
      title: caption || 'Bukti Tangkapan Kamera',
      imageUrl,
      imageAlt: caption || 'Bukti Tangkapan Kamera',
      showConfirmButton: false,
      showCloseButton: true,
      width: 560
    });
  },

  backToMonitor() {
    this.currentReviewSessionId = null;
    App.showView('view-live-monitor');
    this.fetchMonitoringData(false);
  },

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
        text: 'Sesi peserta berhasil dihapus.',
        timer: 1500,
        showConfirmButton: false
      });
      this.backToMonitor();
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Gagal Menghapus',
        text: err.message
      });
    }
  },

  handleIncomingViolation(data) {
    if (data && data.examId && Number(data.examId) !== Number(this.currentExamId)) {
      return;
    }

    if (data && data.sessionId) {
      const targetRow = this.sessionsData.find((s) => Number(s.session_id) === Number(data.sessionId));
      if (targetRow) {
        targetRow.violation_count = data.sessionViolationCount !== undefined
          ? Number(data.sessionViolationCount)
          : Number(targetRow.violation_count || 0) + 1;
      }
      const alreadyInList = data.id && this.violationsData.some((v) => Number(v.id) === Number(data.id));
      if (!alreadyInList) {
        this.violationsData.unshift({
          id: data.id || Date.now(),
          session_id: data.sessionId,
          violation_type: data.type,
          occurred_at: data.occurredAt || new Date().toISOString(),
          notes: data.notes || '',
          student_name: data.studentName || 'Peserta'
        });
      }
      const statEl = document.getElementById('stat-violations-count');
      if (statEl) {
        const nextTotal = this.sessionsData.reduce((sum, s) => sum + Number(s.violation_count || 0), 0);
        statEl.innerText = String(nextTotal);
      }
      this.updateFilterCounts();
      this.renderParticipantTable();
      this.renderViolationsLog();
    }

    const toast = Swal.mixin({
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: 4000,
      timerProgressBar: true
    });

    toast.fire({
      icon: 'warning',
      title: 'Pelanggaran Terdeteksi!',
      text: `${data.studentName}: ${data.type} ${data.notes ? `(${data.notes})` : ''}`
    });

    this.fetchMonitoringData(false);
    if (App.currentView === 'view-monitor-student' && this.currentReviewSessionId && Number(this.currentReviewSessionId) === Number(data.sessionId)) {
      this.openStudentReview(this.currentReviewSessionId, true);
    }
  }
};

window.LiveMonitor = LiveMonitor;
