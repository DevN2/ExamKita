// Bank Soal & Jadwal Ujian (Shiva - FR-02)
const ExamManager = {
  currentExamId: null,

  isTeacher() {
    return typeof App !== 'undefined' && App.currentUser && App.currentUser.role === 'PENYELENGGARA';
  },

  denyQuestionAccess() {
    Swal.fire({
      icon: 'error',
      title: 'Akses Ditolak',
      text: 'Akun Admin tidak dapat menambah, mengubah, atau menghapus soal. Silakan gunakan akun Guru (Penyelenggara).'
    });
  },

  async loadExams() {
    const container = document.getElementById('exams-list-container');
    if (!container) return;

    container.innerHTML = `
      <div class="col-span-full text-center py-12 text-slate-400">
        <i class="fa-solid fa-spinner fa-spin text-2xl mb-2"></i>
        <p>Memuat daftar ujian...</p>
      </div>`;

    try {
      const res = await API.get('/api/exams');
      const exams = res.data;

      if (exams.length === 0) {
        container.innerHTML = `
          <div class="col-span-full bg-white rounded-xl p-8 text-center border border-dashed border-slate-300">
            <i class="fa-solid fa-file-circle-plus text-slate-300 text-4xl mb-3"></i>
            <p class="text-slate-600 font-medium">Belum ada ujian yang dibuat.</p>
            <p class="text-slate-400 text-sm mb-4">Klik tombol "Buat Ujian Baru" untuk mulai membuat soal.</p>
            <button onclick="ExamManager.openCreateExamModal()" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-semibold shadow-sm">
              <i class="fa-solid fa-plus mr-1.5"></i> Buat Ujian Pertama
            </button>
          </div>`;
        return;
      }

      container.innerHTML = exams
        .map(
          (ex) => `
        <div class="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow p-5 flex flex-col justify-between">
          <div>
            <div class="flex items-start justify-between gap-2 mb-2">
              <h3 class="font-bold text-slate-800 text-lg leading-tight">${ex.title}</h3>
              <span class="text-xs px-2.5 py-1 rounded-full font-semibold ${
                ex.shuffle_questions ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'
              }">
                ${ex.shuffle_questions ? '<i class="fa-solid fa-shuffle mr-1"></i>Acak Soal' : 'Urut'}
              </span>
            </div>
            <p class="text-slate-500 text-sm line-clamp-2 mb-4">${ex.description || 'Tidak ada deskripsi.'}</p>
            
            <div class="grid grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-lg mb-4">
              <div><i class="fa-regular fa-clock mr-1 text-slate-400"></i> Durasi: <b>${ex.duration_minutes} Menit</b></div>
              <div><i class="fa-solid fa-list-check mr-1 text-slate-400"></i> Soal: <b>${ex.question_count} Soal</b></div>
              <div class="col-span-2"><i class="fa-regular fa-calendar mr-1 text-slate-400"></i> Mulai: ${new Date(ex.start_time).toLocaleString('id-ID')}</div>
              <div class="col-span-2"><i class="fa-solid fa-flag-checkered mr-1 text-slate-400"></i> Selesai: ${new Date(ex.end_time).toLocaleString('id-ID')}</div>
            </div>
          </div>

          <div class="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <button onclick="ExamManager.viewExamDetails(${ex.id})" class="flex-1 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold rounded-lg text-xs text-center">
              ${this.isTeacher() ? '<i class="fa-solid fa-pen-to-square mr-1"></i> Kelola Soal' : '<i class="fa-solid fa-eye mr-1"></i> Lihat Soal'}
            </button>
            <button onclick="LiveMonitor.openMonitor(${ex.id})" class="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold rounded-lg text-xs text-center" title="Live Anti-Cheat Monitor">
              <i class="fa-solid fa-shield-halved mr-1"></i> Monitor
            </button>
            <button onclick="GradingManager.openGrading(${ex.id})" class="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold rounded-lg text-xs text-center" title="Koreksi Esai & Nilai">
              <i class="fa-solid fa-award mr-1"></i> Nilai
            </button>
            <button onclick="ExamManager.downloadReport(${ex.id})" class="px-2 py-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100" title="Unduh Laporan Excel (CSV)">
              <i class="fa-solid fa-file-excel text-emerald-600"></i>
            </button>
            <button onclick="ExamManager.deleteExam(${ex.id})" class="px-2 py-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50" title="Hapus Ujian">
              <i class="fa-regular fa-trash-can"></i>
            </button>
          </div>
        </div>
      `
        )
        .join('');
    } catch (err) {
      container.innerHTML = `<div class="col-span-full text-center text-red-500 py-6">${err.message}</div>`;
    }
  },

  openCreateExamModal() {
    const now = new Date();
    const inThreeDays = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

    const pad = (n) => String(n).padStart(2, '0');
    const toInputVal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

    const startInput = document.getElementById('exam-start-time');
    if (startInput) startInput.value = toInputVal(now);

    const endInput = document.getElementById('exam-end-time');
    if (endInput) endInput.value = toInputVal(inThreeDays);

    const modal = document.getElementById('modal-create-exam');
    if (modal) modal.classList.remove('hidden');
  },

  closeCreateExamModal() {
    const modal = document.getElementById('modal-create-exam');
    if (modal) modal.classList.add('hidden');
  },

  async handleCreateExam(e) {
    e.preventDefault();
    const title = document.getElementById('exam-title').value.trim();
    const description = document.getElementById('exam-desc').value.trim();
    const duration_minutes = parseInt(document.getElementById('exam-duration').value, 10);
    const start_time = document.getElementById('exam-start-time').value;
    const end_time = document.getElementById('exam-end-time').value;
    const shuffle_questions = document.getElementById('exam-shuffle').checked;

    try {
      await API.post('/api/exams', {
        title,
        description,
        duration_minutes,
        start_time,
        end_time,
        shuffle_questions
      });

      Swal.fire({ icon: 'success', title: 'Ujian Berhasil Dibuat', timer: 1200, showConfirmButton: false });
      this.closeCreateExamModal();
      document.getElementById('form-create-exam').reset();
      this.loadExams();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal Membuat Ujian', text: err.message });
    }
  },

  async deleteExam(examId) {
    const confirm = await Swal.fire({
      title: 'Hapus Ujian?',
      text: 'Semua soal dan data pengerjaan ujian ini akan ikut terhapus!',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Ya, Hapus',
      cancelButtonText: 'Batal'
    });

    if (confirm.isConfirmed) {
      try {
        await API.delete(`/api/exams/${examId}`);
        Swal.fire({ icon: 'success', title: 'Ujian Dihapus', timer: 1000, showConfirmButton: false });
        this.loadExams();
      } catch (err) {
        Swal.fire({ icon: 'error', title: 'Gagal', text: err.message });
      }
    }
  },

  async viewExamDetails(examId) {
    this.currentExamId = examId;
    App.showView('view-exam-detail');

    const canManageQuestions = this.isTeacher();
    const actionsEl = document.getElementById('exam-detail-actions');
    if (actionsEl) {
      actionsEl.classList.toggle('hidden', !canManageQuestions);
    }

    const detailContainer = document.getElementById('exam-detail-content');
    if (!detailContainer) return;

    // Pastikan struktur kontainer bersih dan memiliki elemen #questions-list-body
    detailContainer.innerHTML = `
      <div id="questions-list-body">
        <div class="text-center py-12 text-slate-400">
          <i class="fa-solid fa-spinner fa-spin text-2xl mb-2"></i>
          <p class="text-xs">Memuat daftar butir soal...</p>
        </div>
      </div>`;

    try {
      const res = await API.get(`/api/exams/${examId}`);
      const exam = res.data;

      const titleEl = document.getElementById('detail-exam-title');
      if (titleEl) titleEl.innerText = exam.title;

      const metaEl = document.getElementById('detail-exam-meta');
      if (metaEl) {
        metaEl.innerText = `Durasi: ${exam.duration_minutes} Menit | Total: ${exam.questions ? exam.questions.length : 0} Soal | ${exam.shuffle_questions ? 'Soal Diacak' : 'Urut'}`;
      }

      const questionsList = document.getElementById('questions-list-body');
      if (!questionsList) return;

      const readOnlyBanner = !canManageQuestions
        ? `<div class="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2.5">
            <i class="fa-solid fa-lock text-amber-600"></i>
            <span><b>Mode Lihat Saja (Admin):</b> Akun Admin tidak dapat menambah, mengimpor, atau menghapus soal. Penambahan soal hanya dapat dilakukan oleh akun <b>Guru (Penyelenggara)</b>.</span>
          </div>`
        : '';

      if (!exam.questions || exam.questions.length === 0) {
        questionsList.innerHTML = `${readOnlyBanner}
          <div class="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300">
            <i class="fa-solid fa-circle-question text-slate-300 text-4xl mb-2"></i>
            <p class="text-slate-500 font-medium">Belum ada soal pada ujian ini.</p>
            ${
              canManageQuestions
                ? `<p class="text-slate-400 text-xs mt-1">Klik tombol "+ Tambah Soal Manual" di atas untuk menambahkan butir soal pertama.</p>
                   <button onclick="ExamManager.openAddQuestionModal()" class="mt-3 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-semibold">
                     <i class="fa-solid fa-plus mr-1"></i> Tambah Soal Pertama
                   </button>`
                : `<p class="text-slate-400 text-xs mt-1">Hanya akun Guru (Penyelenggara) yang dapat menambahkan butir soal.</p>`
            }
          </div>`;
        return;
      }

      questionsList.innerHTML = readOnlyBanner + exam.questions
        .map(
          (q, idx) => `
        <div class="bg-white rounded-xl border border-slate-200 p-5 mb-4 shadow-sm">
          <div class="flex items-start justify-between gap-3 mb-2">
            <div class="flex items-center gap-2">
              <span class="px-2 py-0.5 rounded bg-indigo-100 text-indigo-700 font-bold text-xs">Soal #${idx + 1}</span>
              <span class="px-2 py-0.5 rounded ${q.question_type === 'MULTIPLE_CHOICE' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'} font-semibold text-xs">
                ${q.question_type === 'MULTIPLE_CHOICE' ? 'Pilihan Ganda' : 'Esai'}
              </span>
              <span class="text-xs text-slate-400">Bobot: <b>${q.weight} Poin</b></span>
            </div>
            ${
              canManageQuestions
                ? `<button onclick="ExamManager.deleteQuestion(${q.id})" class="text-slate-400 hover:text-red-600 text-xs">
                     <i class="fa-solid fa-trash-can mr-1"></i> Hapus
                   </button>`
                : ''
            }
          </div>

          <p class="text-slate-800 font-medium mb-3">${q.question_text}</p>

          ${
            q.media_url
              ? `<div class="mb-3 max-w-sm"><img src="${q.media_url}" class="rounded-lg border border-slate-200 max-h-48 object-cover" alt="Media Soal"></div>`
              : ''
          }

          ${
            q.question_type === 'MULTIPLE_CHOICE' && Array.isArray(q.choices)
              ? `
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
                ${q.choices
                  .map(
                    (c) => `
                  <div class="p-2.5 rounded-lg border text-xs flex items-center gap-2 ${
                    c.key === q.correct_answer ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold' : 'bg-slate-50 border-slate-200 text-slate-700'
                  }">
                    <span class="w-5 h-5 rounded-full flex items-center justify-center font-bold ${
                      c.key === q.correct_answer ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                    }">${c.key}</span>
                    <span>${c.text}</span>
                    ${c.key === q.correct_answer ? '<i class="fa-solid fa-check ml-auto text-emerald-600"></i>' : ''}
                  </div>
                `
                  )
                  .join('')}
              </div>
            `
              : ''
          }

          ${
            q.question_type === 'ESSAY'
              ? `<div class="p-3 bg-slate-50 rounded-lg text-xs text-slate-600 border border-slate-200">
                  <span class="font-semibold text-slate-700"><i class="fa-regular fa-lightbulb text-amber-500 mr-1"></i> Panduan Kunci Jawaban:</span> ${
                    q.correct_answer || 'Tidak ada panduan khusus'
                  }
                </div>`
              : ''
          }
        </div>
      `
        )
        .join('');
    } catch (err) {
      if (detailContainer) {
        detailContainer.innerHTML = `<div class="text-center text-red-500 py-6">${err.message}</div>`;
      }
    }
  },

  openAddQuestionModal() {
    if (!this.isTeacher()) return this.denyQuestionAccess();
    document.getElementById('modal-add-question').classList.remove('hidden');
    this.toggleQuestionTypeFields();
  },

  closeAddQuestionModal() {
    document.getElementById('modal-add-question').classList.add('hidden');
  },

  toggleQuestionTypeFields() {
    const type = document.getElementById('q-type').value;
    const mcSection = document.getElementById('mc-choices-section');
    const essaySection = document.getElementById('essay-guidance-section');

    if (type === 'MULTIPLE_CHOICE') {
      mcSection.classList.remove('hidden');
      essaySection.classList.add('hidden');
    } else {
      mcSection.classList.add('hidden');
      essaySection.classList.remove('hidden');
    }
  },

  async handleAddQuestion(e) {
    e.preventDefault();
    if (!this.isTeacher()) return this.denyQuestionAccess();
    if (!this.currentExamId) {
      Swal.fire({ icon: 'error', title: 'Error', text: 'ID Ujian tidak ditemukan. Silakan pilih ujian terlebih dahulu.' });
      return;
    }

    const type = document.getElementById('q-type').value;
    const text = document.getElementById('q-text').value.trim();
    const weight = parseInt(document.getElementById('q-weight').value, 10) || 10;

    let choices = null;
    let correct_answer = null;

    if (type === 'MULTIPLE_CHOICE') {
      const choiceA = document.getElementById('choice-a')?.value.trim() || '';
      const choiceB = document.getElementById('choice-b')?.value.trim() || '';
      const choiceC = document.getElementById('choice-c')?.value.trim() || '';
      const choiceD = document.getElementById('choice-d')?.value.trim() || '';

      choices = [
        { key: 'A', text: choiceA },
        { key: 'B', text: choiceB },
        { key: 'C', text: choiceC },
        { key: 'D', text: choiceD }
      ];
      correct_answer = document.getElementById('correct-choice')?.value || 'A';
    } else {
      correct_answer = document.getElementById('essay-key')?.value.trim() || '';
    }

    try {
      const res = await API.post(`/api/exams/${this.currentExamId}/questions`, {
        question_text: text,
        question_type: type,
        weight,
        choices,
        correct_answer
      });

      const questionId = res.data.id;
      const mediaInput = document.getElementById('q-media-file');
      if (mediaInput && mediaInput.files && mediaInput.files[0]) {
        const formData = new FormData();
        formData.append('media', mediaInput.files[0]);
        await API.post(`/api/questions/${questionId}/media`, formData);
      }

      Swal.fire({ icon: 'success', title: 'Soal Berhasil Ditambahkan', timer: 1000, showConfirmButton: false });
      this.closeAddQuestionModal();
      document.getElementById('form-add-question').reset();
      this.viewExamDetails(this.currentExamId);
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal Menambah Soal', text: err.message });
    }
  },

  async deleteQuestion(qId) {
    if (!this.isTeacher()) return this.denyQuestionAccess();
    const confirm = await Swal.fire({
      title: 'Hapus Soal?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Ya, Hapus',
      cancelButtonText: 'Batal'
    });

    if (confirm.isConfirmed) {
      try {
        await API.delete(`/api/questions/${qId}`);
        Swal.fire({ icon: 'success', title: 'Soal Dihapus', timer: 1000, showConfirmButton: false });
        this.viewExamDetails(this.currentExamId);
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

  // ==========================================
  // FITUR IMPOR DARI EXCEL & UNDUH TEMPLATE
  // ==========================================
  downloadTemplate() {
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

    // Atur lebar kolom agar rapi
    worksheet['!cols'] = [
      { wch: 6 },  // No
      { wch: 18 }, // Tipe Soal
      { wch: 45 }, // Teks Soal
      { wch: 22 }, // Pilihan A
      { wch: 22 }, // Pilihan B
      { wch: 22 }, // Pilihan C
      { wch: 22 }, // Pilihan D
      { wch: 25 }, // Kunci
      { wch: 12 }  // Bobot
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Soal');
    XLSX.writeFile(workbook, 'Template_Soal_ExamKita.xlsx');
  },

  openImportModal() {
    if (!this.isTeacher()) return this.denyQuestionAccess();
    this.importedQuestions = [];
    const input = document.getElementById('excel-file-input');
    if (input) input.value = '';

    const preview = document.getElementById('excel-preview-container');
    if (preview) preview.classList.add('hidden');

    const btnSave = document.getElementById('btn-save-import');
    if (btnSave) btnSave.disabled = true;

    document.getElementById('modal-import-excel').classList.remove('hidden');
  },

  closeImportModal() {
    document.getElementById('modal-import-excel').classList.add('hidden');
  },

  handleFileSelect(event) {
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
          // Cari kolom secara fleksibel (case-insensitive)
          const getVal = (keys) => {
            for (const k of keys) {
              const foundKey = Object.keys(row).find((rk) => rk.toLowerCase().trim() === k.toLowerCase().trim());
              if (foundKey && row[foundKey] !== undefined) return String(row[foundKey]).trim();
            }
            return '';
          };

          const text = getVal(['Teks Soal', 'Soal', 'Pertanyaan', 'Question']);
          if (!text) return; // Lewati baris tanpa teks soal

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

            correct_answer = keyAns ? keyAns.toUpperCase().charAt(0) : 'A';
          }

          parsedQuestions.push({
            order_index: idx + 1,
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

        // Render pratinjau tabel
        const tbody = document.getElementById('excel-preview-tbody');
        tbody.innerHTML = parsedQuestions
          .map(
            (q, i) => `
          <tr class="border-b border-slate-100 hover:bg-slate-50">
            <td class="py-2 px-3 font-semibold text-slate-500">${i + 1}</td>
            <td class="py-2 px-3">
              <span class="px-2 py-0.5 rounded text-[10px] font-bold ${q.question_type === 'ESSAY' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}">
                ${q.question_type === 'ESSAY' ? 'Esai' : 'Pilihan Ganda'}
              </span>
            </td>
            <td class="py-2 px-3 text-slate-800 font-medium line-clamp-1">${q.question_text}</td>
            <td class="py-2 px-3 font-bold text-emerald-700">${q.correct_answer || '-'}</td>
            <td class="py-2 px-3 font-semibold text-slate-600">${q.weight}</td>
          </tr>
        `
          )
          .join('');

        document.getElementById('preview-count-label').innerText = `Pratinjau (${parsedQuestions.length} Butir Soal Terbaca)`;
        document.getElementById('excel-preview-container').classList.remove('hidden');
        document.getElementById('btn-save-import').disabled = false;
      } catch (err) {
        console.error('Error reading excel:', err);
        Swal.fire({ icon: 'error', title: 'Gagal Membaca File', text: err.message });
      }
    };
    reader.readAsArrayBuffer(file);
  },

  async saveImportedQuestions() {
    if (!this.isTeacher()) return this.denyQuestionAccess();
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
