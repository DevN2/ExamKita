// Koreksi Esai Manual & Penilaian (Agniya - FR-05)
const GradingManager = {
  currentExamId: null,
  currentSessionId: null,

  async openGrading(examId) {
    this.currentExamId = examId;
    App.showView('view-grading-manager');

    const sessionsSelect = document.getElementById('grading-session-select');
    sessionsSelect.innerHTML = '<option value="">-- Pilih Peserta Ujian --</option>';

    try {
      // Ambil data monitoring untuk mendapatkan daftar peserta yang sudah mengumpulkan
      const res = await API.get(`/api/exams/${examId}/monitor`);
      const { sessions } = res.data;

      const submittableSessions = sessions.filter((s) => ['SUBMITTED', 'UNDER_REVIEW', 'GRADED'].includes(s.status));

      if (submittableSessions.length === 0) {
        document.getElementById('grading-content-area').innerHTML = `
          <div class="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300 text-slate-500">
            <i class="fa-solid fa-hourglass-half text-3xl text-slate-300 mb-2"></i>
            <p class="font-medium">Belum ada peserta yang mengumpulkan ujian ini.</p>
            <p class="text-xs text-slate-400 mt-1">Peserta harus mengerjakan dan mengirimkan ujian terlebih dahulu.</p>
          </div>`;
        return;
      }

      sessionsSelect.innerHTML = '<option value="">-- Pilih Peserta Ujian --</option>' + submittableSessions
        .map(
          (s) =>
            `<option value="${s.session_id}">${s.student_name} (${s.status} - Nilai: ${
              s.final_score !== null ? s.final_score : 'Belum Lengkap'
            })</option>`
        )
        .join('');

      // Auto load first session
      if (submittableSessions.length > 0) {
        sessionsSelect.value = submittableSessions[0].session_id;
        this.loadSessionDetails(submittableSessions[0].session_id);
      }
    } catch (err) {
      console.error('Error loading grading sessions:', err);
      document.getElementById('grading-content-area').innerHTML = `
        <div class="text-center py-12 bg-white rounded-xl border border-dashed border-rose-200 text-rose-500">
          <i class="fa-solid fa-triangle-exclamation text-3xl text-rose-300 mb-2"></i>
          <p class="font-medium">Gagal memuat data sesi ujian.</p>
          <p class="text-xs text-rose-400 mt-1">${err.message || 'Terjadi kesalahan pada server.'}</p>
        </div>`;
    }
  },

  async loadSessionDetails(sessionId) {
    if (!sessionId) return;
    this.currentSessionId = sessionId;

    const container = document.getElementById('grading-content-area');
    container.innerHTML = '<div class="text-center py-12 text-slate-400"><i class="fa-solid fa-spinner fa-spin text-2xl"></i></div>';

    try {
      const res = await API.get(`/api/sessions/${sessionId}/score`);
      const { session, answers, violations } = res.data;

      let answersHtml = answers
        .map(
          (a, idx) => `
            <div class="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
              <div class="flex items-center justify-between mb-2">
                <span class="font-bold text-xs px-2.5 py-0.5 rounded ${
                  a.question_type === 'MULTIPLE_CHOICE' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'
                }">
                  Soal #${idx + 1} (${a.question_type === 'MULTIPLE_CHOICE' ? 'Pilihan Ganda' : 'Esai'})
                </span>
                <span class="text-xs text-slate-400">Bobot: <b>${a.weight} Poin</b></span>
              </div>

              <p class="text-slate-800 font-medium mb-3">${a.question_text}</p>

              <!-- Jawaban Peserta -->
              <div class="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs mb-3">
                <span class="text-slate-400 block mb-1 font-semibold">Jawaban Peserta:</span>
                <p class="text-slate-800 font-medium text-sm whitespace-pre-wrap">${a.student_answer || '<i class="text-slate-400">Tidak dijawab</i>'}</p>
              </div>

              ${
                a.question_type === 'MULTIPLE_CHOICE'
                  ? `
                <div class="flex items-center gap-2 text-xs">
                  <span class="text-slate-500">Kunci Jawaban: <b>${a.correct_answer}</b></span>
                  <span class="ml-auto font-bold px-2 py-0.5 rounded ${
                    a.is_correct ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                  }">
                    ${a.is_correct ? '<i class="fa-solid fa-check mr-1"></i> Benar (' + a.weight + ' Poin)' : '<i class="fa-solid fa-xmark mr-1"></i> Salah (0 Poin)'}
                  </span>
                </div>
              `
                  : `
                <!-- Form Penilaian Esai -->
                <div class="pt-3 border-t border-slate-100">
                  <div class="flex items-center gap-3">
                    <div class="flex-1">
                      <label class="block text-[11px] font-semibold text-slate-600 mb-1">
                        Beri Nilai Esai (Maksimal: ${a.weight} Poin):
                      </label>
                      <input type="number" min="0" max="${a.weight}" step="0.5" id="grade-input-${a.answer_id}"
                        value="${a.essay_score !== null && a.essay_score !== undefined ? a.essay_score : ''}"
                        class="w-full text-xs px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                        placeholder="Contoh: ${a.weight * 0.8}">
                    </div>
                    <button onclick="GradingManager.saveGrade(${a.answer_id}, ${a.weight})" class="mt-4 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold">
                      <i class="fa-solid fa-floppy-disk mr-1"></i> Simpan Nilai
                    </button>
                  </div>
                </div>
              `
              }
            </div>
          `
        )
        .join('');

      // ========================================
      // LOG PELANGGARAN PESERTA
      // ========================================
      let violationsHtml = '';
      if (violations && violations.length > 0) {
        const violationTypeLabels = {
          'TAB_LEFT': { label: 'Pindah Tab', icon: 'fa-window-restore', color: 'text-amber-600 bg-amber-50 border-amber-200' },
          'WINDOW_BLUR': { label: 'Keluar Jendela', icon: 'fa-arrow-right-from-bracket', color: 'text-orange-600 bg-orange-50 border-orange-200' },
          'FULLSCREEN_EXIT': { label: 'Keluar Fullscreen', icon: 'fa-compress', color: 'text-rose-600 bg-rose-50 border-rose-200' },
          'LOOKING_AWAY': { label: 'Menoleh', icon: 'fa-eye-slash', color: 'text-red-600 bg-red-50 border-red-200' },
          'FACE_NOT_DETECTED': { label: 'Wajah Hilang', icon: 'fa-user-slash', color: 'text-pink-600 bg-pink-50 border-pink-200' },
          'NO_CAMERA_ACCESS': { label: 'Kamera Ditolak', icon: 'fa-video-slash', color: 'text-gray-600 bg-gray-50 border-gray-200' }
        };

        const violationRows = violations.map((v, idx) => {
          const info = violationTypeLabels[v.violation_type] || { label: v.violation_type, icon: 'fa-circle-exclamation', color: 'text-slate-600 bg-slate-50 border-slate-200' };
          const time = v.occurred_at ? new Date(v.occurred_at).toLocaleString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '-';

          return `
            <tr class="border-b border-slate-100 hover:bg-slate-50 text-xs">
              <td class="py-2 px-3 text-slate-400 font-mono">${idx + 1}</td>
              <td class="py-2 px-3">
                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${info.color}">
                  <i class="fa-solid ${info.icon}"></i> ${info.label}
                </span>
              </td>
              <td class="py-2 px-3 text-slate-600">${v.notes || '-'}</td>
              <td class="py-2 px-3 text-slate-400 font-mono text-[11px]">${time}</td>
            </tr>
          `;
        }).join('');

        violationsHtml = `
          <div class="mt-8 bg-white rounded-xl border border-rose-200 shadow-sm overflow-hidden">
            <div class="bg-rose-50 px-5 py-3 border-b border-rose-200 flex items-center gap-2">
              <i class="fa-solid fa-triangle-exclamation text-rose-600"></i>
              <h4 class="font-bold text-rose-800 text-sm">Log Pelanggaran Peserta</h4>
              <span class="ml-auto text-xs font-bold px-2 py-0.5 rounded-full bg-rose-600 text-white">${violations.length} Pelanggaran</span>
            </div>
            <div class="max-h-80 overflow-y-auto">
              <table class="w-full text-left">
                <thead class="bg-slate-50 text-slate-500 text-[10px] uppercase font-bold sticky top-0">
                  <tr>
                    <th class="py-2 px-3 w-10">No</th>
                    <th class="py-2 px-3 w-36">Jenis</th>
                    <th class="py-2 px-3">Keterangan</th>
                    <th class="py-2 px-3 w-28">Waktu</th>
                  </tr>
                </thead>
                <tbody>
                  ${violationRows}
                </tbody>
              </table>
            </div>
          </div>
        `;
      } else {
        violationsHtml = `
          <div class="mt-8 bg-emerald-50 rounded-xl border border-emerald-200 p-5 text-center">
            <i class="fa-solid fa-shield-check text-emerald-400 text-2xl mb-2"></i>
            <p class="text-emerald-700 font-semibold text-sm">Tidak Ada Pelanggaran</p>
            <p class="text-emerald-500 text-xs mt-1">Peserta ini tidak memiliki catatan pelanggaran selama ujian.</p>
          </div>
        `;
      }

      container.innerHTML = `
        <div class="bg-white rounded-xl p-5 border border-slate-200 mb-6 shadow-sm flex items-center justify-between">
          <div>
            <h3 class="font-bold text-slate-800 text-lg">${session.student_name}</h3>
            <p class="text-xs text-slate-500">${session.student_email} | Status: <b class="text-indigo-600">${session.status}</b></p>
          </div>
          <div class="flex items-center gap-3">
            <div class="text-right">
              <span class="text-xs text-slate-400 block">Nilai Akhir Saat Ini</span>
              <span class="text-3xl font-extrabold text-emerald-600" id="display-final-score">
                ${session.final_score !== null ? session.final_score : '-'}
              </span>
            </div>
            <button onclick="GradingManager.deleteSessionAnswers(${sessionId})" class="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors" title="Hapus semua jawaban peserta ini">
              <i class="fa-solid fa-trash-can"></i> Hapus Jawaban
            </button>
          </div>
        </div>

        <div class="space-y-4">
          ${answersHtml}
        </div>

        ${violationsHtml}
      `;
    } catch (err) {
      container.innerHTML = `<div class="text-center text-red-500 py-6">${err.message}</div>`;
    }
  },

  async saveGrade(answerId, maxWeight) {
    const input = document.getElementById(`grade-input-${answerId}`);
    const scoreVal = parseFloat(input.value);

    if (isNaN(scoreVal) || scoreVal < 0 || scoreVal > maxWeight) {
      Swal.fire({
        icon: 'warning',
        title: 'Nilai Tidak Valid',
        text: `Masukkan nilai antara 0 sampai ${maxWeight}.`
      });
      return;
    }

    try {
      const res = await API.put(`/api/answers/${answerId}/grade`, { essay_score: scoreVal });
      Swal.fire({
        icon: 'success',
        title: 'Nilai Esai Tersimpan',
        text: `Status sesi: ${res.data.sessionStatus} | Nilai total: ${res.data.finalScore}`,
        timer: 1500,
        showConfirmButton: false
      });

      this.loadSessionDetails(this.currentSessionId);
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal Menyimpan', text: err.message });
    }
  },

  async deleteSessionAnswers(sessionId) {
    const confirmation = await Swal.fire({
      title: 'Hapus Jawaban Peserta?',
      html: `
        <div class="text-left text-xs text-slate-600 space-y-2">
          <p>Tindakan ini akan:</p>
          <ul class="list-disc pl-4 space-y-1">
            <li><b class="text-rose-600">Menghapus semua jawaban</b> peserta pada sesi ujian ini.</li>
            <li>Mereset nilai akhir menjadi kosong.</li>
            <li>Mengubah status sesi menjadi <b>CANCELLED</b>.</li>
          </ul>
          <p class="text-rose-600 font-bold mt-2">⚠️ Tindakan ini tidak dapat dibatalkan!</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Ya, Hapus Jawaban',
      cancelButtonText: 'Batal'
    });

    if (!confirmation.isConfirmed) return;

    try {
      const res = await API.delete(`/api/sessions/${sessionId}/answers`);
      Swal.fire({
        icon: 'success',
        title: 'Jawaban Berhasil Dihapus',
        text: res.message || 'Semua jawaban peserta telah dihapus dan sesi dibatalkan.',
        timer: 2500,
        showConfirmButton: false
      });

      // Reload halaman grading
      this.openGrading(this.currentExamId);
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Gagal Menghapus',
        text: err.message || 'Terjadi kesalahan saat menghapus jawaban.'
      });
    }
  }
};

window.GradingManager = GradingManager;
