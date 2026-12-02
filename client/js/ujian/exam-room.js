// Secure Anti-Cheat Exam Room (Raffi & Deva - FR-03 & FR-04)
const ExamRoom = {
  sessionId: null,
  examId: null,
  questions: [],
  answers: {}, // questionId -> answer
  currentIndex: 0,
  timerInterval: null,
  remainingSeconds: 0,
  autosaveInterval: null,
  captureInterval: null,
  webcamStream: null,
  violationCount: 0,
  isSubmitted: false,

  // Face-API.js AI Gaze Tracking
  faceAiInterval: null,
  lookAwayCounter: 0,
  lookingAwayConsecutiveFrames: 0,
  noFaceConsecutiveFrames: 0,
  lastWarningTime: 0,
  isModelLoaded: false,
  isGazeFrozen: false, // Status layar dibekukan karena menoleh

  async startExam(examId) {
    const confirmation = await Swal.fire({
      title: 'Mulai Ujian Aman (Edulock)',
      html: `
        <div class="text-left text-xs text-slate-600 space-y-2">
          <p class="font-semibold text-slate-800">Peraturan & Pengawasan Ujian:</p>
          <ul class="list-disc pl-4 space-y-1">
            <li>Layar akan dipaksa dalam mode <b>Layar Penuh (Fullscreen)</b>.</li>
            <li>Dilarang berpindah tab, membuka jendela lain, atau menggunakan shortcut.</li>
            <li>Kamera webcam Anda akan aktif dan dianalisis oleh AI Face Detection.</li>
            <li><b>Pandangan wajib fokus ke layar.</b> Menoleh ke kanan/kiri/atas/bawah akan membekukan layar ujian hingga Anda kembali menghadap ke depan.</li>
            <li>Semua shortcut keyboard (Ctrl+Tab, Ctrl+W, dll.) akan dikunci selama ujian berlangsung.</li>
          </ul>
        </div>
      `,
      icon: 'info',
      showCancelButton: true,
      confirmButtonText: 'Saya Siap, Mulai Ujian',
      cancelButtonText: 'Batal',
      confirmButtonColor: '#4f46e5'
    });

    if (!confirmation.isConfirmed) return;

    try {
      // 1. Panggil API start terlebih dahulu
      const res = await API.post(`/api/exams/${examId}/start`);
      const { session, exam, questions, answers } = res.data;

      this.sessionId = session.id;
      this.examId = exam.id;
      this.questions = questions;
      this.answers = answers || {};
      this.currentIndex = 0;
      this.remainingSeconds = session.remaining_seconds;
      this.violationCount = 0;
      this.isSubmitted = false;
      this.lookAwayCounter = 0;
      this.lookingAwayConsecutiveFrames = 0;
      this.noFaceConsecutiveFrames = 0;
      this.isGazeFrozen = false;

      // Reset counter UI
      const lookCountEl = document.getElementById('ai-lookaway-count');
      if (lookCountEl) lookCountEl.innerText = '0';

      // Sembunyikan overlay freeze
      const freezeOverlay = document.getElementById('room-gaze-freeze-overlay');
      if (freezeOverlay) freezeOverlay.classList.add('hidden');

      // 2. Tampilkan ruang ujian
      App.showView('view-exam-room');
      document.getElementById('room-exam-title').innerText = exam.title;

      // 3. Masuk Fullscreen (dan tampilkan overlay jika dicegah browser)
      await this.enterFullscreen();
      this.checkFullscreenStatus();

      // 4. Request Kamera Webcam & Inisialisasi Face-API AI
      await this.initWebcam();
      this.initFaceAI();

      // 5. Render soal pertama & navigasi
      this.renderQuestionNav();
      this.renderCurrentQuestion();

      // 6. Jalankan Timer
      this.startTimer();

      // 7. Jalankan Autosave & Capture berkala
      this.startAutosave();
      this.startPeriodicCapture();

      // 8. Pasang pelindung anti-curang
      this.attachAntiCheatGuards();
    } catch (err) {
      this.cleanup();
      Swal.fire({
        icon: 'error',
        title: 'Gagal Memulai Ujian',
        text: err.message || 'Terjadi kesalahan saat memulai ujian.'
      });
    }
  },

  async enterFullscreen() {
    try {
      const el = document.documentElement;
      if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      } else if (el.mozRequestFullScreen) {
        await el.mozRequestFullScreen();
      } else if (el.msRequestFullscreen) {
        await el.msRequestFullscreen();
      }
    } catch (e) {
      console.warn('Fullscreen auto-request prevented by browser policy:', e);
    }
    // Periksa status dan tampilkan modal overlay jika belum fullscreen
    this.checkFullscreenStatus();
  },

  async triggerFullscreen() {
    try {
      const el = document.documentElement;
      if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      } else if (el.mozRequestFullScreen) {
        await el.mozRequestFullScreen();
      } else if (el.msRequestFullscreen) {
        await el.msRequestFullscreen();
      }
      const overlay = document.getElementById('room-fullscreen-overlay');
      if (overlay) overlay.classList.add('hidden');
    } catch (e) {
      console.warn('Trigger fullscreen error:', e);
      Swal.fire({
        icon: 'warning',
        title: 'Gagal Masuk Layar Penuh',
        text: 'Tekan tombol F11 pada keyboard Anda untuk beralih ke mode Layar Penuh (Fullscreen).'
      });
    }
  },

  checkFullscreenStatus() {
    const isFull = !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement);
    const overlay = document.getElementById('room-fullscreen-overlay');
    if (overlay) {
      if (!isFull && !this.isSubmitted) {
        overlay.classList.remove('hidden');
      } else {
        overlay.classList.add('hidden');
      }
    }
    return isFull;
  },

  async initWebcam() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, frameRate: 15 },
        audio: false
      });
      this.webcamStream = stream;
      const videoEl = document.getElementById('room-webcam-preview');
      if (videoEl) {
        videoEl.srcObject = stream;
      }
    } catch (err) {
      console.warn('Webcam permission denied or unavailable:', err);
      this.reportViolation('NO_CAMERA_ACCESS', 'Peserta tidak mengizinkan akses webcam.');
      const badge = document.getElementById('ai-gaze-badge');
      if (badge) {
        badge.className = 'mt-2 py-1.5 px-2 rounded-lg text-[11px] font-bold text-center bg-rose-950/80 text-rose-400 border border-rose-700';
        badge.innerHTML = '<i class="fa-solid fa-video-slash mr-1"></i> Kamera Tidak Aktif';
      }
    }
  },

  startTimer() {
    if (this.timerInterval) clearInterval(this.timerInterval);

    const timerEl = document.getElementById('room-timer');
    const updateDisplay = () => {
      const m = Math.floor(this.remainingSeconds / 60);
      const s = this.remainingSeconds % 60;
      timerEl.innerText = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

      if (this.remainingSeconds <= 300) {
        timerEl.classList.add('text-rose-600', 'animate-pulse');
      }

      if (this.remainingSeconds <= 0) {
        clearInterval(this.timerInterval);
        this.submitExam(true); // Auto submit saat waktu habis (T6 P9)
      } else {
        this.remainingSeconds--;
      }
    };

    updateDisplay();
    this.timerInterval = setInterval(updateDisplay, 1000);
  },

  renderQuestionNav() {
    const navGrid = document.getElementById('room-question-nav-grid');
    if (!navGrid) return;

    navGrid.innerHTML = this.questions
      .map((q, idx) => {
        const isAnswered = this.answers[q.id] && String(this.answers[q.id]).trim().length > 0;
        const isCurrent = idx === this.currentIndex;

        return `
        <button onclick="ExamRoom.jumpToQuestion(${idx})" class="w-8 h-8 rounded-lg font-bold text-xs flex items-center justify-center transition-all ${
          isCurrent
            ? 'ring-2 ring-indigo-600 bg-indigo-600 text-white shadow-sm'
            : isAnswered
            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
        }">
          ${idx + 1}
        </button>
      `;
      })
      .join('');
  },

  renderCurrentQuestion() {
    if (this.questions.length === 0) return;
    const q = this.questions[this.currentIndex];

    document.getElementById('room-current-q-number').innerText = `Soal No. ${this.currentIndex + 1} dari ${this.questions.length}`;
    document.getElementById('room-q-type-badge').innerText = q.question_type === 'MULTIPLE_CHOICE' ? 'Pilihan Ganda' : 'Esai';
    document.getElementById('room-q-weight').innerText = `Bobot: ${q.weight} Poin`;
    document.getElementById('room-q-text').innerText = q.question_text;

    // Media
    const mediaContainer = document.getElementById('room-q-media');
    if (q.media_url) {
      mediaContainer.classList.remove('hidden');
      mediaContainer.innerHTML = `<img src="${q.media_url}" class="rounded-lg max-h-56 mx-auto border border-slate-200 object-contain shadow-sm" alt="Soal Media">`;
    } else {
      mediaContainer.classList.add('hidden');
      mediaContainer.innerHTML = '';
    }

    // Pilihan atau Esai
    const inputArea = document.getElementById('room-q-input-area');
    const savedAns = this.answers[q.id] || '';

    if (q.question_type === 'MULTIPLE_CHOICE') {
      const choices = Array.isArray(q.choices) ? q.choices : [];
      inputArea.innerHTML = `
        <div class="space-y-2.5">
          ${choices
            .map(
              (c) => `
            <label class="flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
              savedAns === c.key ? 'bg-indigo-50/80 border-indigo-400 text-indigo-900 shadow-sm' : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
            }">
              <input type="radio" name="mc-choice" value="${c.key}" ${savedAns === c.key ? 'checked' : ''}
                onchange="ExamRoom.handleAnswerChange(${q.id}, '${c.key}')" class="w-4 h-4 text-indigo-600 focus:ring-indigo-500">
              <span class="w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs ${
                savedAns === c.key ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
              }">${c.key}</span>
              <span class="text-sm font-medium leading-snug">${c.text}</span>
            </label>
          `
            )
            .join('')}
        </div>
      `;
    } else {
      inputArea.innerHTML = `
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1.5">Tuliskan Jawaban Esai Anda:</label>
          <textarea id="essay-answer-box" rows="6"
            oninput="ExamRoom.handleAnswerChange(${q.id}, this.value)"
            class="w-full text-sm p-3.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all font-sans"
            placeholder="Ketik jawaban lengkap Anda di sini...">${savedAns}</textarea>
        </div>
      `;
    }

    // Tombol Prev / Next
    document.getElementById('btn-prev-q').disabled = this.currentIndex === 0;
    const btnNext = document.getElementById('btn-next-q');
    if (this.currentIndex === this.questions.length - 1) {
      btnNext.innerText = 'Selesai';
    } else {
      btnNext.innerText = 'Selanjutnya';
    }

    this.renderQuestionNav();
  },

  handleAnswerChange(questionId, val) {
    this.answers[questionId] = val;
    this.renderQuestionNav();
  },

  nextQuestion() {
    if (this.currentIndex < this.questions.length - 1) {
      this.currentIndex++;
      this.renderCurrentQuestion();
    } else {
      this.submitExam(false);
    }
  },

  prevQuestion() {
    if (this.currentIndex > 0) {
      this.currentIndex--;
      this.renderCurrentQuestion();
    }
  },

  jumpToQuestion(idx) {
    this.currentIndex = idx;
    this.renderCurrentQuestion();
  },

  startAutosave() {
    if (this.autosaveInterval) clearInterval(this.autosaveInterval);

    this.autosaveInterval = setInterval(() => {
      this.triggerAutosave();
    }, 10000); // 10 detik sesuai SRS
  },

  async triggerAutosave() {
    if (!this.sessionId || this.isSubmitted) return;
    const saveIndicator = document.getElementById('room-autosave-status');

    try {
      if (saveIndicator) saveIndicator.innerText = 'Menyimpan jawaban...';

      const answersPayload = Object.keys(this.answers).map((qId) => ({
        questionId: parseInt(qId, 10),
        answer: this.answers[qId]
      }));

      await API.put(`/api/sessions/${this.sessionId}/answers`, { answers: answersPayload });
      if (saveIndicator) saveIndicator.innerText = 'Jawaban tersimpan otomatis';
    } catch (err) {
      if (saveIndicator) saveIndicator.innerText = 'Gagal menyimpan jawaban!';
      console.warn('Autosave warning:', err);
    }
  },

  startPeriodicCapture() {
    if (this.captureInterval) clearInterval(this.captureInterval);

    this.captureInterval = setInterval(() => {
      this.captureAndSendWebcam();
    }, 15000); // Tiap 15 detik
  },

  captureAndSendWebcam() {
    if (!this.webcamStream || !this.sessionId || this.isSubmitted) return;

    try {
      const videoEl = document.getElementById('room-webcam-preview');
      if (!videoEl || videoEl.videoWidth === 0) return;

      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 240;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.6); // Kompresi 60%
      API.post(`/api/sessions/${this.sessionId}/captures`, {
        imageBase64: dataUrl,
        captureType: 'WEBCAM'
      }).catch((e) => console.warn('Capture send error:', e));
    } catch (e) {
      console.warn('Periodic capture error:', e);
    }
  },

  // ==========================================
  // FACE-API.JS AI GAZE & LOOK-AWAY TRACKING
  // ==========================================
  async initFaceAI() {
    const badge = document.getElementById('ai-gaze-badge');

    try {
      if (typeof faceapi === 'undefined') {
        if (badge) badge.innerText = 'Face-API tidak tersedia';
        return;
      }

      if (!this.isModelLoaded) {
        if (badge) {
          badge.className = 'mt-2 py-1.5 px-2 rounded-lg text-[11px] font-bold text-center bg-slate-800 text-slate-300 border border-slate-700 flex items-center justify-center gap-1.5';
          badge.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Memuat Model AI Wajah...';
        }
        await faceapi.nets.tinyFaceDetector.loadFromUri('/models');
        await faceapi.nets.faceLandmark68Net.loadFromUri('/models');
        this.isModelLoaded = true;
      }

      if (badge) {
        badge.className = 'mt-2 py-1.5 px-2 rounded-lg text-[11px] font-bold text-center bg-emerald-950/80 text-emerald-400 border border-emerald-700 flex items-center justify-center gap-1.5';
        badge.innerHTML = '<i class="fa-solid fa-shield-halved"></i> <span>AI Deteksi Wajah Aktif</span>';
      }

      this.startFaceTrackingLoop();
    } catch (err) {
      console.warn('Face-API loading warning:', err);
      if (badge) {
        badge.className = 'mt-2 py-1.5 px-2 rounded-lg text-[11px] font-bold text-center bg-slate-800 text-slate-400 border border-slate-700 flex items-center justify-center gap-1.5';
        badge.innerHTML = '<i class="fa-solid fa-camera"></i> <span>Monitoring Kamera Reguler</span>';
      }
    }
  },

  // Tampilkan overlay freeze (blur) saat menoleh
  showGazeFreeze(direction) {
    this.isGazeFrozen = true;
    const overlay = document.getElementById('room-gaze-freeze-overlay');
    const msgEl = document.getElementById('gaze-freeze-message');
    if (overlay) overlay.classList.remove('hidden');

    const directionMap = {
      'Kanan': 'ke kanan',
      'Kiri': 'ke kiri',
      'Atas': 'ke atas',
      'Bawah': 'ke bawah'
    };
    const dirText = directionMap[direction] || 'ke samping';

    if (msgEl) {
      msgEl.innerHTML = `Pandangan Anda terdeteksi menoleh <b class="text-rose-400">${dirText}</b>. Kembali hadapkan wajah Anda ke layar untuk melanjutkan ujian.`;
    }
  },

  // Sembunyikan overlay freeze saat kembali fokus
  hideGazeFreeze() {
    this.isGazeFrozen = false;
    const overlay = document.getElementById('room-gaze-freeze-overlay');
    if (overlay) overlay.classList.add('hidden');
  },

  startFaceTrackingLoop() {
    if (this.faceAiInterval) clearInterval(this.faceAiInterval);

    const videoEl = document.getElementById('room-webcam-preview');
    const canvasEl = document.getElementById('room-webcam-canvas');
    const gazeDetail = document.getElementById('ai-gaze-detail');
    const lookCountEl = document.getElementById('ai-lookaway-count');

    this.faceAiInterval = setInterval(async () => {
      if (!videoEl || videoEl.paused || videoEl.ended || !this.webcamStream || this.isSubmitted) return;

      try {
        const detection = await faceapi
          .detectSingleFace(videoEl, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 }))
          .withFaceLandmarks();

        if (canvasEl && detection) {
          const displaySize = { width: videoEl.videoWidth || 320, height: videoEl.videoHeight || 240 };
          faceapi.matchDimensions(canvasEl, displaySize);
          const resized = faceapi.resizeResults(detection, displaySize);
          const ctx = canvasEl.getContext('2d');
          ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
          faceapi.draw.drawFaceLandmarks(canvasEl, resized);
        } else if (canvasEl) {
          const ctx = canvasEl.getContext('2d');
          ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
        }

        if (!detection) {
          this.noFaceConsecutiveFrames++;
          if (gazeDetail) {
            gazeDetail.innerText = 'Wajah Tidak Terdeteksi!';
            gazeDetail.className = 'font-bold text-rose-400 animate-pulse';
          }

          // Jika wajah tidak terdeteksi selama ~3 detik (6 frame x 500ms), bekukan layar
          if (this.noFaceConsecutiveFrames === 6) {
            this.reportViolation('FACE_NOT_DETECTED', 'Wajah peserta tidak terdeteksi di kamera.');
            this.showGazeFreeze('');
          }
          return;
        }

        // Wajah terdeteksi normal
        this.noFaceConsecutiveFrames = 0;

        // ========================================
        // DETEKSI ARAH PANDANGAN: KIRI/KANAN/ATAS/BAWAH
        // ========================================
        const landmarks = detection.landmarks.positions;

        // --- Horizontal (Kiri / Kanan) ---
        // Titik 30 = Ujung Hidung, Titik 36 = Sudut Luar Mata Kiri, Titik 45 = Sudut Luar Mata Kanan
        const leftEyeOuterX = landmarks[36].x;
        const rightEyeOuterX = landmarks[45].x;
        const noseX = landmarks[30].x;

        const eyeMidX = (leftEyeOuterX + rightEyeOuterX) / 2;
        const eyeDist = Math.abs(rightEyeOuterX - leftEyeOuterX);
        const ratioH = (noseX - eyeMidX) / (eyeDist || 1);

        // --- Vertikal (Atas / Bawah) ---
        // Hitung titik tengah Y dari kedua mata
        // Mata kiri: landmarks 37, 38, 40, 41  |  Mata kanan: landmarks 43, 44, 46, 47
        const leftEyeTopY = (landmarks[37].y + landmarks[38].y) / 2;
        const leftEyeBotY = (landmarks[40].y + landmarks[41].y) / 2;
        const rightEyeTopY = (landmarks[43].y + landmarks[44].y) / 2;
        const rightEyeBotY = (landmarks[46].y + landmarks[47].y) / 2;
        const eyeMidY = (leftEyeTopY + leftEyeBotY + rightEyeTopY + rightEyeBotY) / 4;
        const noseY = landmarks[30].y;
        const ratioV = (noseY - eyeMidY) / (eyeDist || 1);

        // Threshold deteksi
        const H_THRESHOLD = 0.20;  // Horizontal (kanan/kiri)
        const V_THRESHOLD = 0.30;  // Vertikal (atas/bawah) - lebih besar karena hidung secara natural di bawah mata

        const isLookingStraight = Math.abs(ratioH) <= H_THRESHOLD && ratioV <= 0.55 && ratioV >= 0.10;

        // Tentukan arah pandangan
        let gazeDirection = null;
        if (Math.abs(ratioH) > H_THRESHOLD) {
          gazeDirection = ratioH < -H_THRESHOLD ? 'Kanan' : 'Kiri';
        }
        if (ratioV > 0.55) {
          gazeDirection = 'Bawah';
        } else if (ratioV < 0.10) {
          gazeDirection = 'Atas';
        }

        if (isLookingStraight) {
          // Fokus ke depan layar — TIDAK dianggap pelanggaran
          this.lookingAwayConsecutiveFrames = 0;
          if (gazeDetail) {
            gazeDetail.innerText = 'Fokus ke Layar ✅';
            gazeDetail.className = 'font-bold text-emerald-400';
          }

          // Jika sebelumnya layar dibekukan, cabut freeze overlay
          if (this.isGazeFrozen) {
            this.hideGazeFreeze();
          }
        } else {
          // Menoleh ke arah tertentu
          this.lookingAwayConsecutiveFrames++;

          const directionLabel = gazeDirection || 'Samping';
          if (gazeDetail) {
            gazeDetail.innerText = `Menoleh ke ${directionLabel} ⚠️`;
            gazeDetail.className = 'font-bold text-amber-400 animate-pulse';
          }

          // Jika menoleh konsisten selama 3 frame berturut-turut (~1.5 detik), bekukan layar
          if (this.lookingAwayConsecutiveFrames >= 3) {
            this.lookAwayCounter++;
            if (lookCountEl) lookCountEl.innerText = this.lookAwayCounter;

            // Bekukan layar (freeze overlay)
            if (!this.isGazeFrozen) {
              this.showGazeFreeze(directionLabel);
            }

            // Beri peringatan toast juga
            this.showGazeWarning(
              'Peringatan: Fokus ke Layar!',
              `Pandangan Anda terdeteksi menoleh ke ${directionLabel}. Layar dibekukan hingga Anda kembali menghadap depan.`
            );

            // Setiap kelipatan 3 kali menoleh, catat sebagai pelanggaran resmi
            if (this.lookAwayCounter % 3 === 0) {
              this.reportViolation('LOOKING_AWAY', `Peserta terdeteksi menoleh ke ${directionLabel} sebanyak ${this.lookAwayCounter} kali.`);
            }
          }
        }
      } catch (err) {
        // Abaikan frame error sesaat
      }
    }, 500);
  },

  showGazeWarning(title, message) {
    const now = Date.now();
    if (now - this.lastWarningTime < 4000) return; // Jeda minimal 4 detik antar notifikasi
    this.lastWarningTime = now;

    const Toast = Swal.mixin({
      toast: true,
      position: 'top',
      showConfirmButton: false,
      timer: 3500,
      timerProgressBar: true,
      background: '#881337',
      color: '#ffffff'
    });

    Toast.fire({
      icon: 'warning',
      title: `⚠️ ${title}`,
      text: message
    });
  },

  // ==========================================
  // ANTI-CHEAT GUARDS: KEYBOARD LOCK & TAB DETECTION
  // ==========================================
  attachAntiCheatGuards() {
    // 1. Blokir Klik Kanan
    window.oncontextmenu = (e) => {
      e.preventDefault();
      return false;
    };

    // 2. Blokir Copy, Paste, Cut
    window.oncopy = (e) => e.preventDefault();
    window.onpaste = (e) => e.preventDefault();
    window.oncut = (e) => e.preventDefault();

    // 3. Blokir SEMUA Shortcuts Keyboard yang Berbahaya
    window.onkeydown = (e) => {
      const key = e.key.toLowerCase();

      // --- Blokir tombol Print Screen / Screenshot ---
      if (e.key === 'PrintScreen' || e.key === 'Snapshot') {
        e.preventDefault();
        // Kosongkan clipboard agar hasil screenshot tidak tersimpan
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText('').catch(() => {});
        }
        this.reportViolation('SCREENSHOT_ATTEMPT', 'Peserta mencoba mengambil screenshot (PrintScreen).');
        this.showScreenshotWarning();
        return false;
      }

      // --- Blokir tombol F-keys ---
      // F5 (refresh), F12 (dev tools)
      if (e.key === 'F12' || e.key === 'F5') {
        e.preventDefault();
        return false;
      }

      // --- Blokir Escape (mencegah keluar fullscreen) ---
      if (e.key === 'Escape') {
        e.preventDefault();
        return false;
      }

      // --- Blokir tombol Meta/Windows ---
      if (e.key === 'Meta' || e.key === 'OS') {
        e.preventDefault();
        return false;
      }

      // --- Blokir Ctrl + kombinasi ---
      if (e.ctrlKey) {
        // Ctrl+Shift+kombinasi (Dev Tools, Screenshot, dll.)
        if (e.shiftKey && ['i', 'j', 'c', 's'].includes(key)) {
          e.preventDefault();
          if (key === 's') {
            this.reportViolation('SCREENSHOT_ATTEMPT', 'Peserta mencoba screenshot (Ctrl+Shift+S).');
            this.showScreenshotWarning();
          }
          return false;
        }

        // Ctrl+Tab & Ctrl+Shift+Tab (pindah tab)
        if (e.key === 'Tab') {
          e.preventDefault();
          return false;
        }

        // Semua huruf berbahaya dengan Ctrl
        const blockedCtrlKeys = [
          'u',  // View source
          'c',  // Copy
          'v',  // Paste
          'w',  // Close tab
          'n',  // New window
          't',  // New tab
          'l',  // Address bar
          'd',  // Bookmark
          'r',  // Refresh
          'p',  // Print
          's',  // Save page
          'f',  // Find
          'h',  // History
          'j',  // Downloads
          'g',  // Find next
          'k',  // Link
          'o',  // Open file
          'q',  // Close browser (some browsers)
        ];

        if (blockedCtrlKeys.includes(key)) {
          e.preventDefault();
          return false;
        }
      }

      // --- Blokir Alt + kombinasi ---
      if (e.altKey) {
        // Alt+Tab (tidak bisa ditangkap OS-level, tapi coba blokir)
        // Alt+F4 (close window), Alt+D (address bar), Alt+Left/Right (navigation)
        e.preventDefault();
        return false;
      }

      return true;
    };

    // 4. Deteksi Pindah Tab (visibilitychange) — LANGSUNG BEKUKAN LAYAR
    document.onvisibilitychange = () => {
      if (document.hidden && !this.isSubmitted) {
        this.reportViolation('TAB_LEFT', 'Peserta terdeteksi berpindah ke tab lain.');
        this.showTabSwitchFreeze();
      } else if (!document.hidden && !this.isSubmitted) {
        // Tab kembali aktif: masuk kembali ke fullscreen lalu cabut freeze
        this.enterFullscreen().then(() => this.checkFullscreenStatus());
        this.hideTabSwitchFreeze();
      }
    };

    // 5. Deteksi Jendela Kehilangan Fokus (blur) — LANGSUNG BEKUKAN LAYAR
    window.onblur = () => {
      if (!this.isSubmitted) {
        this.reportViolation('WINDOW_BLUR', 'Peserta membuka jendela / aplikasi lain.');
        this.showTabSwitchFreeze();
      }
    };

    window.onfocus = () => {
      if (!this.isSubmitted) {
        this.enterFullscreen().then(() => this.checkFullscreenStatus());
        this.hideTabSwitchFreeze();
      }
    };

    // 6. Deteksi Keluar Fullscreen
    const handleFsChange = () => {
      const isFull = this.checkFullscreenStatus();
      if (!isFull && !this.isSubmitted) {
        this.reportViolation('FULLSCREEN_EXIT', 'Peserta keluar dari mode layar penuh.');
      }
    };

    document.onfullscreenchange = handleFsChange;
    document.onwebkitfullscreenchange = handleFsChange;
    document.onmozfullscreenchange = handleFsChange;

    // 7. Blokir beforeunload (mencegah refresh / navigasi keluar)
    window.onbeforeunload = (e) => {
      if (!this.isSubmitted) {
        e.preventDefault();
        e.returnValue = 'Ujian sedang berlangsung! Anda yakin ingin keluar?';
        return e.returnValue;
      }
    };
  },

  reportViolation(type, notes) {
    if (!this.sessionId || this.isSubmitted) return;
    this.violationCount++;

    const countEl = document.getElementById('room-violation-badge');
    if (countEl) {
      countEl.innerText = `${this.violationCount} Pelanggaran`;
      countEl.classList.remove('hidden');
    }

    API.post(`/api/sessions/${this.sessionId}/violations`, {
      type,
      notes,
      occurredAt: new Date().toISOString()
    }).catch((e) => console.warn('Violation report err:', e));
  },

  showFullscreenWarning() {
    this.checkFullscreenStatus();
  },

  async submitExam(isAuto = false) {
    if (this.isSubmitted) return;

    if (!isAuto) {
      const confirm = await Swal.fire({
        title: 'Kumpulkan Ujian?',
        text: 'Pastikan seluruh jawaban telah Anda periksa. Ujian yang telah dikirim tidak dapat diubah kembali.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#10b981',
        cancelButtonColor: '#64748b',
        confirmButtonText: 'Ya, Kirim Sekarang',
        cancelButtonText: 'Periksa Lagi'
      });

      if (!confirm.isConfirmed) return;
    }

    this.isSubmitted = true;

    try {
      // Simpan jawaban terakhir terlebih dahulu
      await this.triggerAutosave();

      const res = await API.post(`/api/sessions/${this.sessionId}/submit`);
      const { status, final_score } = res.data;

      this.cleanup();

      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }

      await Swal.fire({
        icon: 'success',
        title: 'Ujian Berhasil Dikumpulkan!',
        html: `
          <div class="text-slate-600 text-sm">
            <p class="mb-2">Terima kasih telah mengerjakan ujian dengan jujur.</p>
            ${
              status === 'GRADED'
                ? `<p class="font-bold text-lg text-emerald-600">Nilai Anda: ${final_score}</p>`
                : `<p class="text-amber-600 font-semibold">Status: Menunggu Pemeriksaan Soal Esai oleh Pengawas</p>`
            }
          </div>
        `,
        confirmButtonText: 'Kembali ke Beranda',
        confirmButtonColor: '#4f46e5'
      });

      App.init();
    } catch (err) {
      this.isSubmitted = false;
      Swal.fire({
        icon: 'error',
        title: 'Gagal Mengumpulkan Ujian',
        text: err.message
      });
    }
  },

  // ==========================================
  // TAB SWITCH FREEZE: Bekukan layar saat pindah tab/jendela
  // ==========================================
  showTabSwitchFreeze() {
    const overlay = document.getElementById('room-tab-switch-freeze-overlay');
    if (overlay) overlay.classList.remove('hidden');
  },

  hideTabSwitchFreeze() {
    const overlay = document.getElementById('room-tab-switch-freeze-overlay');
    if (overlay) overlay.classList.add('hidden');
  },

  // ==========================================
  // SCREENSHOT WARNING: Peringatan saat mencoba screenshot
  // ==========================================
  showScreenshotWarning() {
    // Tampilkan overlay hitam sesaat untuk merusak hasil screenshot
    const overlay = document.getElementById('room-screenshot-block-overlay');
    if (overlay) {
      overlay.classList.remove('hidden');
      setTimeout(() => overlay.classList.add('hidden'), 1500);
    }

    const Toast = Swal.mixin({
      toast: true,
      position: 'top',
      showConfirmButton: false,
      timer: 4000,
      timerProgressBar: true,
      background: '#881337',
      color: '#ffffff'
    });

    Toast.fire({
      icon: 'error',
      title: '🚫 Screenshot Diblokir!',
      text: 'Mengambil tangkapan layar DILARANG selama ujian berlangsung. Pelanggaran telah dicatat.'
    });
  },

  cleanup() {
    if (this.timerInterval) clearInterval(this.timerInterval);
    if (this.autosaveInterval) clearInterval(this.autosaveInterval);
    if (this.captureInterval) clearInterval(this.captureInterval);
    if (this.faceAiInterval) clearInterval(this.faceAiInterval);

    if (this.webcamStream) {
      this.webcamStream.getTracks().forEach((track) => track.stop());
      this.webcamStream = null;
    }

    const canvasEl = document.getElementById('room-webcam-canvas');
    if (canvasEl) {
      const ctx = canvasEl.getContext('2d');
      ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
    }

    // Sembunyikan freeze overlay
    this.isGazeFrozen = false;
    const freezeOverlay = document.getElementById('room-gaze-freeze-overlay');
    if (freezeOverlay) freezeOverlay.classList.add('hidden');

    // Sembunyikan tab switch freeze overlay
    const tabFreezeOverlay = document.getElementById('room-tab-switch-freeze-overlay');
    if (tabFreezeOverlay) tabFreezeOverlay.classList.add('hidden');

    // Sembunyikan screenshot block overlay
    const screenshotOverlay = document.getElementById('room-screenshot-block-overlay');
    if (screenshotOverlay) screenshotOverlay.classList.add('hidden');

    // Reset handlers
    window.oncontextmenu = null;
    window.oncopy = null;
    window.onpaste = null;
    window.oncut = null;
    window.onkeydown = null;
    document.onvisibilitychange = null;
    window.onblur = null;
    window.onfocus = null;
    window.onbeforeunload = null;
    document.onfullscreenchange = null;
    document.onwebkitfullscreenchange = null;
    document.onmozfullscreenchange = null;
  }
};

window.ExamRoom = ExamRoom;
