const PesertaResults = {
  socketBound: false,

  bindSocketEvents() {
    if (this.socketBound || typeof App === 'undefined' || !App.socket) return;
    this.socketBound = true;
    App.socket.on('session:update', (data) => {
      const curUser = API.getUser();
      if (App.currentView === 'view-peserta-results' && (!data || !data.userId || (curUser && Number(data.userId) === Number(curUser.id)))) {
        this.loadResults();
      }
    });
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

  renderPredicateBadge(pred) {
    const styleMap = {
      A: 'bg-emerald-100 text-emerald-700 border-emerald-300',
      B: 'bg-sky-100 text-[#1967ab] border-sky-300',
      C: 'bg-amber-100 text-amber-700 border-amber-300',
      D: 'bg-orange-100 text-orange-700 border-orange-300',
      E: 'bg-rose-100 text-rose-700 border-rose-300'
    };
    if (!styleMap[pred]) {
      return '<span class="text-slate-400 font-semibold">-</span>';
    }
    return `<span class="inline-flex items-center justify-center min-w-[30px] px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${styleMap[pred]}">${pred}</span>`;
  },

  async loadResults() {
    this.bindSocketEvents();
    const tbody = document.getElementById('peserta-results-table-body');
    const fallback = document.getElementById('peserta-results-list');
    if (!tbody) return;

    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center py-10 text-slate-400 text-xs">
          <i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Memuat riwayat nilai ujian...
        </td>
      </tr>`;
    if (fallback) fallback.innerHTML = '';

    try {
      const res = await API.get('/api/my-results');
      const results = res.data || [];

      if (results.length === 0) {
        tbody.innerHTML = '';
        if (fallback) {
          fallback.innerHTML = `
            <div class="py-10 text-center text-slate-500">
              <i class="fa-solid fa-square-poll-vertical text-slate-300 text-4xl mb-2"></i>
              <p class="font-bold text-sm">Belum ada hasil ujian yang tersedia.</p>
              <p class="text-xs text-slate-400 mt-1">Selesaikan ujian terlebih dahulu untuk melihat rekap nilai.</p>
            </div>`;
        }
        return;
      }

      tbody.innerHTML = results
        .map((r) => {
          const pgCell = Number(r.pg_max) > 0
            ? `${Math.round(Number(r.pg_score || 0))}/${Math.round(Number(r.pg_max))}`
            : '-';
          let essayCell = '-';
          if (Number(r.essay_count) > 0) {
            essayCell = Number(r.ungraded_essay_count) > 0
              ? '<span class="text-slate-500 font-medium">Dinilai</span>'
              : `${Math.round(Number(r.essay_score || 0))}/${Math.round(Number(r.essay_max))}`;
          }
          const isGraded = r.status === 'GRADED';
          const totalCell = isGraded && r.final_score !== null && r.final_score !== undefined
            ? Math.round(Number(r.final_score))
            : '-';
          const predicate = this.computePredicate(r.final_score, r.status);
          const predicateBadge = this.renderPredicateBadge(predicate);
          const statusBadge = isGraded
            ? '<span class="inline-block px-3.5 py-1 rounded-full text-xs font-bold bg-[#d4f5dd] text-[#15803d]">Selesai</span>'
            : '<span class="inline-block px-3.5 py-1 rounded-full text-xs font-bold bg-[#fef3c7] text-[#a16207]">Menunggu esai</span>';

          return `
            <tr class="hover:bg-slate-50/70 transition-colors">
              <td class="py-4 pr-4">
                <div class="font-bold text-slate-900">${App.escapeHtml(r.exam_title)}</div>
                <div class="text-xs text-slate-400 mt-0.5">EX-${String(r.exam_id).padStart(3, '0')} • ${new Date(r.submitted_at).toLocaleString('id-ID')}</div>
              </td>
              <td class="py-4 px-4 text-center font-medium text-slate-700">${pgCell}</td>
              <td class="py-4 px-4 text-center font-medium text-slate-700">${essayCell}</td>
              <td class="py-4 px-4 text-center font-extrabold text-slate-900 text-base">${totalCell}</td>
              <td class="py-4 px-4 text-center">${predicateBadge}</td>
              <td class="py-4 pl-4 text-right">${statusBadge}</td>
            </tr>
          `;
        })
        .join('');
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-rose-500 py-8 text-xs">${err.message}</td></tr>`;
    }
  }
};

window.PesertaResults = PesertaResults;
