// Daftar Ujian Peserta (Raffi - FR-03)
const PesertaExams = {
  async loadExams() {
    const container = document.getElementById('peserta-exams-list');
    if (!container) return;

    container.innerHTML = `
      <div class="col-span-full text-center py-12 text-slate-400">
        <i class="fa-solid fa-spinner fa-spin text-2xl mb-2"></i>
        <p>Memuat daftar ujian yang tersedia...</p>
      </div>`;

    try {
      const res = await API.get('/api/my-exams');
      const exams = res.data;

      if (exams.length === 0) {
        container.innerHTML = `
          <div class="col-span-full bg-white rounded-xl p-8 text-center border border-dashed border-slate-300">
            <i class="fa-solid fa-calendar-check text-slate-300 text-4xl mb-3"></i>
            <p class="text-slate-600 font-medium">Belum ada jadwal ujian untuk Anda saat ini.</p>
          </div>`;
        return;
      }

      container.innerHTML = exams
        .map((ex) => {
          const now = new Date();
          const start = new Date(ex.start_time);
          const end = new Date(ex.end_time);

          const isStarted = now >= start;
          const isEnded = now > end;

          let statusBadge = '<span class="px-2.5 py-1 bg-slate-100 text-slate-600 text-xs font-semibold rounded-full">Belum Mulai</span>';
          let actionBtn = '';

          if (ex.session_status === 'GRADED') {
            statusBadge = `<span class="px-2.5 py-1 bg-emerald-100 text-emerald-700 text-xs font-semibold rounded-full">Selesai (Nilai: ${ex.final_score})</span>`;
            actionBtn = `<span class="text-xs text-emerald-600 font-semibold"><i class="fa-solid fa-circle-check mr-1"></i> Telah Dinilai</span>`;
          } else if (ex.session_status === 'UNDER_REVIEW' || ex.session_status === 'SUBMITTED') {
            statusBadge = `<span class="px-2.5 py-1 bg-amber-100 text-amber-700 text-xs font-semibold rounded-full">${ex.session_status}</span>`;
            actionBtn = `<span class="text-xs text-amber-600 font-semibold"><i class="fa-solid fa-clock mr-1"></i> Menunggu Penilaian</span>`;
          } else if (ex.session_status === 'IN_PROGRESS') {
            statusBadge = `<span class="px-2.5 py-1 bg-blue-100 text-blue-700 text-xs font-semibold rounded-full animate-pulse">Sedang Berlangsung</span>`;
            actionBtn = `
              <button onclick="ExamRoom.startExam(${ex.id})" class="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm">
                <i class="fa-solid fa-play mr-1.5"></i> Lanjutkan Ujian
              </button>`;
          } else if (isEnded) {
            statusBadge = `<span class="px-2.5 py-1 bg-rose-100 text-rose-700 text-xs font-semibold rounded-full">Jadwal Berakhir</span>`;
            actionBtn = `<span class="text-xs text-slate-400">Ujian telah ditutup</span>`;
          } else if (isStarted) {
            statusBadge = `<span class="px-2.5 py-1 bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-full">Tersedia</span>`;
            actionBtn = `
              <button onclick="ExamRoom.startExam(${ex.id})" class="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-sm">
                <i class="fa-solid fa-arrow-right-to-bracket mr-1.5"></i> Kerjakan Ujian
              </button>`;
          } else {
            actionBtn = `<span class="text-xs text-slate-400">Jadwal: ${start.toLocaleString('id-ID')}</span>`;
          }

          return `
            <div class="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between mb-3">
                  ${statusBadge}
                  <span class="text-xs text-slate-400"><i class="fa-regular fa-clock mr-1"></i> ${ex.duration_minutes} Menit</span>
                </div>
                <h3 class="font-bold text-slate-800 text-base mb-2">${ex.title}</h3>
                <p class="text-slate-500 text-xs mb-4 line-clamp-2">${ex.description || 'Tidak ada deskripsi ujian.'}</p>
              </div>

              <div class="pt-4 border-t border-slate-100">
                ${actionBtn}
              </div>
            </div>
          `;
        })
        .join('');
    } catch (err) {
      container.innerHTML = `<div class="col-span-full text-center text-red-500 py-6">${err.message}</div>`;
    }
  }
};

window.PesertaExams = PesertaExams;
