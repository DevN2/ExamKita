// View Navigator & Auth Guard
const App = {
  currentUser: null,
  socket: null,

  init() {
    this.currentUser = API.getUser();
    this.initSocket();
    this.renderNavigation();

    if (!this.currentUser) {
      this.showView('view-login');
    } else {
      if (this.currentUser.role === 'ADMIN') {
        this.showView('view-admin-users');
        if (typeof AdminUsers !== 'undefined' && AdminUsers.loadUsers) {
          AdminUsers.loadUsers();
        }
      } else if (this.currentUser.role === 'PENYELENGGARA') {
        this.showView('view-penyelenggara-exams');
        if (typeof ExamManager !== 'undefined' && ExamManager.loadExams) {
          ExamManager.loadExams();
        }
      } else {
        this.showView('view-peserta-exams');
        if (typeof PesertaExams !== 'undefined' && PesertaExams.loadExams) {
          PesertaExams.loadExams();
        }
      }
    }
  },

  initSocket() {
    if (typeof io !== 'undefined') {
      this.socket = io();
      this.socket.on('connect', () => {
        console.log('⚡ Terhubung ke Socket.IO server real-time.');
      });
    }
  },

  renderNavigation() {
    const navUser = document.getElementById('nav-user-info');
    const navMenus = document.getElementById('nav-menus');

    if (!this.currentUser) {
      if (navUser) navUser.classList.add('hidden');
      if (navMenus) navMenus.innerHTML = '';
      return;
    }

    if (navUser) {
      navUser.classList.remove('hidden');
      document.getElementById('nav-user-name').innerText = this.currentUser.name;
      document.getElementById('nav-user-role').innerText = this.currentUser.role;
    }

    // Render menu items sesuai peran
    let menuHtml = '';
    if (this.currentUser.role === 'ADMIN') {
      menuHtml += `
        <button onclick="App.showView('view-admin-users'); AdminUsers.loadUsers();" class="px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-slate-100 text-slate-700">
          <i class="fa-solid fa-users-gear mr-1.5 text-indigo-600"></i> Kelola Pengguna
        </button>
        <button onclick="App.showView('view-penyelenggara-exams'); ExamManager.loadExams();" class="px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-slate-100 text-slate-700">
          <i class="fa-solid fa-book-bookmark mr-1.5 text-emerald-600"></i> Daftar Ujian
        </button>
      `;
    } else if (this.currentUser.role === 'PENYELENGGARA') {
      menuHtml += `
        <button onclick="App.showView('view-penyelenggara-exams'); ExamManager.loadExams();" class="px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-slate-100 text-slate-700">
          <i class="fa-solid fa-file-pen mr-1.5 text-indigo-600"></i> Ujian & Bank Soal
        </button>
      `;
    } else if (this.currentUser.role === 'PESERTA') {
      menuHtml += `
        <button onclick="App.showView('view-peserta-exams'); PesertaExams.loadExams();" class="px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-slate-100 text-slate-700">
          <i class="fa-solid fa-laptop-code mr-1.5 text-indigo-600"></i> Ujian Saya
        </button>
        <button onclick="App.showView('view-peserta-results'); PesertaResults.loadResults();" class="px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-slate-100 text-slate-700">
          <i class="fa-solid fa-square-poll-vertical mr-1.5 text-emerald-600"></i> Riwayat Nilai
        </button>
      `;
    }

    if (navMenus) navMenus.innerHTML = menuHtml;
  },

  showView(viewId) {
    const views = document.querySelectorAll('.app-view');
    views.forEach((v) => v.classList.add('hidden'));

    const target = document.getElementById(viewId);
    if (target) {
      target.classList.remove('hidden');
    }

    // Khusus jika sedang dalam mode ujian (view-exam-room), sembunyikan navbar utama
    const mainNav = document.getElementById('main-navbar');
    if (mainNav) {
      if (viewId === 'view-exam-room') {
        mainNav.classList.add('hidden');
      } else {
        mainNav.classList.remove('hidden');
      }
    }
  }
};

window.App = App;
