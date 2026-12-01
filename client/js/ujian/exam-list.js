const PesertaExams = {
  allExams: [],
  currentFilter: 'ALL',
  searchQuery: '',

  classifyExam(ex) {
    const now = new Date();
    const start = new Date(ex.start_time);
    const end = new Date(ex.end_time);

    if (['GRADED', 'UNDER_REVIEW', 'SUBMITTED'].includes(ex.session_status)) {
      return 'COMPLETED';
    }
    if (ex.session_status === 'IN_PROGRESS') {
      return 'ACTIVE';
    }
    if (now > end) {
      return 'CLOSED';
    }
    if (now >= start) {
      return 'ACTIVE';
    }
    return 'SCHEDULED';
  },

  formatDateShort(dateStr) {
    const d = new Date(dateStr);
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) +
      ' - ' +
      d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
  },

  async fetchExamsData() {
    const res = await API.get('/api/my-exams');
    this.allExams = res.data || [];
    return this.allExams;
  },

  async loadHome() {
    const user = API.getUser() || {};
    const firstName = (user.name || 'Peserta').split(/\s+/)[0];
    const welcomeEl = document.getElementById('peserta-welcome-title');
    if (welcomeEl) welcomeEl.innerText = `Selamat Datang, ${firstName}`;

    const heroEl = document.getElementById('peserta-hero-banner');
    const homeListEl = document.getElementById('peserta-home-exams');
    if (homeListEl) {
      homeListEl.innerHTML = '<div class="text-center py-6 text-slate-400 text-xs"><i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Memuat jadwal ujian...</div>';
    }

    try {
      const exams = await this.fetchExamsData();
      const scheduled = exams.filter((e) => this.classifyExam(e) === 'SCHEDULED');
      const active = exams.filter((e) => this.classifyExam(e) === 'ACTIVE');
      const completed = exams.filter((e) => this.classifyExam(e) === 'COMPLETED');

      const schedStat = document.getElementById('stat-peserta-scheduled');
      const compStat = document.getElementById('stat-peserta-completed');
      if (schedStat) schedStat.innerText = `${scheduled.length + active.length} Ujian`;
      if (compStat) compStat.innerText = `${completed.length} Ujian`;

      if (heroEl) {
        const featured = active[0] || scheduled[0];
        if (featured) {
          const isAct = this.classifyExam(featured) === 'ACTIVE';
          heroEl.innerHTML = `
            <div>
              <span class="inline-block px-3 py-0.5 rounded-full bg-white/20 text-[11px] font-bold tracking-wider uppercase mb-2">
                ${isAct ? 'Ujian Berlangsung' : 'Ujian Berikutnya'}
              </span>
              <h3 class="text-xl sm:text-2xl font-extrabold leading-snug">${featured.title}</h3>
              <p class="text-xs text-blue-100 mt-1">
                ${this.formatDateShort(featured.start_time)} • ${featured.duration_minutes} Menit • ${featured.question_count || 0} Soal
              </p>
            </div>
            <div class="shrink-0">
              ${
                isAct
                  ? `<button type="button" onclick="ExamRoom.startExam(${featured.id})" class="px-6 py-2.5 rounded-full bg-white text-[#1967ab] hover:bg-blue-50 font-bold text-xs sm:text-sm shadow-sm transition-all">
                       ${featured.session_status === 'IN_PROGRESS' ? 'Lanjutkan Ujian' : 'Mulai Ujian'}
                     </button>`
                  : `<button type="button" onclick="PesertaExams.openDetailDrawer(${featured.id})" class="px-6 py-2.5 rounded-full bg-white text-[#1967ab] hover:bg-blue-50 font-bold text-xs sm:text-sm shadow-sm transition-all">
                       Lihat Detail
                     </button>`
              }
            </div>
          `;
        } else {
          heroEl.innerHTML = `
            <div>
              <span class="inline-block px-3 py-0.5 rounded-full bg-white/20 text-[11px] font-bold tracking-wider uppercase mb-2">Info Ujian</span>
              <h3 class="text-xl sm:text-2xl font-extrabold">Belum Ada Ujian Terjadwal</h3>
              <p class="text-xs text-blue-100 mt-1">Semua ujian yang dijadwalkan untuk Anda telah selesai atau belum dibuka.</p>
            </div>
            <button type="button" onclick="App.navigatePeserta('view-peserta-results')" class="px-5 py-2.5 rounded-full bg-white text-[#1967ab] hover:bg-blue-50 font-bold text-xs shadow-sm shrink-0">
              Lihat Hasil Ujian
            </button>
          `;
        }
      }

      if (homeListEl) {
        if (exams.length === 0) {
          homeListEl.innerHTML = '<p class="text-center py-8 text-xs text-slate-400">Belum ada ujian tersedia.</p>';
        } else {
          homeListEl.innerHTML = exams
            .slice(0, 4)
            .map((ex) => {
              const cat = this.classifyExam(ex);
              let badge = '<span class="px-3 py-1 rounded-full text-[11px] font-bold bg-sky-100 text-[#1967ab]">Terjadwal</span>';
              let actionBtn = `<button type="button" onclick="PesertaExams.openDetailDrawer(${ex.id})" class="px-3.5 py-1 rounded-full text-[11px] font-bold border border-[#1967ab] text-[#1967ab] hover:bg-sky-50">Detail</button>`;

              if (cat === 'ACTIVE') {
                badge = '<span class="px-3 py-1 rounded-full text-[11px] font-bold bg-[#dff1fc] text-[#1967ab]">Berlangsung</span>';
                actionBtn = `<button type="button" onclick="ExamRoom.startExam(${ex.id})" class="px-3.5 py-1 rounded-full text-[11px] font-bold bg-[#34c759] hover:bg-emerald-600 text-white">${ex.session_status === 'IN_PROGRESS' ? 'Lanjutkan' : 'Mulai'}</button>`;
              } else if (cat === 'COMPLETED') {
                badge = '<span class="px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">Selesai</span>';
                actionBtn = `<button type="button" onclick="App.navigatePeserta('view-peserta-results')" class="px-3.5 py-1 rounded-full text-[11px] font-bold border border-[#1967ab] text-[#1967ab] hover:bg-sky-50">Hasil</button>`;
              } else if (cat === 'CLOSED') {
                badge = '<span class="px-3 py-1 rounded-full text-[11px] font-bold bg-slate-200 text-slate-600">Ditutup</span>';
              }

              return `
                <div class="px-4 py-3 rounded-2xl bg-[#eef4fa] flex flex-wrap items-center justify-between gap-3">
                  <div class="min-w-0">
                    <h4 class="font-bold text-slate-900 text-sm truncate">${ex.title}</h4>
                    <p class="text-[11px] text-slate-500 mt-0.5">${this.formatDateShort(ex.start_time)} • ${ex.duration_minutes} Menit</p>
                  </div>
                  <div class="flex items-center gap-2 shrink-0">
                    ${badge}
                    ${actionBtn}
                  </div>
                </div>
              `;
            })
            .join('');
        }
      }
    } catch (err) {
      if (homeListEl) {
        homeListEl.innerHTML = `<div class="text-center text-rose-500 text-xs py-6">${err.message}</div>`;
      }
    }
  },

  setFilter(filter) {
    this.currentFilter = filter;
    document.querySelectorAll('.peserta-filter-btn').forEach((btn) => {
      const active = btn.getAttribute('data-filter') === filter;
      btn.className = active
        ? 'peserta-filter-btn px-4 py-1.5 rounded-full text-xs font-bold examkita-btn-primary shadow-sm'
        : 'peserta-filter-btn px-4 py-1.5 rounded-full text-xs font-bold bg-white text-[#1967ab] border border-slate-200 hover:bg-slate-50';
    });
    this.renderExamsList();
  },

  setSearch(q) {
    this.searchQuery = (q || '').trim().toLowerCase();
    this.renderExamsList();
  },

  async loadExams() {
    const container = document.getElementById('peserta-exams-list');
    if (container) {
      container.innerHTML = `
        <div class="bg-white rounded-2xl p-10 text-center text-slate-400">
          <i class="fa-solid fa-spinner fa-spin text-2xl mb-2"></i>
          <p class="text-xs">Memuat daftar ujian yang tersedia...</p>
        </div>`;
    }

    try {
      await this.fetchExamsData();
      this.updateFilterCounts();
      this.renderExamsList();
    } catch (err) {
      if (container) {
        container.innerHTML = `<div class="bg-white rounded-2xl p-8 text-center text-rose-500 text-sm">${err.message}</div>`;
      }
    }
  },

  updateFilterCounts() {
    const allCount = this.allExams.length;
    const schedCount = this.allExams.filter((e) => this.classifyExam(e) === 'SCHEDULED').length;
    const actCount = this.allExams.filter((e) => this.classifyExam(e) === 'ACTIVE').length;
    const compCount = this.allExams.filter((e) => this.classifyExam(e) === 'COMPLETED').length;

    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.innerText = String(val);
    };
    set('count-peserta-all', allCount);
    set('count-peserta-scheduled', schedCount);
    set('count-peserta-active', actCount);
    set('count-peserta-completed', compCount);
  },

  renderExamsList() {
    const container = document.getElementById('peserta-exams-list');
    if (!container) return;

    const filtered = this.allExams.filter((ex) => {
      const cat = this.classifyExam(ex);
      const matchFilter = this.currentFilter === 'ALL' || cat === this.currentFilter;
      const matchQuery = !this.searchQuery || (ex.title || '').toLowerCase().includes(this.searchQuery);
      return matchFilter && matchQuery;
    });

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="bg-white rounded-2xl border border-slate-200/80 p-12 text-center shadow-sm">
          <p class="text-lg font-extrabold text-slate-800">
            ${this.searchQuery ? 'Ujian tidak ditemukan' : 'Belum ada ujian terdaftar'}
          </p>
          <p class="text-xs text-slate-400 mt-1 mb-4">
            ${this.searchQuery ? 'Tidak ada ujian yang cocok dengan kata kunci pencarian Anda.' : 'Ujian akan muncul di sini saat dijadwalkan penyelenggara.'}
          </p>
          ${
            this.searchQuery
              ? `<button type="button" onclick="document.getElementById('peserta-exam-search').value=''; PesertaExams.setSearch('');" class="px-4 py-1.5 rounded-full border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-50">Hapus Pencarian</button>`
              : ''
          }
        </div>`;
      return;
    }

    container.innerHTML = filtered
      .map((ex) => {
        const cat = this.classifyExam(ex);
        let badge = '<span class="px-3.5 py-1 rounded-full text-xs font-bold bg-[#dff1fc] text-[#1967ab]">Terjadwal</span>';
        let actionBtn = `<button type="button" onclick="PesertaExams.openDetailDrawer(${ex.id})" class="px-5 py-1.5 rounded-full text-xs font-bold bg-slate-200 hover:bg-slate-300 text-slate-700">Detail Jadwal</button>`;

        if (cat === 'ACTIVE') {
          badge = '<span class="px-3.5 py-1 rounded-full text-xs font-bold bg-[#dff1fc] text-[#1967ab]">Berlangsung</span>';
          actionBtn = `<button type="button" onclick="ExamRoom.startExam(${ex.id})" class="px-5 py-1.5 rounded-full text-xs font-bold bg-[#34c759] hover:bg-emerald-600 text-white shadow-sm">${ex.session_status === 'IN_PROGRESS' ? 'Lanjutkan' : 'Mulai Ujian'}</button>`;
        } else if (cat === 'COMPLETED') {
          badge = '<span class="px-3.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">Selesai</span>';
          actionBtn = `<button type="button" onclick="App.navigatePeserta('view-peserta-results')" class="px-5 py-1.5 rounded-full text-xs font-bold border border-[#1967ab] text-[#1967ab] hover:bg-sky-50">Lihat Hasil</button>`;
        } else if (cat === 'CLOSED') {
          badge = '<span class="px-3.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-700">Ditutup</span>';
          actionBtn = '<span class="px-4 py-1.5 rounded-full text-xs font-semibold bg-slate-200 text-slate-500">Jadwal Berakhir</span>';
        }

        return `
          <div onclick="PesertaExams.openDetailDrawer(${ex.id})"
            class="bg-white rounded-2xl border border-slate-200/80 px-6 py-5 shadow-sm hover:shadow-md transition-all cursor-pointer flex flex-wrap items-center justify-between gap-4">
            <div class="min-w-0">
              <h3 class="font-extrabold text-slate-900 text-base sm:text-lg">${ex.title}</h3>
              <p class="text-xs text-slate-500 mt-1">
                ${this.formatDateShort(ex.start_time)} • ${ex.duration_minutes} Menit • ${ex.question_count || 0} Soal
              </p>
            </div>
            <div class="flex items-center gap-3 shrink-0" onclick="event.stopPropagation()">
              ${badge}
              ${actionBtn}
            </div>
          </div>
        `;
      })
      .join('');
  },

  openDetailDrawer(examId) {
    const ex = this.allExams.find((item) => Number(item.id) === Number(examId));
    if (!ex) return;

    const drawer = document.getElementById('peserta-exam-detail-drawer');
    if (!drawer) return;

    const start = new Date(ex.start_time);
    const end = new Date(ex.end_time);
    const cat = this.classifyExam(ex);

    document.getElementById('drawer-exam-title').innerText = ex.title;
    document.getElementById('drawer-exam-date').innerText = start.toLocaleDateString('id-ID', {
      weekday: 'long', day: 'numeric', month: 'short', year: 'numeric'
    });
    document.getElementById('drawer-exam-time').innerText =
      `${start.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} - ${end.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
    document.getElementById('drawer-exam-duration').innerText = `${ex.duration_minutes} Menit`;
    document.getElementById('drawer-exam-qcount').innerText =
      `${ex.question_count || 0} soal (${ex.pg_count || 0} PG, ${ex.essay_count || 0} Esai)`;
    document.getElementById('drawer-exam-creator').innerText = ex.creator_name || 'Penyelenggara';

    const statusBadge = document.getElementById('drawer-exam-status');
    const actionArea = document.getElementById('drawer-exam-action-area');

    if (cat === 'ACTIVE') {
      statusBadge.className = 'inline-block px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700 mb-6';
      statusBadge.innerText = 'Berlangsung';
      actionArea.innerHTML = `
        <button type="button" onclick="PesertaExams.closeDetailDrawer(); ExamRoom.startExam(${ex.id});"
          class="w-full py-3 rounded-full examkita-btn-primary font-bold text-xs sm:text-sm shadow-sm">
          ${ex.session_status === 'IN_PROGRESS' ? 'Lanjutkan Ujian Sekarang' : 'Mulai Ujian Sekarang'}
        </button>`;
    } else if (cat === 'COMPLETED') {
      statusBadge.className = 'inline-block px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700 mb-6';
      statusBadge.innerText = 'Selesai';
      actionArea.innerHTML = `
        <button type="button" onclick="PesertaExams.closeDetailDrawer(); App.navigatePeserta('view-peserta-results');"
          class="w-full py-3 rounded-full examkita-btn-primary font-bold text-xs sm:text-sm shadow-sm">
          Lihat Hasil Ujian
        </button>`;
    } else if (cat === 'CLOSED') {
      statusBadge.className = 'inline-block px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-700 mb-6';
      statusBadge.innerText = 'Ditutup';
      actionArea.innerHTML = `
        <button type="button" disabled class="w-full py-3 rounded-full bg-slate-200 text-slate-500 font-bold text-xs sm:text-sm cursor-not-allowed">
          Jadwal Ujian Telah Berakhir
        </button>`;
    } else {
      statusBadge.className = 'inline-block px-3 py-1 rounded-full text-xs font-bold bg-sky-100 text-[#1967ab] mb-6';
      statusBadge.innerText = 'Terjadwal';
      actionArea.innerHTML = `
        <button type="button" disabled class="w-full py-3 rounded-full bg-slate-200 text-slate-500 font-bold text-xs sm:text-sm cursor-not-allowed">
          Dibuka ${this.formatDateShort(ex.start_time)}
        </button>`;
    }

    drawer.classList.remove('hidden');
  },

  closeDetailDrawer() {
    const drawer = document.getElementById('peserta-exam-detail-drawer');
    if (drawer) drawer.classList.add('hidden');
  }
};

window.PesertaExams = PesertaExams;
