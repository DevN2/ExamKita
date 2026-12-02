const ExamRoom = {
  sessionId: null,
  examId: null,
  questions: [],
  answers: {},
  flaggedQuestions: new Set(),
  currentIndex: 0,
  timerInterval: null,
  remainingSeconds: 0,
  autosaveInterval: null,
  captureInterval: null,
  webcamStream: null,
  violationCount: 0,
  isSubmitted: false,

  faceAiInterval: null,
  lookAwayCounter: 0,
  lookingAwayConsecutiveFrames: 0,
  noFaceConsecutiveFrames: 0,
  lastWarningTime: 0,
  isModelLoaded: false,
  isGazeFrozen: false,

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
      const res = await API.post(`/api/exams/${examId}/start`);
      const { session, exam, questions, answers } = res.data;

      this.sessionId = session.id;
      this.examId = exam.id;
      const shouldShuffleChoices = !exam.shuffle_choices && localStorage.getItem(`examkita_shuffle_choices_${exam.id}`) === '1';
      this.questions = (questions || []).map((q) => {
        if (shouldShuffleChoices && q.question_type === 'MULTIPLE_CHOICE' && Array.isArray(q.choices)) {
          return { ...q, choices: [...q.choices].sort(() => Math.random() - 0.5) };
        }
        return q;
      });
      this.answers = answers || {};
      this.flaggedQuestions = new Set();
      this.currentIndex = 0;
      this.remainingSeconds = session.remaining_seconds;
      this.violationCount = Number(session.violation_count || 0);
      this.isSubmitted = false;
      this.lookAwayCounter = 0;
      this.lookingAwayConsecutiveFrames = 0;
      this.noFaceConsecutiveFrames = 0;
      this.isGazeFrozen = false;

      const vBadge = document.getElementById('room-violation-badge');
      if (vBadge) {
        if (this.violationCount > 0) {
          vBadge.innerText = `${this.violationCount} Pelanggaran`;
          vBadge.classList.remove('hidden');
        } else {
          vBadge.innerText = '0 Pelanggaran';
          vBadge.classList.add('hidden');
        }
      }

      const lookCountEl = document.getElementById('ai-lookaway-count');
      if (lookCountEl) lookCountEl.innerText = '0';

      const freezeOverlay = document.getElementById('room-gaze-freeze-overlay');
      if (freezeOverlay) freezeOverlay.classList.add('hidden');

      App.showView('view-exam-room');
      document.getElementById('room-exam-title').innerText = exam.title;

      await this.enterFullscreen();
      this.checkFullscreenStatus();

      await this.initWebcam();
      this.initFaceAI();

      this.renderQuestionNav();
      this.renderCurrentQuestion();

      this.startTimer();

      this.startAutosave();
      this.startPeriodicCapture();

      this.attachAntiCheatGuards();
      this.renderDynamicWatermark();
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
      timerEl.innerText = `${String(m).padStart(2, '0')} : ${String(s).padStart(2, '0')}`;

      if (this.remainingSeconds <= 300) {
        timerEl.classList.add('text-amber-300', 'animate-pulse');
      }

      if (this.remainingSeconds <= 0) {
        clearInterval(this.timerInterval);
        this.submitExam(true);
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

    let answeredCount = 0;
    let flaggedCount = 0;
    let unansweredCount = 0;

    navGrid.innerHTML = this.questions
      .map((q, idx) => {
        const isAnswered = this.answers[q.id] && String(this.answers[q.id]).trim().length > 0;
        const isFlagged = this.flaggedQuestions.has(q.id);
        const isCurrent = idx === this.currentIndex;

        if (isFlagged) flaggedCount++;
        if (isAnswered) answeredCount++;
        else unansweredCount++;

        let cls = 'bg-white/10 text-white border border-white/25 hover:bg-white/20';
        if (isCurrent) {
          cls = 'bg-white text-[#15518a] ring-2 ring-white font-extrabold shadow-md';
        } else if (isFlagged) {
          cls = 'bg-[#f2d38c] text-slate-900 border border-amber-300';
        } else if (isAnswered) {
          cls = 'bg-[#7fb3e6] text-slate-900 border border-sky-300';
        }

        return `
        <button type="button" onclick="ExamRoom.jumpToQuestion(${idx})" class="w-9 h-9 rounded-lg font-bold text-xs flex items-center justify-center transition-all ${cls}">
          ${idx + 1}
        </button>
      `;
      })
      .join('');

    const set = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.innerText = String(v);
    };
    set('nav-count-answered', answeredCount);
    set('nav-count-flagged', flaggedCount);
    set('nav-count-unanswered', unansweredCount);

    const curQ = this.questions[this.currentIndex];
    const flagBtn = document.getElementById('btn-flag-q');
    if (flagBtn && curQ) {
      const flagged = this.flaggedQuestions.has(curQ.id);
      flagBtn.className = flagged
        ? 'px-4 py-2.5 rounded-xl border border-amber-400 bg-[#f2d38c] text-slate-900 font-bold text-xs shadow-sm'
        : 'px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-xs shadow-sm';
      flagBtn.innerHTML = flagged
        ? '<i class="fa-solid fa-flag mr-1.5"></i> Ditandai Ragu'
        : '<i class="fa-regular fa-flag mr-1.5"></i> Ragu-ragu';
    }
  },

  renderCurrentQuestion() {
    if (this.questions.length === 0) return;
    const q = this.questions[this.currentIndex];

    document.getElementById('room-current-q-number').innerText = `Soal No. ${this.currentIndex + 1} dari ${this.questions.length}`;
    document.getElementById('room-q-type-badge').innerText = q.question_type === 'MULTIPLE_CHOICE' ? 'Pilihan Ganda' : 'Esai';
    document.getElementById('room-q-weight').innerText = `Bobot: ${q.weight} Poin`;
    document.getElementById('room-q-text').innerText = q.question_text;

    const mediaContainer = document.getElementById('room-q-media');
    if (q.media_url) {
      mediaContainer.classList.remove('hidden');
      mediaContainer.innerHTML = `<img src="${q.media_url}" class="rounded-lg max-h-56 mx-auto border border-slate-200 object-contain shadow-sm" alt="Soal Media">`;
    } else {
      mediaContainer.classList.add('hidden');
      mediaContainer.innerHTML = '';
    }

    const inputArea = document.getElementById('room-q-input-area');
    const savedAns = this.answers[q.id] || '';

    if (q.question_type === 'MULTIPLE_CHOICE') {
      const choices = Array.isArray(q.choices) ? q.choices : [];
      inputArea.innerHTML = `
        <div class="space-y-3">
          ${choices
            .map(
              (c, cIdx) => {
                const displayLetter = String.fromCharCode(65 + cIdx);
                return `
            <label class="flex items-center gap-3.5 p-4 rounded-xl border cursor-pointer transition-all ${
              savedAns === c.key ? 'bg-[#eef5fc] border-[#1967ab] text-slate-900 shadow-sm' : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-800'
            }">
              <input type="radio" name="mc-choice" value="${c.key}" ${savedAns === c.key ? 'checked' : ''}
                onchange="ExamRoom.handleAnswerChange(${q.id}, '${c.key}')" class="w-4 h-4 accent-[#1967ab]">
              <span class="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs border ${
                savedAns === c.key ? 'bg-[#1967ab] text-white border-[#1967ab]' : 'bg-[#eef4fa] text-[#1967ab] border-sky-200'
              }">${displayLetter}</span>
              <span class="text-sm font-medium leading-snug">${c.text}</span>
            </label>
          `;
              }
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
    const curQ = this.questions[this.currentIndex];
    if (curQ && curQ.question_type === 'MULTIPLE_CHOICE') {
      this.renderCurrentQuestion();
    } else {
      this.renderQuestionNav();
    }
  },

  toggleFlagCurrentQuestion() {
    const q = this.questions[this.currentIndex];
    if (!q) return;
    if (this.flaggedQuestions.has(q.id)) {
      this.flaggedQuestions.delete(q.id);
    } else {
      this.flaggedQuestions.add(q.id);
    }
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
    }, 10000);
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
    }, 15000);
  },

  captureWebcamFrameBase64() {
    if (!this.webcamStream) return null;
    try {
      const videoEl = document.getElementById('room-webcam-preview');
      if (!videoEl || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) return null;

      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 240;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.65);
    } catch (e) {
      return null;
    }
  },

  captureAndSendWebcam() {
    if (!this.webcamStream || !this.sessionId || this.isSubmitted) return;

    try {
      const dataUrl = this.captureWebcamFrameBase64();
      if (!dataUrl) return;
      API.post(`/api/sessions/${this.sessionId}/captures`, {
        imageBase64: dataUrl,
        captureType: 'WEBCAM'
      }).catch((e) => console.warn('Capture send error:', e));
    } catch (e) {
      console.warn('Periodic capture error:', e);
    }
  },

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

  showGazeFreeze(direction) {
    this.isGazeFrozen = true;
    const overlay = document.getElementById('room-gaze-freeze-overlay');
    const msgEl = document.getElementById('gaze-freeze-message');
    if (overlay) overlay.classList.remove('hidden');

    if (msgEl) {
      if (direction === 'NO_FACE' || !direction) {
        msgEl.innerHTML = 'Wajah Anda <b class="text-rose-400">tidak terdeteksi di kamera</b>. Kembali posisikan wajah Anda menghadap layar untuk melanjutkan ujian.';
        return;
      }

      const directionMap = {
        'Kanan': 'ke kanan',
        'Kiri': 'ke kiri',
        'Atas': 'ke atas',
        'Bawah': 'ke bawah'
      };
      const dirText = directionMap[direction] || 'ke samping';
      msgEl.innerHTML = `Pandangan Anda terdeteksi menoleh <b class="text-rose-400">${dirText}</b>. Kembali hadapkan wajah Anda ke layar untuk melanjutkan ujian.`;
    }
  },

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

          if (this.noFaceConsecutiveFrames === 6) {
            this.reportViolation('FACE_NOT_DETECTED', 'Wajah peserta tidak terdeteksi di kamera.');
            this.showGazeFreeze('NO_FACE');
          }
          return;
        }

        this.noFaceConsecutiveFrames = 0;

        const landmarks = detection.landmarks.positions;

        const leftEyeOuterX = landmarks[36].x;
        const rightEyeOuterX = landmarks[45].x;
        const noseX = landmarks[30].x;

        const eyeMidX = (leftEyeOuterX + rightEyeOuterX) / 2;
        const eyeDist = Math.abs(rightEyeOuterX - leftEyeOuterX);
        const ratioH = (noseX - eyeMidX) / (eyeDist || 1);

        const leftEyeTopY = (landmarks[37].y + landmarks[38].y) / 2;
        const leftEyeBotY = (landmarks[40].y + landmarks[41].y) / 2;
        const rightEyeTopY = (landmarks[43].y + landmarks[44].y) / 2;
        const rightEyeBotY = (landmarks[46].y + landmarks[47].y) / 2;
        const eyeMidY = (leftEyeTopY + leftEyeBotY + rightEyeTopY + rightEyeBotY) / 4;
        const noseY = landmarks[30].y;
        const ratioV = (noseY - eyeMidY) / (eyeDist || 1);

        const H_THRESHOLD = 0.20;
        const V_UP_THRESHOLD = 0.19;
        const V_DOWN_THRESHOLD = 0.52;

        const isLookingStraight = Math.abs(ratioH) <= H_THRESHOLD && ratioV <= V_DOWN_THRESHOLD && ratioV >= V_UP_THRESHOLD;

        let gazeDirection = null;
        const hExcess = Math.max(0, Math.abs(ratioH) - H_THRESHOLD);
        const vUpExcess = Math.max(0, V_UP_THRESHOLD - ratioV);
        const vDownExcess = Math.max(0, ratioV - V_DOWN_THRESHOLD);
        const vExcess = Math.max(vUpExcess, vDownExcess);

        if (vExcess > 0 && vExcess >= hExcess) {
          gazeDirection = vUpExcess >= vDownExcess ? 'Atas' : 'Bawah';
        } else if (hExcess > 0) {
          gazeDirection = ratioH < -H_THRESHOLD ? 'Kanan' : 'Kiri';
        }

        if (isLookingStraight) {
          this.lookingAwayConsecutiveFrames = 0;
          if (gazeDetail) {
            gazeDetail.innerText = 'Fokus ke Layar ✅';
            gazeDetail.className = 'font-bold text-emerald-400';
          }

          if (this.isGazeFrozen) {
            this.hideGazeFreeze();
          }
        } else {
          this.lookingAwayConsecutiveFrames++;

          const directionLabel = gazeDirection || 'Samping';
          if (gazeDetail) {
            gazeDetail.innerText = `Menoleh ke ${directionLabel} ⚠️`;
            gazeDetail.className = 'font-bold text-amber-400 animate-pulse';
          }

          if (this.lookingAwayConsecutiveFrames >= 3) {
            this.lookAwayCounter++;
            if (lookCountEl) lookCountEl.innerText = this.lookAwayCounter;

            this.showGazeFreeze(directionLabel);

            this.showGazeWarning(
              'Peringatan: Fokus ke Layar!',
              `Pandangan Anda terdeteksi menoleh ke ${directionLabel}. Layar dibekukan hingga Anda kembali menghadap depan.`
            );

            if (this.lookAwayCounter % 3 === 0) {
              this.reportViolation('LOOKING_AWAY', `Peserta terdeteksi menoleh ke ${directionLabel} sebanyak ${this.lookAwayCounter} kali.`);
            }
          }
        }
      } catch (err) {
      }
    }, 500);
  },

  showGazeWarning(title, message) {
    const now = Date.now();
    if (now - this.lastWarningTime < 4000) return;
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

  attachAntiCheatGuards() {
    window.oncontextmenu = (e) => {
      e.preventDefault();
      return false;
    };

    window.oncopy = (e) => e.preventDefault();
    window.onpaste = (e) => e.preventDefault();
    window.oncut = (e) => e.preventDefault();

    window.onkeydown = (e) => {
      const key = e.key.toLowerCase();

      if (
        e.key === 'PrintScreen' ||
        (e.metaKey && e.shiftKey && ['s', '3', '4', '5'].includes(key)) ||
        (e.ctrlKey && e.shiftKey && key === 's')
      ) {
        e.preventDefault();
        this.handleScreenshotAttempt('Peserta menekan shortcut screenshot.');
        return false;
      }

      if (e.key === 'F12' || e.key === 'F5') {
        e.preventDefault();
        return false;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        return false;
      }

      if (e.key === 'Meta' || e.key === 'OS') {
        e.preventDefault();
        return false;
      }

      if (e.ctrlKey) {
        if (e.shiftKey && ['i', 'j', 'c'].includes(key)) {
          e.preventDefault();
          return false;
        }

        if (e.key === 'Tab') {
          e.preventDefault();
          return false;
        }

        const blockedCtrlKeys = [
          'u',
          'c',
          'v',
          'w',
          'n',
          't',
          'l',
          'd',
          'r',
          'p',
          's',
          'f',
          'h',
          'j',
          'g',
          'k',
          'o',
          'q',
        ];

        if (blockedCtrlKeys.includes(key)) {
          e.preventDefault();
          return false;
        }
      }

      if (e.altKey) {
        e.preventDefault();
        return false;
      }

      return true;
    };

    window.onkeyup = (e) => {
      if (e.key === 'PrintScreen' && !this.isSubmitted) {
        this.handleScreenshotAttempt('Peserta menekan tombol PrintScreen.');
      }
    };

    window.onbeforeprint = () => {
      if (!this.isSubmitted) {
        this.handleScreenshotAttempt('Peserta mencoba mencetak (Print) halaman ujian.');
      }
    };

    document.onvisibilitychange = () => {
      if (document.hidden && !this.isSubmitted) {
        this.reportViolation('TAB_LEFT', 'Peserta terdeteksi berpindah ke tab lain.');
      }
    };

    window.onblur = () => {
      if (!this.isSubmitted) {
        this.showScreenshotShield();
        this.reportViolation('WINDOW_BLUR', 'Peserta membuka jendela / aplikasi lain.');
      }
    };

    const handleFsChange = () => {
      const isFull = this.checkFullscreenStatus();
      if (!isFull && !this.isSubmitted) {
        this.reportViolation('FULLSCREEN_EXIT', 'Peserta keluar dari mode layar penuh.');
      }
    };

    document.onfullscreenchange = handleFsChange;
    document.onwebkitfullscreenchange = handleFsChange;
    document.onmozfullscreenchange = handleFsChange;

    window.onbeforeunload = (e) => {
      if (!this.isSubmitted) {
        e.preventDefault();
        e.returnValue = 'Ujian sedang berlangsung! Anda yakin ingin keluar?';
        return e.returnValue;
      }
    };
  },
  renderDynamicWatermark() {
    const container = document.getElementById('room-dynamic-watermark');
    if (!container) return;

    const user = (typeof API !== 'undefined' && API.getUser()) || {};
    const label = `${user.name || 'PESERTA'} • ID:${user.id || '-'} • EDULOCK`;

    container.innerHTML = Array(24)
      .fill(`<span>${label}</span>`)
      .join('');
  },

  showScreenshotShield() {
    const shield = document.getElementById('room-screenshot-shield');
    if (shield && !this.isSubmitted) {
      shield.classList.remove('hidden');
    }
  },

  hideScreenshotShield() {
    const shield = document.getElementById('room-screenshot-shield');
    if (shield) shield.classList.add('hidden');
    this.triggerFullscreen();
    if (this.lockSystemKeyboard) this.lockSystemKeyboard();
  },

  async handleScreenshotAttempt(reason) {
    if (this.isSubmitted) return;

    this.showScreenshotShield();

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText('Dilarang mengambil screenshot selama ujian berlangsung (Edulock).');
      }
    } catch (e) {}

    this.reportViolation('SCREENSHOT_ATTEMPT', reason);
  },

  reportViolation(type, notes) {
    if (!this.sessionId || this.isSubmitted) return;
    this.violationCount++;

    const countEl = document.getElementById('room-violation-badge');
    if (countEl) {
      countEl.innerText = `${this.violationCount} Pelanggaran`;
      countEl.classList.remove('hidden');
    }

    const imageBase64 = this.captureWebcamFrameBase64();

    API.post(`/api/sessions/${this.sessionId}/violations`, {
      type,
      notes,
      occurredAt: new Date().toISOString(),
      imageBase64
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
      await this.triggerAutosave();

      const res = await API.post(`/api/sessions/${this.sessionId}/submit`);
      const { status, final_score } = res.data;

      this.cleanup();

      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }

      const roundedFinalScore = Math.round(Number(final_score || 0));
      const finalPredicate = roundedFinalScore >= 85 ? 'A' : roundedFinalScore >= 75 ? 'B' : roundedFinalScore >= 65 ? 'C' : roundedFinalScore >= 50 ? 'D' : 'E';

      await Swal.fire({
        icon: 'success',
        title: 'Ujian Berhasil Dikumpulkan!',
        html: `
          <div class="text-slate-600 text-sm">
            <p class="mb-2">Terima kasih telah mengerjakan ujian dengan jujur.</p>
            ${
              status === 'GRADED'
                ? `<p class="font-bold text-lg text-emerald-600">Nilai Anda: ${roundedFinalScore} (Predikat ${finalPredicate})</p>`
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

    this.isGazeFrozen = false;
    this.flaggedQuestions = new Set();
    const freezeOverlay = document.getElementById('room-gaze-freeze-overlay');
    if (freezeOverlay) freezeOverlay.classList.add('hidden');

    const shield = document.getElementById('room-screenshot-shield');
    if (shield) shield.classList.add('hidden');
    const wm = document.getElementById('room-dynamic-watermark');
    if (wm) wm.innerHTML = '';

    window.oncontextmenu = null;
    window.oncopy = null;
    window.onpaste = null;
    window.oncut = null;
    window.onkeydown = null;
    document.onvisibilitychange = null;
    window.onblur = null;
    window.onbeforeunload = null;
    document.onfullscreenchange = null;
    document.onwebkitfullscreenchange = null;
    document.onmozfullscreenchange = null;
  }
};

window.ExamRoom = ExamRoom;
