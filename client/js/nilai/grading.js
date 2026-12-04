const GradingManager = {
  currentExamId: null,
  currentSessionId: null,
  lastLoadedSessionId: null,
  currentStudentName: '',
  submittableSessions: [],
  currentSessionPayload: null,
  currentQuestionIdx: 0,
  socketBound: false,

  bindSocketEvents() {
    if (this.socketBound || typeof App === 'undefined' || !App.socket) return;
    this.socketBound = true;
    App.socket.on('session:update', (data) => {
      if (App.currentView === 'view-grading-manager' && this.currentExamId) {
        if (!data || !data.examId || Number(data.examId) === Number(this.currentExamId)) {
          this.refreshSessionsList();
        }
      }
    });
  },

  async initFromSidebar() {
    this.bindSocketEvents();
    const selectEl = document.getElementById('grading-exam-select');
    try {
      const res = await API.get('/api/exams');
      const exams = res.data || [];
      if (selectEl) {
        selectEl.innerHTML = exams.length
          ? exams.map((e) => `<option value="${e.id}">${e.title}</option>`).join('')
          : '<option value="">Belum ada ujian</option>';
      }

      if (exams.length === 0) {
        document.getElementById('grading-students-list').innerHTML =
          '<p class="text-center py-6 text-xs text-slate-400">Belum ada ujian.</p>';
        document.getElementById('grading-content-area').innerHTML =
          '<div class="text-center py-12 text-slate-400 text-sm">Buat ujian terlebih dahulu untuk mulai menilai.</div>';
        return;
      }

      const targetId = this.currentExamId && exams.some((e) => Number(e.id) === Number(this.currentExamId))
        ? this.currentExamId
        : exams[0].id;
      if (selectEl) selectEl.value = String(targetId);
      await this.openGrading(targetId);
    } catch (err) {
      console.error('Grading init error:', err);
    }
  },

  async refreshSessionsList() {
    if (!this.currentExamId) return;
    try {
      const res = await API.get(`/api/exams/${this.currentExamId}/monitor`);
      const { sessions } = res.data;
      this.submittableSessions = (sessions || []).filter((s) => ['SUBMITTED', 'UNDER_REVIEW', 'GRADED'].includes(s.status));
      this.renderStudentsList();
    } catch (e) {}
  },

  async openGrading(examId) {
    if (!examId) return;
    this.bindSocketEvents();
    if (Number(this.currentExamId) !== Number(examId)) {
      this.currentSessionId = null;
      this.lastLoadedSessionId = null;
      this.currentQuestionIdx = 0;
    }
    this.currentExamId = Number(examId);
    App.showView('view-grading-manager');

    if (App.socket) {
      App.socket.emit('join:exam', { examId: this.currentExamId });
    }

    const examSelect = document.getElementById('grading-exam-select');
    if (examSelect && (!examSelect.options.length || examSelect.value !== String(examId))) {
      try {
        const examsRes = await API.get('/api/exams');
        const exams = examsRes.data || [];
        examSelect.innerHTML = exams.map((e) => `<option value="${e.id}">${e.title}</option>`).join('');
        examSelect.value = String(examId);
      } catch (e) {}
    }

    const studentsList = document.getElementById('grading-students-list');
    if (studentsList) {
      studentsList.innerHTML = '<p class="text-center py-6 text-xs text-slate-400"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Memuat peserta...</p>';
    }

    try {
      const res = await API.get(`/api/exams/${examId}/monitor`);
      const { exam, sessions } = res.data;

      const metaEl = document.getElementById('grading-exam-meta');
      if (metaEl && exam) {
        metaEl.innerText = `${exam.title} • ${new Date(exam.start_time).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} • ${exam.duration_minutes} Menit`;
      }

      this.submittableSessions = (sessions || []).filter((s) => ['SUBMITTED', 'UNDER_REVIEW', 'GRADED'].includes(s.status));

      if (this.submittableSessions.length === 0) {
        if (studentsList) {
          studentsList.innerHTML = '<p class="text-center py-6 text-xs text-slate-400">Belum ada peserta mengumpulkan.</p>';
        }
        document.getElementById('grading-question-nav-bar').innerHTML = '';
        document.getElementById('grading-content-area').innerHTML = `
          <div class="text-center py-14 text-slate-500">
            <i class="fa-solid fa-hourglass-half text-3xl text-slate-300 mb-2"></i>
            <p class="font-bold text-sm">Belum ada peserta yang mengumpulkan ujian ini.</p>
            <p class="text-xs text-slate-400 mt-1">Peserta harus mengerjakan dan mengirimkan ujian terlebih dahulu.</p>
          </div>`;
        return;
      }

      const targetSessionId = this.currentSessionId && this.submittableSessions.some((s) => Number(s.session_id) === Number(this.currentSessionId))
        ? this.currentSessionId
        : this.submittableSessions[0].session_id;

      this.currentSessionId = targetSessionId;
      this.renderStudentsList();
      await this.loadSessionDetails(targetSessionId);
    } catch (err) {
      console.error('Error loading grading sessions:', err);
      document.getElementById('grading-content-area').innerHTML = `
        <div class="text-center py-12 text-rose-500 text-sm">
          Gagal memuat data sesi ujian: ${err.message}
        </div>`;
    }
  },

  renderStudentsList() {
    const studentsList = document.getElementById('grading-students-list');
    if (!studentsList) return;

    studentsList.innerHTML = this.submittableSessions
      .map((s) => {
        const isSelected = Number(s.session_id) === Number(this.currentSessionId);
        const isGraded = s.status === 'GRADED';
        const pill = isGraded
          ? `<span class="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-500">Nilai ${s.final_score !== null ? Math.round(Number(s.final_score)) : '-'}</span>`
          : `<span class="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-[#fef3c7] text-[#a16207] border border-amber-400">Belum dinilai</span>`;

        return `
          <div onclick="GradingManager.loadSessionDetails(${s.session_id})"
            class="py-3 px-2 cursor-pointer flex items-center justify-between gap-2 rounded-lg transition-colors ${
              isSelected ? 'bg-[#eef5fc]' : 'hover:bg-slate-50'
            }">
            <div class="flex items-stretch gap-2.5 min-w-0">
              <span class="w-1 rounded-full ${isSelected ? 'bg-[#1967ab]' : isGraded ? 'bg-emerald-500' : 'bg-rose-500'} shrink-0"></span>
              <div class="min-w-0">
                <p class="font-bold text-xs text-slate-900 truncate">${s.student_name}</p>
                <p class="text-[10px] text-slate-400 truncate">${s.student_email}</p>
              </div>
            </div>
            <div class="shrink-0">${pill}</div>
          </div>
        `;
      })
      .join('');
  },

  async loadSessionDetails(sessionId) {
    if (!sessionId) return;
    const isSwitchingSession = Number(this.lastLoadedSessionId) !== Number(sessionId);
    this.currentSessionId = Number(sessionId);
    this.lastLoadedSessionId = Number(sessionId);
    this.renderStudentsList();

    const container = document.getElementById('grading-content-area');
    container.innerHTML = '<div class="text-center py-12 text-slate-400"><i class="fa-solid fa-spinner fa-spin text-2xl"></i></div>';

    try {
      const res = await API.get(`/api/sessions/${sessionId}/score`);
      this.currentSessionPayload = res.data;
      this.currentStudentName = res.data.session.student_name;

      const answers = res.data.answers || [];
      const firstUngradedEssayIdx = answers.findIndex((a) => a.question_type === 'ESSAY' && (a.essay_score === null || a.essay_score === undefined));
      if (isSwitchingSession || this.currentQuestionIdx >= answers.length) {
        this.currentQuestionIdx = firstUngradedEssayIdx >= 0 ? firstUngradedEssayIdx : 0;
      }

      this.renderQuestionNavPills();
      this.renderGradingEditor();
    } catch (err) {
      container.innerHTML = `<div class="text-center text-rose-500 py-8 text-xs">${err.message}</div>`;
    }
  },

  renderQuestionNavPills() {
    const bar = document.getElementById('grading-question-nav-bar');
    if (!bar || !this.currentSessionPayload) return;

    const answers = this.currentSessionPayload.answers || [];
    bar.innerHTML = answers
      .map((a, idx) => {
        const isCurrent = idx === this.currentQuestionIdx;
        const isEssay = a.question_type === 'ESSAY';
        const isGradedEssay = isEssay && a.essay_score !== null && a.essay_score !== undefined;
        return `
          <button type="button" onclick="GradingManager.selectQuestionIndex(${idx})"
            class="px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
              isCurrent
                ? 'examkita-btn-primary shadow-sm'
                : isGradedEssay
                ? 'bg-emerald-50 border border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }">
            Soal ${idx + 1} <span class="opacity-75">${isEssay ? 'ESAI' : 'PG'}</span>
            ${isGradedEssay ? '<i class="fa-solid fa-check ml-1 text-[10px]"></i>' : ''}
          </button>
        `;
      })
      .join('');
  },

  selectQuestionIndex(idx) {
    this.currentQuestionIdx = idx;
    this.renderQuestionNavPills();
    this.renderGradingEditor();
  },

  renderGradingEditor() {
    const container = document.getElementById('grading-content-area');
    if (!container || !this.currentSessionPayload) return;

    const { session, answers, violations } = this.currentSessionPayload;
    if (!answers || answers.length === 0) {
      container.innerHTML = '<div class="text-center py-10 text-slate-400 text-sm">Tidak ada butir soal pada ujian ini.</div>';
      return;
    }

    const idx = Math.max(0, Math.min(this.currentQuestionIdx, answers.length - 1));
    this.currentQuestionIdx = idx;
    const a = answers[idx];
    const submittedStr = session.submitted_at
      ? new Date(session.submitted_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB'
      : '-';

    const isEssay = a.question_type === 'ESSAY';
    const essayScoreVal = a.essay_score !== null && a.essay_score !== undefined ? Math.round(Number(a.essay_score)) : '';
    const inputId = `grade-input-${a.question_id}`;

    container.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-200">
        <div>
          <h3 class="text-lg font-extrabold text-slate-900">${session.student_name}</h3>
          <p class="text-xs text-slate-500">
            ${session.student_email} • Dikumpulkan ${submittedStr} • Skor Akhir:
            <b class="text-[#1967ab]" id="display-final-score">${session.final_score !== null ? Math.round(Number(session.final_score)) : 'Menunggu Koreksi'}</b>
          </p>
        </div>
        <div class="flex items-center gap-2">
          <span class="px-3 py-1 rounded-full text-xs font-bold ${violations && violations.length ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">
            ${violations ? violations.length : 0} Pelanggaran
          </span>
          <button type="button" onclick="GradingManager.deleteSession(${session.id})"
            class="px-3 py-1.5 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5">
            <i class="fa-regular fa-trash-can"></i> Hapus Jawaban
          </button>
        </div>
      </div>

      <div class="mb-4">
        <div class="flex items-center justify-between mb-2">
          <span class="text-xs font-bold text-[#1967ab]">
            Soal No ${idx + 1} dari ${answers.length} — ${isEssay ? 'Esai' : 'Pilihan Ganda'} — ${Math.round(Number(a.weight))} Poin
          </span>
          ${
            !isEssay
              ? `<span class="text-xs font-bold px-2.5 py-0.5 rounded-full ${a.is_correct ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">
                   ${a.is_correct ? `Benar (+${Math.round(Number(a.weight))} Poin)` : 'Salah (0 Poin)'}
                 </span>`
              : a.essay_score !== null && a.essay_score !== undefined
              ? `<span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700">Sudah Dinilai (${Math.round(Number(a.essay_score))}/${Math.round(Number(a.weight))})</span>`
              : '<span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-700">Belum Dinilai</span>'
          }
        </div>
        <p class="font-lora text-base font-bold text-slate-900 leading-relaxed mb-4">${App.escapeHtml(a.question_text)}</p>
      </div>

      <div class="mb-5">
        <p class="text-xs font-bold text-[#1967ab] mb-1.5">Jawaban Peserta</p>
        <div class="p-4 rounded-xl border border-[#1967ab]/40 bg-[#f8fbff] text-sm text-slate-800 whitespace-pre-wrap min-h-[90px]">${
          a.student_answer && String(a.student_answer).trim() !== ''
            ? App.escapeHtml(a.student_answer)
            : '<span class="italic text-slate-400">Tidak dijawab</span>'
        }</div>
        ${
          !isEssay
            ? `<p class="text-xs text-slate-500 mt-2">Kunci Jawaban Benar: <b class="text-emerald-700">${App.escapeHtml(a.correct_answer || '-')}</b></p>`
            : a.correct_answer
            ? `<p class="text-xs text-slate-500 mt-2">Panduan Jawaban: <b>${App.escapeHtml(a.correct_answer)}</b></p>`
            : ''
        }
      </div>

      ${
        isEssay
          ? `
        <div class="flex flex-wrap items-center justify-end gap-3 mb-5">
          <span class="text-sm font-extrabold text-[#1967ab]">NILAI</span>
          <div class="flex items-center border border-[#1967ab] rounded-lg overflow-hidden bg-white">
            <input type="number" min="0" max="${Math.round(Number(a.weight))}" step="1" id="${inputId}"
              value="${essayScoreVal}"
              class="w-20 px-3 py-1.5 text-center font-bold text-sm outline-none"
              placeholder="0">
            <span class="px-3 py-1.5 text-xs font-bold text-slate-600 bg-slate-100 border-l border-slate-300">/ ${Math.round(Number(a.weight))} Poin</span>
          </div>
        </div>
      `
          : ''
      }

      <div class="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
        <button type="button" onclick="GradingManager.selectQuestionIndex(${idx - 1})" ${idx === 0 ? 'disabled' : ''}
          class="px-5 py-2 rounded-xl border border-[#1967ab] text-[#1967ab] hover:bg-sky-50 disabled:opacity-40 text-xs font-bold">
          Sebelumnya
        </button>

        ${
          isEssay
            ? `<button type="button" onclick="GradingManager.saveGradeAndNext(${a.answer_id || 0}, ${a.question_id}, ${a.weight})"
                 class="px-5 py-2 rounded-xl examkita-btn-primary text-xs font-bold shadow-sm">
                 ${idx < answers.length - 1 ? 'Simpan dan berikutnya' : 'Simpan Nilai'}
               </button>`
            : `<button type="button" onclick="GradingManager.selectQuestionIndex(${idx + 1})" ${idx >= answers.length - 1 ? 'disabled' : ''}
                 class="px-5 py-2 rounded-xl examkita-btn-primary disabled:opacity-40 text-xs font-bold shadow-sm">
                 Berikutnya
               </button>`
        }
      </div>
    `;
  },

  async saveGradeAndNext(answerId, questionId, maxWeight) {
    const input = document.getElementById(`grade-input-${questionId}`);
    const rawVal = parseFloat(input ? input.value : '');
    const scoreVal = isNaN(rawVal) ? NaN : Math.round(rawVal);

    if (isNaN(scoreVal) || scoreVal < 0 || scoreVal > maxWeight) {
      Swal.fire({
        icon: 'warning',
        title: 'Nilai Tidak Valid',
        text: `Masukkan nilai bulat antara 0 sampai ${maxWeight}.`
      });
      return;
    }

    try {
      const res = await API.put(`/api/answers/${answerId || 0}/grade`, {
        essay_score: scoreVal,
        session_id: this.currentSessionId,
        question_id: questionId
      });

      const roundedFinal = res.data.finalScore !== null && res.data.finalScore !== undefined
        ? Math.round(Number(res.data.finalScore))
        : null;

      const curAnswers = this.currentSessionPayload.answers || [];
      if (curAnswers[this.currentQuestionIdx]) {
        curAnswers[this.currentQuestionIdx].essay_score = scoreVal;
        if (res.data.answerId) {
          curAnswers[this.currentQuestionIdx].answer_id = res.data.answerId;
        }
      }
      this.currentSessionPayload.session.final_score = roundedFinal;
      this.currentSessionPayload.session.status = res.data.sessionStatus;

      const sRow = this.submittableSessions.find((s) => Number(s.session_id) === Number(this.currentSessionId));
      if (sRow) {
        sRow.final_score = roundedFinal;
        sRow.status = res.data.sessionStatus;
      }
      this.renderStudentsList();

      Swal.fire({
        icon: 'success',
        title: 'Nilai Esai Tersimpan',
        text: roundedFinal !== null
          ? `Status: Selesai Dinilai | Nilai Total: ${roundedFinal}`
          : 'Tersimpan. Masih ada soal esai lain yang perlu dinilai.',
        timer: 1300,
        showConfirmButton: false
      });

      if (this.currentQuestionIdx < curAnswers.length - 1) {
        this.currentQuestionIdx++;
      }
      this.renderQuestionNavPills();
      this.renderGradingEditor();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal Menyimpan', text: err.message });
    }
  },

  async deleteSession(sessionId) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'Hapus Jawaban Peserta?',
      html: `Semua jawaban, nilai, dan log ujian milik <b>${this.currentStudentName}</b> akan dihapus permanen.`,
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Ya, Hapus Jawaban',
      cancelButtonText: 'Batal'
    });

    if (!confirm.isConfirmed) return;

    try {
      await API.delete(`/api/sessions/${sessionId}`);
      await Swal.fire({
        icon: 'success',
        title: 'Berhasil Dihapus',
        text: 'Jawaban dan sesi ujian peserta telah dihapus.',
        timer: 1500,
        showConfirmButton: false
      });

      this.currentSessionId = null;
      this.lastLoadedSessionId = null;
      this.currentStudentName = '';
      this.currentQuestionIdx = 0;
      await this.openGrading(this.currentExamId);
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Gagal Menghapus',
        text: err.message || 'Terjadi kesalahan saat menghapus jawaban peserta.'
      });
    }
  }
};

window.GradingManager = GradingManager;
