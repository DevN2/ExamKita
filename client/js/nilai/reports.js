const ReportManager = {
  currentExamId: null,
  currentExam: null,
  currentSessions: [],
  socketBound: false,

  bindSocketEvents() {
    if (this.socketBound || typeof App === 'undefined' || !App.socket) return;
    this.socketBound = true;
    const refreshIfActive = () => {
      if (App.currentView === 'view-reports' && this.currentExamId) {
        this.loadReport(this.currentExamId);
      }
    };
    App.socket.on('session:update', refreshIfActive);
    App.socket.on('violation:new', refreshIfActive);
  },

  computePredicate(score, status) {
    if (status !== 'GRADED' || score === null || score === undefined) return '-';
    const n = Math.round(Number(score));
    if (n >= 85) return 'A';
    if (n >= 75) return 'B';
    if (n >= 65) return 'C';
    if (n >= 50) return 'D';
    return 'E';
  },

  async initFromSidebar() {
    this.bindSocketEvents();
    const selectEl = document.getElementById('report-exam-select');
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
        this.currentExam = null;
        this.currentSessions = [];
        const metaEl = document.getElementById('report-exam-meta');
        if (metaEl) metaEl.innerText = 'Belum ada ujian yang tersedia.';
        const printTitle = document.getElementById('report-print-title');
        if (printTitle) printTitle.innerText = '';
        document.getElementById('report-table-body').innerHTML =
          '<tr><td colspan="6" class="text-center py-8 text-slate-400 text-xs">Belum ada ujian yang tersedia.</td></tr>';
        return;
      }

      const targetId = this.currentExamId && exams.some((e) => Number(e.id) === Number(this.currentExamId))
        ? this.currentExamId
        : exams[0].id;
      if (selectEl) selectEl.value = String(targetId);
      await this.loadReport(targetId);
    } catch (err) {
      console.error('Report init error:', err);
    }
  },

  async loadReport(examId) {
    if (!examId) return;
    this.bindSocketEvents();
    this.currentExamId = Number(examId);
    if (typeof App !== 'undefined' && App.socket) {
      App.socket.emit('join:exam', { examId: this.currentExamId });
    }

    const tbody = document.getElementById('report-table-body');
    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center py-8 text-slate-400 text-xs"><i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Memuat laporan...</td></tr>';
    }

    try {
      const res = await API.get(`/api/exams/${examId}/monitor`);
      const { exam, sessions } = res.data;
      this.currentExam = exam;
      this.currentSessions = sessions || [];

      const metaEl = document.getElementById('report-exam-meta');
      if (metaEl && exam) {
        metaEl.innerText = `${exam.title} • ${new Date(exam.start_time).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} • ${exam.duration_minutes} Menit`;
      }

      const printTitle = document.getElementById('report-print-title');
      if (printTitle && exam) {
        printTitle.innerText = exam.title;
      }

      if (this.currentSessions.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center py-10 text-slate-400 text-xs">Belum ada peserta yang mengikuti ujian ini.</td></tr>';
        return;
      }

      tbody.innerHTML = this.currentSessions
        .map((s) => {
          const pgStr = Number(s.pg_max) > 0
            ? `${Math.round(Number(s.pg_score || 0))}/${Math.round(Number(s.pg_max))}`
            : '-';
          const essayStr = Number(s.essay_max) > 0
            ? (Number(s.ungraded_essay_count) > 0 ? 'Belum dinilai' : `${Math.round(Number(s.essay_score || 0))}/${Math.round(Number(s.essay_max))}`)
            : '-';
          const totalStr = s.status === 'GRADED' && s.final_score !== null && s.final_score !== undefined
            ? Math.round(Number(s.final_score))
            : '-';
          const predikat = this.computePredicate(s.final_score, s.status);
          const vCount = Number(s.violation_count || 0);

          return `
            <tr class="hover:bg-slate-50/70">
              <td class="py-3.5 pr-4">
                <div class="font-bold text-[#1967ab]">${App.escapeHtml(s.student_name)}</div>
                <div class="text-xs text-slate-400">${App.escapeHtml(s.student_email)}</div>
              </td>
              <td class="py-3.5 px-4 text-center text-slate-700 font-medium">${pgStr}</td>
              <td class="py-3.5 px-4 text-center text-slate-700 font-medium">${essayStr}</td>
              <td class="py-3.5 px-4 text-center font-extrabold text-slate-900">${totalStr}</td>
              <td class="py-3.5 px-4 text-center font-bold text-slate-800">${predikat}</td>
              <td class="py-3.5 pl-4 text-center font-bold ${vCount > 0 ? 'text-rose-600' : 'text-slate-600'}">${vCount}</td>
            </tr>
          `;
        })
        .join('');
    } catch (err) {
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="6" class="text-center py-8 text-rose-500 text-xs">${err.message}</td></tr>`;
      }
    }
  },

  downloadExcel() {
    if (!this.currentExamId) return;

    if (typeof XLSX !== 'undefined' && this.currentSessions.length > 0) {
      const rows = this.currentSessions.map((s, idx) => ({
        'No': idx + 1,
        'Nama Peserta': s.student_name,
        'Email': s.student_email,
        'PG': Number(s.pg_max) > 0 ? `${Math.round(Number(s.pg_score || 0))}/${Math.round(Number(s.pg_max))}` : '-',
        'Esai': Number(s.essay_max) > 0 ? (Number(s.ungraded_essay_count) > 0 ? 'Belum dinilai' : `${Math.round(Number(s.essay_score || 0))}/${Math.round(Number(s.essay_max))}`) : '-',
        'Nilai Akhir': s.status === 'GRADED' && s.final_score !== null && s.final_score !== undefined ? Math.round(Number(s.final_score)) : '-',
        'Predikat': this.computePredicate(s.final_score, s.status),
        'Pelanggaran': Number(s.violation_count || 0),
        'Status': s.status
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [
        { wch: 5 }, { wch: 24 }, { wch: 26 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 10 }, { wch: 12 }, { wch: 16 }
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Rekap Nilai');
      const safeTitle = (this.currentExam && this.currentExam.title ? this.currentExam.title : 'Ujian').replace(/[^a-z0-9]/gi, '_');
      XLSX.writeFile(wb, `Laporan_Nilai_${safeTitle}.xlsx`);
      return;
    }

    if (typeof ExamManager !== 'undefined') {
      ExamManager.downloadReport(this.currentExamId);
    }
  },

  downloadPDF() {
    if (!this.currentExam) return;

    const rowsHtml = this.currentSessions
      .map((s, idx) => {
        const pgStr = Number(s.pg_max) > 0
          ? `${Math.round(Number(s.pg_score || 0))}/${Math.round(Number(s.pg_max))}`
          : '-';
        const essayStr = Number(s.essay_max) > 0
          ? (Number(s.ungraded_essay_count) > 0 ? 'Belum dinilai' : `${Math.round(Number(s.essay_score || 0))}/${Math.round(Number(s.essay_max))}`)
          : '-';
        const totalStr = s.status === 'GRADED' && s.final_score !== null && s.final_score !== undefined
          ? Math.round(Number(s.final_score))
          : '-';
        const predikat = this.computePredicate(s.final_score, s.status);
        return `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${App.escapeHtml(s.student_name)}</strong><br><small>${App.escapeHtml(s.student_email)}</small></td>
            <td style="text-align:center">${pgStr}</td>
            <td style="text-align:center">${essayStr}</td>
            <td style="text-align:center"><strong>${totalStr}</strong></td>
            <td style="text-align:center">${predikat}</td>
            <td style="text-align:center">${Number(s.violation_count || 0)}</td>
          </tr>`;
      })
      .join('');

    const printWin = window.open('', '_blank', 'width=900,height=650');
    if (!printWin) {
      window.print();
      return;
    }

    const safeTitle = App.escapeHtml(this.currentExam.title);
    printWin.document.write(`
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8">
        <title>Laporan Hasil Ujian - ${safeTitle}</title>
        <style>
          body { font-family: Arial, sans-serif; color: #0f172a; padding: 28px; }
          h1 { font-size: 20px; margin: 0 0 4px; color: #134c82; }
          p { font-size: 12px; color: #475569; margin: 0 0 18px; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; }
          th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
          th { background: #eef4fa; color: #134c82; }
          small { color: #64748b; }
        </style>
      </head>
      <body>
        <h1>Laporan Hasil Ujian — ${safeTitle}</h1>
        <p>ExamKita (Edulock) • Dicetak pada ${new Date().toLocaleString('id-ID')}</p>
        <table>
          <thead>
            <tr>
              <th>No</th>
              <th>Peserta</th>
              <th style="text-align:center">PG</th>
              <th style="text-align:center">Esai</th>
              <th style="text-align:center">Total</th>
              <th style="text-align:center">Predikat</th>
              <th style="text-align:center">Pelanggaran</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="7" style="text-align:center">Belum ada data peserta.</td></tr>'}
          </tbody>
        </table>
      </body>
      </html>
    `);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 250);
  }
};

window.ReportManager = ReportManager;
