const ExamManager = {
  allExams: [],
  currentFilter: 'ALL',
  searchQuery: '',
  showAllExams: false,
  currentExamId: null,
  currentExamData: null,
  currentQuestions: [],
  questionFilter: 'ALL',
  editingQuestionId: null,
  editorQuestionType: 'MULTIPLE_CHOICE',
  editorChoices: [
    { key: 'A', text: '' },
    { key: 'B', text: '' },
    { key: 'C', text: '' },
    { key: 'D', text: '' }
  ],
  editorCorrectAnswer: 'A',
  importedQuestions: [],

  classifyExam(ex) {
    const now = new Date();
    const start = new Date(ex.start_time);
    const end = new Date(ex.end_time);
    if (now > end) return 'COMPLETED';
    if (now >= start) return 'ACTIVE';
    return 'SCHEDULED';
  },

  formatShortDate(dateStr) {
    const d = new Date(dateStr);
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) +
      ', ' +
      d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  },

  setFilter(filter) {
    this.currentFilter = filter;
    document.querySelectorAll('.exam-filter-btn').forEach((btn) => {
      const active = btn.getAttribute('data-filter') === filter;
      btn.className = active
        ? 'exam-filter-btn px-4 py-1.5 rounded-full text-xs font-bold examkita-btn-primary shadow-sm'
        : 'exam-filter-btn px-4 py-1.5 rounded-full text-xs font-bold bg-white text-[#1967ab] border border-slate-200 hover:bg-slate-50';
    });
    this.renderExamsGrid();
  },

  setSearch(q) {
    this.searchQuery = (q || '').trim().toLowerCase();
    this.renderExamsGrid();
  },

  toggleShowAll() {
    this.showAllExams = !this.showAllExams;
    const btn = document.getElementById('btn-exams-show-all');
    if (btn) btn.innerText = this.showAllExams ? 'Ringkas' : 'Selengkapnya';
    this.renderExamsGrid();
  },

  async loadExams() {
    const container = document.getElementById('exams-list-container');
    if (!container) return;

    container.innerHTML = `
      <div class="col-span-full bg-white rounded-2xl p-10 text-center text-slate-400">
        <i class="fa-solid fa-spinner fa-spin text-2xl mb-2"></i>
        <p class="text-xs">Memuat daftar ujian...</p>
      </div>`;

    try {
      const res = await API.get('/api/exams');
      this.allExams = res.data || [];
      this.updateExamCounts();
      this.renderExamsGrid();
    } catch (err) {
      container.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-8 text-center text-rose-500 text-sm">${err.message}</div>`;
    }
  },

  updateExamCounts() {
    const set = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.innerText = String(v);
    };
    set('count-exams-all', this.allExams.length);
    set('count-exams-active', this.allExams.filter((e) => this.classifyExam(e) === 'ACTIVE').length);
    set('count-exams-scheduled', this.allExams.filter((e) => this.classifyExam(e) === 'SCHEDULED').length);
    set('count-exams-completed', this.allExams.filter((e) => this.classifyExam(e) === 'COMPLETED').length);
  },

  renderExamsGrid() {
    const container = document.getElementById('exams-list-container');
    if (!container) return;

    const filtered = this.allExams.filter((ex) => {
      const cat = this.classifyExam(ex);
      const matchFilter = this.currentFilter === 'ALL' || cat === this.currentFilter;
      const matchQuery = !this.searchQuery || (ex.title || '').toLowerCase().includes(this.searchQuery);
      return matchFilter && matchQuery;
    });

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="col-span-full bg-white rounded-2xl p-10 text-center border border-dashed border-slate-300">
          <i class="fa-solid fa-file-circle-plus text-slate-300 text-4xl mb-3"></i>
          <p class="text-slate-700 font-bold text-sm">Belum ada ujian yang sesuai.</p>
          <p class="text-slate-400 text-xs mt-1 mb-4">Klik tombol "+ Buat Ujian Baru" untuk membuat jadwal dan soal ujian.</p>
          <button type="button" onclick="ExamManager.openCreateExamModal()" class="px-5 py-2 examkita-btn-gold rounded-xl text-xs font-bold shadow-sm">
            <i class="fa-solid fa-plus mr-1.5"></i> Buat Ujian Baru
          </button>
        </div>`;
      return;
    }

    const displayList = this.showAllExams ? filtered : filtered.slice(0, 6);
    const btnShowAll = document.getElementById('btn-exams-show-all');
    if (btnShowAll) {
      btnShowAll.classList.toggle('hidden', filtered.length <= 6);
    }

    container.innerHTML = displayList
      .map((ex) => {
        const cat = this.classifyExam(ex);
        let statusBadge = '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#dff1fc] text-[#1967ab]">Terjadwal</span>';
        if (cat === 'ACTIVE') {
          statusBadge = '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#dff1fc] text-[#1967ab]">Berlangsung</span>';
        } else if (cat === 'COMPLETED') {
          statusBadge = '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#d4f5dd] text-[#15803d]">Selesai</span>';
        }

        const shuffleBadge = ex.shuffle_questions
          ? '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#fef3c7] text-[#92400e]">Acak Soal</span>'
          : '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">Urutan Tetap</span>';

        return `
          <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md transition-all p-5 flex flex-col justify-between">
            <div>
              <div class="flex items-center justify-between gap-2 mb-2.5">
                ${statusBadge}
                ${shuffleBadge}
              </div>
              <h3 class="font-extrabold text-slate-900 text-base leading-snug mb-1">${ex.title}</h3>
              <p class="text-[11px] text-slate-400 mb-3">EX-${String(ex.id).padStart(3, '0')} - ${ex.creator_name || 'Penyelenggara'}</p>

              <div class="bg-[#eef4fa] rounded-xl p-3 text-[11px] text-slate-700 space-y-1 mb-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span>Durasi: <b>${ex.duration_minutes} Menit</b></span>
                  <span>Soal: <b>${ex.question_count || 0} Soal</b></span>
                </div>
                <div>Mulai: <b>${this.formatShortDate(ex.start_time)}</b></div>
                <div>Selesai: <b>${this.formatShortDate(ex.end_time)}</b></div>
              </div>

              <p class="text-[11px] text-slate-400 mb-3">
                ${ex.participant_count || 0} Peserta terdaftar • ${ex.active_count || 0} Aktif
              </p>
            </div>

            <div class="pt-3 border-t border-slate-200/80 flex flex-wrap items-center gap-1.5">
              <button type="button" onclick="ExamManager.viewExamDetails(${ex.id})"
                class="px-3 py-1.5 rounded-lg bg-[#eef4fa] hover:bg-sky-100 text-[#1967ab] font-bold text-xs transition-colors">
                Kelola Soal
              </button>
              <button type="button" onclick="LiveMonitor.openMonitor(${ex.id})"
                class="px-3 py-1.5 rounded-lg bg-[#eef4fa] hover:bg-sky-100 text-[#1967ab] font-bold text-xs transition-colors">
                Monitor
              </button>
              <button type="button" onclick="GradingManager.openGrading(${ex.id})"
                class="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs transition-colors">
                Nilai
              </button>
              <div class="ml-auto flex items-center gap-1">
                <button type="button" onclick="ExamManager.openEditExamModal(${ex.id})"
                  class="p-1.5 text-slate-400 hover:text-[#1967ab] rounded-lg hover:bg-sky-50 transition-colors" title="Edit Jadwal Ujian">
                  <i class="fa-regular fa-pen-to-square text-xs"></i>
                </button>
                <button type="button" onclick="ExamManager.deleteExam(${ex.id})"
                  class="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors" title="Hapus Ujian">
                  <i class="fa-regular fa-trash-can text-xs"></i>
                </button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  },

  formatDateForInput(dateVal) {
    const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
    if (isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  },

  openCreateExamModal() {
    const now = new Date();
    const inThreeDays = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const form = document.getElementById('form-create-exam');
    if (form) form.reset();

    const editIdInput = document.getElementById('exam-edit-id');
    if (editIdInput) editIdInput.value = '';
    const modalTitle = document.getElementById('modal-exam-title');
    if (modalTitle) modalTitle.innerText = 'Buat Jadwal Ujian Baru';
    const saveBtn = document.getElementById('btn-save-exam');
    if (saveBtn) saveBtn.innerText = 'Simpan Jadwal';

    const durInput = document.getElementById('exam-duration');
    if (durInput) durInput.value = '60';
    const startInput = document.getElementById('exam-start-time');
    if (startInput) startInput.value = this.formatDateForInput(now);
    const endInput = document.getElementById('exam-end-time');
    if (endInput) endInput.value = this.formatDateForInput(inThreeDays);

    const modal = document.getElementById('modal-create-exam');
    if (modal) modal.classList.remove('hidden');
  },

  openEditExamModal(examId) {
    if (!examId) return;
    const exam = this.allExams.find((e) => Number(e.id) === Number(examId))
      || (this.currentExamData && Number(this.currentExamData.id) === Number(examId) ? this.currentExamData : null);
    if (!exam) return;

    const editIdInput = document.getElementById('exam-edit-id');
    if (editIdInput) editIdInput.value = String(exam.id);
    const modalTitle = document.getElementById('modal-exam-title');
    if (modalTitle) modalTitle.innerText = 'Edit Jadwal Ujian';
    const saveBtn = document.getElementById('btn-save-exam');
    if (saveBtn) saveBtn.innerText = 'Simpan Perubahan';

    document.getElementById('exam-title').value = exam.title || '';
    document.getElementById('exam-desc').value = exam.description || '';
    document.getElementById('exam-duration').value = String(exam.duration_minutes || 60);
    document.getElementById('exam-start-time').value = this.formatDateForInput(exam.start_time);
    document.getElementById('exam-end-time').value = this.formatDateForInput(exam.end_time);
    document.getElementById('exam-shuffle').checked = !!exam.shuffle_questions;
    const shuffleChoicesEl = document.getElementById('exam-shuffle-choices');
    if (shuffleChoicesEl) shuffleChoicesEl.checked = !!exam.shuffle_choices;

    const modal = document.getElementById('modal-create-exam');
    if (modal) modal.classList.remove('hidden');
  },

  closeCreateExamModal() {
    const modal = document.getElementById('modal-create-exam');
    if (modal) modal.classList.add('hidden');
  },

  async handleCreateExam(e) {
    e.preventDefault();
    const editId = (document.getElementById('exam-edit-id')?.value || '').trim();
    const title = document.getElementById('exam-title').value.trim();
    const description = document.getElementById('exam-desc').value.trim();
    const duration_minutes = parseInt(document.getElementById('exam-duration').value, 10);
    const start_time = document.getElementById('exam-start-time').value;
    const end_time = document.getElementById('exam-end-time').value;
    const shuffle_questions = document.getElementById('exam-shuffle').checked;
    const shuffle_choices = document.getElementById('exam-shuffle-choices')?.checked || false;

    if (new Date(end_time) <= new Date(start_time)) {
      Swal.fire({
        icon: 'warning',
        title: 'Jadwal Tidak Valid',
        text: 'Waktu selesai ujian harus lebih lambat dari waktu mulai.'
      });
      return;
    }

    const payload = {
      title,
      description,
      duration_minutes,
      start_time,
      end_time,
      shuffle_questions,
      shuffle_choices
    };

    try {
      if (editId) {
        await API.put(`/api/exams/${editId}`, payload);
        Swal.fire({ icon: 'success', title: 'Jadwal Ujian Diperbarui', timer: 1200, showConfirmButton: false });
        this.closeCreateExamModal();
        await this.loadExams();
        if (App.currentView === 'view-exam-detail' && Number(this.currentExamId) === Number(editId)) {
          await this.viewExamDetails(editId, this.editingQuestionId);
        }
      } else {
        await API.post('/api/exams', payload);
        Swal.fire({ icon: 'success', title: 'Ujian Berhasil Dibuat', timer: 1200, showConfirmButton: false });
        this.closeCreateExamModal();
        document.getElementById('form-create-exam').reset();
        await this.loadExams();
      }
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: editId ? 'Gagal Memperbarui Ujian' : 'Gagal Membuat Ujian',
        text: err.message
      });
    }
  },

  async deleteExam(examId) {
    const confirm = await Swal.fire({
      title: 'Hapus Ujian?',
      text: 'Semua soal dan data pengerjaan ujian ini akan ikut terhapus!',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      confirmButtonText: 'Ya, Hapus',
      cancelButtonText: 'Batal'
    });

    if (confirm.isConfirmed) {
      try {
        await API.delete(`/api/exams/${examId}`);
        if (Number(this.currentExamId) === Number(examId)) {
          this.currentExamId = null;
          this.currentExamData = null;
          this.currentQuestions = [];
        }
        Swal.fire({ icon: 'success', title: 'Ujian Dihapus', timer: 1000, showConfirmButton: false });
        this.loadExams();
      } catch (err) {
        Swal.fire({ icon: 'error', title: 'Gagal', text: err.message });
      }
    }
  },

  async viewExamDetails(examId, selectQuestionId = null) {
    const isSwitchingExam = Number(this.currentExamId) !== Number(examId);
    this.currentExamId = Number(examId);
    if (isSwitchingExam) {
      this.questionFilter = 'ALL';
      document.querySelectorAll('.q-filter-btn').forEach((btn) => {
        const active = btn.getAttribute('data-qfilter') === 'ALL';
        btn.className = active
          ? 'q-filter-btn py-1.5 px-2 rounded-lg text-xs font-bold examkita-btn-primary'
          : 'q-filter-btn py-1.5 px-2 rounded-lg text-xs font-bold bg-[#eef4fa] text-[#1967ab] hover:bg-sky-100';
      });
    }
    App.showView('view-exam-detail');

    const questionsList = document.getElementById('questions-list-body');
    if (questionsList) {
      questionsList.innerHTML = `
        <div class="text-center py-8 text-slate-400 text-xs">
          <i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Memuat daftar soal...
        </div>`;
    }

    try {
      const res = await API.get(`/api/exams/${examId}`);
      const exam = res.data;
      this.currentExamData = exam;
      this.currentQuestions = exam.questions || [];

      const titleEl = document.getElementById('detail-exam-title');
      if (titleEl) titleEl.innerText = exam.title;

      const statusBadge = document.getElementById('detail-exam-status-badge');
      if (statusBadge) {
        const cat = this.classifyExam(exam);
        statusBadge.innerText = cat === 'ACTIVE' ? 'Berlangsung' : cat === 'COMPLETED' ? 'Selesai' : 'Terjadwal';
      }

      const metaEl = document.getElementById('detail-exam-meta');
      if (metaEl) {
        metaEl.innerText = `${this.formatShortDate(exam.start_time)} • ${exam.duration_minutes} Menit • ${this.currentQuestions.length} Soal`;
      }

      const toggleShuffle = document.getElementById('toggle-shuffle-questions');
      if (toggleShuffle) toggleShuffle.checked = !!exam.shuffle_questions;

      const toggleChoiceShuffle = document.getElementById('toggle-shuffle-choices');
      if (toggleChoiceShuffle) {
        const storedChoiceShuffle = exam.shuffle_choices !== undefined && exam.shuffle_choices !== null
          ? !!exam.shuffle_choices
          : localStorage.getItem(`examkita_shuffle_choices_${exam.id}`) === '1';
        toggleChoiceShuffle.checked = storedChoiceShuffle;
      }

      this.updateQuestionCounts();

      if (this.currentQuestions.length > 0) {
        const target = selectQuestionId
          ? this.currentQuestions.find((q) => Number(q.id) === Number(selectQuestionId))
          : this.currentQuestions[0];
        this.loadQuestionIntoEditor(target || this.currentQuestions[0]);
      } else {
        this.startNewQuestion();
      }

      this.renderQuestionsSidebarList();
    } catch (err) {
      if (questionsList) {
        questionsList.innerHTML = `<div class="text-center text-rose-500 py-6 text-xs">${err.message}</div>`;
      }
    }
  },

  async toggleExamShuffle(checked) {
    if (!this.currentExamId) return;
    try {
      await API.put(`/api/exams/${this.currentExamId}`, { shuffle_questions: checked ? 1 : 0 });
      if (this.currentExamData) this.currentExamData.shuffle_questions = checked ? 1 : 0;
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: checked ? 'Acak urutan soal diaktifkan' : 'Acak urutan soal dinonaktifkan',
        showConfirmButton: false,
        timer: 1400
      });
    } catch (err) {
      const el = document.getElementById('toggle-shuffle-questions');
      if (el) el.checked = !checked;
      Swal.fire({ icon: 'error', title: 'Gagal Mengubah Pengacakan', text: err.message });
    }
  },

  async toggleChoiceShuffle(checked) {
    if (!this.currentExamId) return;
    localStorage.setItem(`examkita_shuffle_choices_${this.currentExamId}`, checked ? '1' : '0');
    try {
      await API.put(`/api/exams/${this.currentExamId}`, { shuffle_choices: checked ? 1 : 0 });
      if (this.currentExamData) this.currentExamData.shuffle_choices = checked ? 1 : 0;
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: checked ? 'Acak pilihan jawaban diaktifkan' : 'Acak pilihan jawaban dinonaktifkan',
        showConfirmButton: false,
        timer: 1400
      });
    } catch (err) {
      const el = document.getElementById('toggle-shuffle-choices');
      if (el) el.checked = !checked;
      Swal.fire({ icon: 'error', title: 'Gagal Mengubah Pengacakan', text: err.message });
    }
  },

  setQuestionFilter(filter) {
    this.questionFilter = filter;
    document.querySelectorAll('.q-filter-btn').forEach((btn) => {
      const active = btn.getAttribute('data-qfilter') === filter;
      btn.className = active
        ? 'q-filter-btn py-1.5 px-2 rounded-lg text-xs font-bold examkita-btn-primary'
        : 'q-filter-btn py-1.5 px-2 rounded-lg text-xs font-bold bg-[#eef4fa] text-[#1967ab] hover:bg-sky-100';
    });
    this.renderQuestionsSidebarList();
  },

  updateQuestionCounts() {
    const pgCount = this.currentQuestions.filter((q) => q.question_type === 'MULTIPLE_CHOICE').length;
    const essayCount = this.currentQuestions.filter((q) => q.question_type === 'ESSAY').length;
    const set = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.innerText = String(v);
    };
    set('q-count-all', this.currentQuestions.length);
    set('q-count-pg', pgCount);
    set('q-count-essay', essayCount);
  },

  renderQuestionsSidebarList() {
    const container = document.getElementById('questions-list-body');
    if (!container) return;

    const filtered = this.currentQuestions.filter(
      (q) => this.questionFilter === 'ALL' || q.question_type === this.questionFilter
    );

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="text-center py-8 text-slate-400 text-xs">
          Belum ada soal pada filter ini.
        </div>`;
      return;
    }

    container.innerHTML = filtered
      .map((q) => {
        const globalIdx = this.currentQuestions.findIndex((item) => item.id === q.id);
        const isSelected = Number(this.editingQuestionId) === Number(q.id);
        const isPG = q.question_type === 'MULTIPLE_CHOICE';

        return `
          <div onclick="ExamManager.selectQuestion(${q.id})"
            class="px-3.5 py-2.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-2 ${
              isSelected
                ? 'border-[#1967ab] bg-[#eef5fc] shadow-sm'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-7 h-7 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 ${
                isSelected ? 'bg-[#1967ab] text-white' : 'bg-[#eef4fa] text-[#1967ab]'
              }">
                ${globalIdx + 1}
              </span>
              <span class="text-xs text-slate-700 font-medium truncate">${App.escapeHtml(q.question_text)}</span>
            </div>
            <div class="flex items-center gap-1.5 shrink-0" onclick="event.stopPropagation()">
              <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">
                ${isPG ? 'PG' : 'Esai'}
              </span>
              <button type="button" onclick="ExamManager.deleteQuestion(${q.id})"
                class="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors" title="Hapus Soal">
                <i class="fa-regular fa-trash-can text-xs"></i>
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  },

  selectQuestion(qId) {
    const q = this.currentQuestions.find((item) => Number(item.id) === Number(qId));
    if (!q) return;
    this.loadQuestionIntoEditor(q);
    this.renderQuestionsSidebarList();
  },

  loadQuestionIntoEditor(q) {
    this.editingQuestionId = q.id;
    const idx = this.currentQuestions.findIndex((item) => item.id === q.id);

    document.getElementById('editor-q-heading').innerText = `Editor Soal No.${idx + 1}`;
    const statusEl = document.getElementById('editor-q-status');
    if (statusEl) {
      statusEl.innerText = 'Tersimpan';
      statusEl.className = 'text-xs font-bold text-emerald-600';
    }

    document.getElementById('editor-q-text').value = q.question_text || '';
    document.getElementById('editor-q-weight').value = q.weight || 10;

    const mediaInput = document.getElementById('editor-q-media-file');
    if (mediaInput) mediaInput.value = '';
    const mediaPreview = document.getElementById('editor-q-media-preview');
    if (mediaPreview) {
      if (q.media_url) {
        mediaPreview.classList.remove('hidden');
        mediaPreview.innerHTML = `<a href="${q.media_url}" target="_blank" class="text-xs font-bold text-[#1967ab] hover:underline"><i class="fa-solid fa-paperclip mr-1"></i>Media Terlampir</a>`;
      } else {
        mediaPreview.classList.add('hidden');
        mediaPreview.innerHTML = '';
      }
    }

    this.editorChoices = Array.isArray(q.choices) && q.choices.length > 0
      ? q.choices.map((c) => ({ key: c.key, text: c.text || '' }))
      : [
          { key: 'A', text: '' },
          { key: 'B', text: '' },
          { key: 'C', text: '' },
          { key: 'D', text: '' }
        ];
    this.editorCorrectAnswer = q.correct_answer || 'A';
    document.getElementById('editor-essay-key').value = q.question_type === 'ESSAY' ? (q.correct_answer || '') : '';

    this.setEditorQuestionType(q.question_type || 'MULTIPLE_CHOICE');

    const delBtn = document.getElementById('editor-btn-delete');
    if (delBtn) delBtn.classList.remove('hidden');
  },

  startNewQuestion() {
    this.editingQuestionId = null;
    const nextNum = this.currentQuestions.length + 1;

    document.getElementById('editor-q-heading').innerText = `Editor Soal Baru (#${nextNum})`;
    const statusEl = document.getElementById('editor-q-status');
    if (statusEl) {
      statusEl.innerText = 'Belum disimpan';
      statusEl.className = 'text-xs font-bold text-amber-600';
    }

    document.getElementById('editor-q-text').value = '';
    document.getElementById('editor-q-weight').value = 10;
    document.getElementById('editor-essay-key').value = '';

    const mediaInput = document.getElementById('editor-q-media-file');
    if (mediaInput) mediaInput.value = '';
    const mediaPreview = document.getElementById('editor-q-media-preview');
    if (mediaPreview) {
      mediaPreview.classList.add('hidden');
      mediaPreview.innerHTML = '';
    }

    this.editorChoices = [
      { key: 'A', text: '' },
      { key: 'B', text: '' },
      { key: 'C', text: '' },
      { key: 'D', text: '' }
    ];
    this.editorCorrectAnswer = 'A';
    this.setEditorQuestionType('MULTIPLE_CHOICE');

    const delBtn = document.getElementById('editor-btn-delete');
    if (delBtn) delBtn.classList.add('hidden');

    this.renderQuestionsSidebarList();
  },

  resetEditor() {
    if (this.editingQuestionId) {
      const q = this.currentQuestions.find((item) => Number(item.id) === Number(this.editingQuestionId));
      if (q) {
        this.loadQuestionIntoEditor(q);
        return;
      }
    }
    this.startNewQuestion();
  },

  setEditorQuestionType(type) {
    this.editorQuestionType = type === 'ESSAY' ? 'ESSAY' : 'MULTIPLE_CHOICE';
    const mcSec = document.getElementById('editor-mc-section');
    const essaySec = document.getElementById('editor-essay-section');
    const btnEssay = document.getElementById('editor-type-essay-btn');
    const btnMC = document.getElementById('editor-type-mc-btn');

    if (this.editorQuestionType === 'MULTIPLE_CHOICE') {
      if (mcSec) mcSec.classList.remove('hidden');
      if (essaySec) essaySec.classList.add('hidden');
      if (btnMC) btnMC.className = 'px-5 py-1.5 text-xs font-bold transition-colors examkita-btn-primary';
      if (btnEssay) btnEssay.className = 'px-5 py-1.5 text-xs font-bold transition-colors bg-white text-[#1967ab]';
      this.renderEditorChoices();
    } else {
      if (mcSec) mcSec.classList.add('hidden');
      if (essaySec) essaySec.classList.remove('hidden');
      if (btnEssay) btnEssay.className = 'px-5 py-1.5 text-xs font-bold transition-colors examkita-btn-primary';
      if (btnMC) btnMC.className = 'px-5 py-1.5 text-xs font-bold transition-colors bg-white text-[#1967ab]';
    }
  },

  renderEditorChoices() {
    const list = document.getElementById('editor-choices-list');
    if (!list) return;

    list.innerHTML = this.editorChoices
      .map((c, idx) => {
        const isCorrect = this.editorCorrectAnswer === c.key;
        return `
          <div class="flex items-center gap-3 px-3.5 py-2.5 rounded-xl border transition-all ${
            isCorrect ? 'bg-[#dcfce7] border-[#22c55e]' : 'bg-white border-slate-300'
          }">
            <input type="radio" name="editor-correct-choice" value="${c.key}" ${isCorrect ? 'checked' : ''}
              onchange="ExamManager.setEditorCorrectChoice('${c.key}')" class="w-4 h-4 accent-[#16a34a] cursor-pointer">
            <span class="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
              isCorrect ? 'bg-[#22c55e] text-white' : 'bg-[#eef4fa] text-[#1967ab] border border-sky-200'
            }">
              ${c.key}
            </span>
            <input type="text" value="${(c.text || '').replace(/"/g, '&quot;')}"
              oninput="ExamManager.updateEditorChoiceText(${idx}, this.value)"
              class="flex-1 bg-transparent text-sm font-medium text-slate-800 outline-none"
              placeholder="Ketik teks pilihan ${c.key}...">
            ${
              this.editorChoices.length > 2
                ? `<button type="button" onclick="ExamManager.removeEditorChoice(${idx})" class="text-slate-400 hover:text-rose-500 text-xs px-1" title="Hapus Pilihan">
                     <i class="fa-solid fa-xmark"></i>
                   </button>`
                : ''
            }
          </div>
        `;
      })
      .join('');
  },

  setEditorCorrectChoice(key) {
    this.editorCorrectAnswer = key;
    this.renderEditorChoices();
  },

  updateEditorChoiceText(idx, val) {
    if (this.editorChoices[idx]) {
      this.editorChoices[idx].text = val;
    }
  },

  addEditorChoice() {
    if (this.editorChoices.length >= 6) return;
    const nextLetter = String.fromCharCode(65 + this.editorChoices.length);
    this.editorChoices.push({ key: nextLetter, text: '' });
    this.renderEditorChoices();
  },

  removeEditorChoice(idx) {
    if (this.editorChoices.length <= 2) return;
    this.editorChoices.splice(idx, 1);
    this.editorChoices = this.editorChoices.map((c, i) => ({
      key: String.fromCharCode(65 + i),
      text: c.text
    }));
    if (!this.editorChoices.some((c) => c.key === this.editorCorrectAnswer)) {
      this.editorCorrectAnswer = this.editorChoices[0].key;
    }
    this.renderEditorChoices();
  },

  navigateEditorQuestion(delta) {
    if (this.currentQuestions.length === 0) return;
    if (!this.editingQuestionId) {
      this.selectQuestion(this.currentQuestions[0].id);
      return;
    }
    const idx = this.currentQuestions.findIndex((q) => Number(q.id) === Number(this.editingQuestionId));
    const nextIdx = idx + delta;
    if (nextIdx >= 0 && nextIdx < this.currentQuestions.length) {
      this.selectQuestion(this.currentQuestions[nextIdx].id);
    }
  },

  async saveEditorQuestion(e) {
    e.preventDefault();
    if (!this.currentExamId) return;

    const question_text = document.getElementById('editor-q-text').value.trim();
    const weight = parseInt(document.getElementById('editor-q-weight').value, 10) || 10;
    const question_type = this.editorQuestionType;

    if (!question_text) {
      Swal.fire({ icon: 'warning', title: 'Teks Soal Kosong', text: 'Silakan isi pertanyaan soal terlebih dahulu.' });
      return;
    }

    let choices = null;
    let correct_answer = null;

    if (question_type === 'MULTIPLE_CHOICE') {
      choices = this.editorChoices.map((c) => ({ key: c.key, text: (c.text || '').trim() }));
      const nonEmptyChoices = choices.filter((c) => c.text.length > 0);
      if (nonEmptyChoices.length < 2) {
        Swal.fire({ icon: 'warning', title: 'Pilihan Jawaban Kurang', text: 'Isi minimal 2 pilihan jawaban untuk soal Pilihan Ganda.' });
        return;
      }
      const selectedChoice = choices.find((c) => c.key === this.editorCorrectAnswer);
      if (!selectedChoice || !selectedChoice.text) {
        Swal.fire({ icon: 'warning', title: 'Kunci Jawaban Kosong', text: 'Kunci jawaban yang dipilih harus memiliki teks jawaban.' });
        return;
      }
      choices = nonEmptyChoices;
      correct_answer = this.editorCorrectAnswer;
    } else {
      correct_answer = document.getElementById('editor-essay-key').value.trim();
    }

    try {
      let savedQuestionId = this.editingQuestionId;

      if (this.editingQuestionId) {
        const curQ = this.currentQuestions.find((q) => Number(q.id) === Number(this.editingQuestionId));
        await API.put(`/api/questions/${this.editingQuestionId}`, {
          question_text,
          question_type,
          weight,
          choices,
          correct_answer,
          order_index: curQ ? curQ.order_index : 0
        });
      } else {
        const res = await API.post(`/api/exams/${this.currentExamId}/questions`, {
          question_text,
          question_type,
          weight,
          choices,
          correct_answer,
          order_index: this.currentQuestions.length + 1
        });
        savedQuestionId = res.data.id;
      }

      const mediaInput = document.getElementById('editor-q-media-file');
      if (mediaInput && mediaInput.files && mediaInput.files[0] && savedQuestionId) {
        const formData = new FormData();
        formData.append('media', mediaInput.files[0]);
        await API.post(`/api/questions/${savedQuestionId}/media`, formData);
      }

      Swal.fire({
        icon: 'success',
        title: this.editingQuestionId ? 'Soal Diperbarui' : 'Soal Ditambahkan',
        timer: 1000,
        showConfirmButton: false
      });

      await this.viewExamDetails(this.currentExamId, savedQuestionId);
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal Menyimpan Soal', text: err.message });
    }
  },

  deleteCurrentEditorQuestion() {
    if (this.editingQuestionId) {
      this.deleteQuestion(this.editingQuestionId);
    }
  },

  async deleteQuestion(qId) {
    const confirm = await Swal.fire({
      title: 'Hapus Soal?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      confirmButtonText: 'Ya, Hapus',
      cancelButtonText: 'Batal'
    });

    if (confirm.isConfirmed) {
      try {
        await API.delete(`/api/questions/${qId}`);
        Swal.fire({ icon: 'success', title: 'Soal Dihapus', timer: 1000, showConfirmButton: false });
        if (Number(this.editingQuestionId) === Number(qId)) {
          this.editingQuestionId = null;
        }
        await this.viewExamDetails(this.currentExamId);
      } catch (err) {
        Swal.fire({ icon: 'error', title: 'Gagal', text: err.message });
      }
    }
  },

  async downloadReport(examId) {
    try {
      const blob = await API.get(`/api/exams/${examId}/report`);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Rekapitulasi_Ujian_${examId}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal Mengunduh Laporan', text: err.message });
    }
  },

  downloadTemplateExcel() {
    if (typeof XLSX === 'undefined') {
      Swal.fire({ icon: 'error', title: 'Library Belum Siap', text: 'Library XLSX sedang dimuat. Silakan coba sebentar lagi.' });
      return;
    }

    const templateData = [
      {
        'No': 1,
        'Tipe Soal': 'PILIHAN_GANDA',
        'Teks Soal': 'Model pengembangan perangkat lunak yang menggunakan siklus sekuensial linear adalah...',
        'Pilihan A': 'Waterfall Model',
        'Pilihan B': 'Agile Scrum',
        'Pilihan C': 'Extreme Programming',
        'Pilihan D': 'Spiral Model',
        'Kunci Jawaban': 'A',
        'Bobot Nilai': 20
      },
      {
        'No': 2,
        'Tipe Soal': 'PILIHAN_GANDA',
        'Teks Soal': 'Diagram UML yang memodelkan siklus hidup (lifecycle) dari suatu objek adalah...',
        'Pilihan A': 'Class Diagram',
        'Pilihan B': 'State Machine Diagram',
        'Pilihan C': 'Sequence Diagram',
        'Pilihan D': 'Component Diagram',
        'Kunci Jawaban': 'B',
        'Bobot Nilai': 20
      },
      {
        'No': 3,
        'Tipe Soal': 'ESAI',
        'Teks Soal': 'Jelaskan mengapa fitur fullscreen dan deteksi perpindahan tab penting dalam ujian online!',
        'Pilihan A': '',
        'Pilihan B': '',
        'Pilihan C': '',
        'Pilihan D': '',
        'Kunci Jawaban': 'Panduan: Menjaga integritas ujian dan mencegah membuka tab contekan.',
        'Bobot Nilai': 30
      }
    ];

    const worksheet = XLSX.utils.json_to_sheet(templateData);
    worksheet['!cols'] = [
      { wch: 6 },
      { wch: 18 },
      { wch: 45 },
      { wch: 22 },
      { wch: 22 },
      { wch: 22 },
      { wch: 22 },
      { wch: 25 },
      { wch: 12 }
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Soal');
    XLSX.writeFile(workbook, 'Template_Soal_ExamKita.xlsx');
  },

  openImportModal() {
    this.importedQuestions = [];
    const input = document.getElementById('import-excel-file');
    if (input) input.value = '';

    const preview = document.getElementById('import-preview-container');
    if (preview) preview.classList.add('hidden');

    const btnSave = document.getElementById('btn-save-import');
    if (btnSave) btnSave.disabled = true;

    document.getElementById('modal-import-excel').classList.remove('hidden');
  },

  closeImportModal() {
    document.getElementById('modal-import-excel').classList.add('hidden');
  },

  handleExcelFileChange(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        const rawRows = XLSX.utils.sheet_to_json(worksheet);
        if (rawRows.length === 0) {
          Swal.fire({ icon: 'warning', title: 'File Kosong', text: 'Tidak ada baris data soal yang ditemukan di file Excel.' });
          return;
        }

        const parsedQuestions = [];
        rawRows.forEach((row, idx) => {
          const getVal = (keys) => {
            for (const k of keys) {
              const foundKey = Object.keys(row).find((rk) => rk.toLowerCase().trim() === k.toLowerCase().trim());
              if (foundKey && row[foundKey] !== undefined) return String(row[foundKey]).trim();
            }
            return '';
          };

          const text = getVal(['Teks Soal', 'Soal', 'Pertanyaan', 'Question']);
          if (!text) return;

          const rawType = getVal(['Tipe Soal', 'Tipe', 'Type']).toUpperCase();
          const isEssay = rawType.includes('ESAI') || rawType.includes('ESSAY') || rawType.includes('URAIAN');
          const type = isEssay ? 'ESSAY' : 'MULTIPLE_CHOICE';

          const weight = parseInt(getVal(['Bobot Nilai', 'Bobot', 'Weight', 'Poin']), 10) || 10;
          const keyAns = getVal(['Kunci Jawaban', 'Kunci', 'Key', 'Answer']);

          let choices = null;
          let correct_answer = keyAns;

          if (!isEssay) {
            const optA = getVal(['Pilihan A', 'Opsi A', 'A']);
            const optB = getVal(['Pilihan B', 'Opsi B', 'B']);
            const optC = getVal(['Pilihan C', 'Opsi C', 'C']);
            const optD = getVal(['Pilihan D', 'Opsi D', 'D']);

            choices = [
              { key: 'A', text: optA },
              { key: 'B', text: optB },
              { key: 'C', text: optC },
              { key: 'D', text: optD }
            ].filter((c) => c.text && c.text.length > 0);

            const rawKey = keyAns ? keyAns.toUpperCase().charAt(0) : '';
            correct_answer = choices.some((c) => c.key === rawKey) ? rawKey : (choices[0] ? choices[0].key : 'A');
          }

          parsedQuestions.push({
            order_index: this.currentQuestions.length + idx + 1,
            question_text: text,
            question_type: type,
            weight,
            choices,
            correct_answer
          });
        });

        if (parsedQuestions.length === 0) {
          Swal.fire({ icon: 'warning', title: 'Data Tidak Sesuai', text: 'Tidak dapat menemukan butir soal. Pastikan menggunakan format template yang benar.' });
          return;
        }

        this.importedQuestions = parsedQuestions;

        const tbody = document.getElementById('import-preview-body');
        tbody.innerHTML = parsedQuestions
          .map(
            (q, i) => `
          <tr class="border-b border-slate-100 hover:bg-slate-50">
            <td class="p-2 font-semibold text-slate-500">${i + 1}</td>
            <td class="p-2">
              <span class="px-2 py-0.5 rounded text-[10px] font-bold ${q.question_type === 'ESSAY' ? 'bg-purple-100 text-purple-700' : 'bg-sky-100 text-[#1967ab]'}">
                ${q.question_type === 'ESSAY' ? 'Esai' : 'PG'}
              </span>
            </td>
            <td class="p-2 text-slate-800 font-medium">${App.escapeHtml(q.question_text)}</td>
            <td class="p-2 font-bold text-emerald-700">${App.escapeHtml(q.correct_answer || '-')}</td>
            <td class="p-2 font-semibold text-slate-600">${q.weight}</td>
          </tr>
        `
          )
          .join('');

        document.getElementById('import-preview-count').innerText = `${parsedQuestions.length} Soal`;
        document.getElementById('import-preview-container').classList.remove('hidden');
        document.getElementById('btn-save-import').disabled = false;
      } catch (err) {
        console.error('Error reading excel:', err);
        Swal.fire({ icon: 'error', title: 'Gagal Membaca File', text: err.message });
      }
    };
    reader.readAsArrayBuffer(file);
  },

  async saveImportedQuestions() {
    if (!this.importedQuestions || this.importedQuestions.length === 0) return;
    const btnSave = document.getElementById('btn-save-import');

    try {
      btnSave.disabled = true;
      btnSave.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Mengimpor...';

      const res = await API.post(`/api/exams/${this.currentExamId}/questions/import`, {
        questions: this.importedQuestions
      });

      Swal.fire({
        icon: 'success',
        title: 'Impor Berhasil!',
        text: res.message || `${this.importedQuestions.length} butir soal berhasil ditambahkan ke bank soal.`,
        timer: 1500,
        showConfirmButton: false
      });

      this.closeImportModal();
      this.viewExamDetails(this.currentExamId);
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal Mengimpor', text: err.message });
    } finally {
      btnSave.disabled = false;
      btnSave.innerHTML = '<i class="fa-solid fa-cloud-arrow-up mr-1.5"></i> Simpan ke Bank Soal';
    }
  }
};

window.ExamManager = ExamManager;
