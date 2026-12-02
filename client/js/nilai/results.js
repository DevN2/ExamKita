// Riwayat Nilai Peserta (Agniya - FR-05)
const PesertaResults = {
  async loadResults() {
    const container = document.getElementById('peserta-results-list');
    if (!container) return;

    container.innerHTML = `
      <div class="col-span-full text-center py-12 text-slate-400">
        <i class="fa-solid fa-spinner fa-spin text-2xl mb-2"></i>
        <p>Memuat riwayat nilai ujian...</p>
      </div>`;

    try {
      const res = await API.get('/api/my-results');
      const results = res.data;

      if (results.length === 0) {
        container.innerHTML = `
          <div class="col-span-full bg-white rounded-xl p-8 text-center border border-dashed border-slate-300 text-slate-500">
            <i class="fa-solid fa-square-poll-vertical text-slate-300 text-4xl mb-3"></i>
            <p class="font-medium">Belum ada hasil ujian yang tersedia.</p>
            <p class="text-xs text-slate-400 mt-1">Selesaikan ujian terlebih dahulu untuk melihat rekap nilai.</p>
          </div>`;
        return;
      }

      container.innerHTML = results
        .map(
          (r) => `
        <div class="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-shadow flex items-center justify-between">
          <div>
            <span class="text-[11px] font-bold px-2 py-0.5 rounded-full ${
              r.status === 'GRADED' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
            }">
              ${r.status === 'GRADED' ? 'SELESAI DINILAI' : 'MENUNGGU KOREKSI'}
            </span>
            <h3 class="font-bold text-slate-800 text-base mt-2">${r.exam_title}</h3>
            <p class="text-xs text-slate-400 mt-1">
              <i class="fa-regular fa-calendar-check mr-1"></i> Dikirim: ${new Date(r.submitted_at).toLocaleString('id-ID')}
            </p>
          </div>

          <div class="text-right">
            <span class="text-xs text-slate-400 block font-medium">Nilai Akhir</span>
            <span class="text-3xl font-extrabold ${r.status === 'GRADED' ? 'text-emerald-600' : 'text-slate-400'}">
              ${r.final_score !== null ? r.final_score : '-'}
            </span>
          </div>
        </div>
      `
        )
        .join('');
    } catch (err) {
      container.innerHTML = `<div class="col-span-full text-center text-red-500 py-6">${err.message}</div>`;
    }
  }
};

window.PesertaResults = PesertaResults;
