const App = {
  currentUser: null,
  currentView: null,
  socket: null,

  init() {
    this.currentUser = API.getUser();
    this.initSocket();
    this.renderNavigation();

    if (!this.currentUser) {
      this.showView('view-login');
      return;
    }

    if (this.currentUser.role === 'ADMIN') {
      this.navigateStaff('view-admin-users');
    } else if (this.currentUser.role === 'PENYELENGGARA') {
      this.navigateStaff('view-penyelenggara-exams');
    } else {
      this.navigatePeserta('view-peserta-home');
    }
  },

  initSocket() {
    if (typeof io !== 'undefined' && !this.socket) {
      this.socket = io();
      this.socket.on('connect', () => {
        console.log('Terhubung ke Socket.IO server real-time.');
      });
    }
  },

  getInitials(name) {
    if (!name) return 'US';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  },

  escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  renderNavigation() {
    const navUser = document.getElementById('nav-user-info');
    const sidebar = document.getElementById('app-sidebar');
    const brandTitle = document.getElementById('sidebar-brand-title');
    const brandSubtitle = document.getElementById('sidebar-brand-subtitle');
    const sidebarMenus = document.getElementById('sidebar-menus');
    const footerBadge = document.getElementById('sidebar-footer-badge');

    if (!this.currentUser) {
      if (navUser) navUser.classList.add('hidden');
      if (sidebarMenus) sidebarMenus.innerHTML = '';
      return;
    }

    if (navUser) {
      navUser.classList.remove('hidden');
      const avatarEl = document.getElementById('nav-user-avatar');
      if (avatarEl) avatarEl.innerText = this.getInitials(this.currentUser.name);
      document.getElementById('nav-user-name').innerText = this.currentUser.name;
      document.getElementById('nav-user-role').innerText = this.currentUser.role;
    }

    const isPeserta = this.currentUser.role === 'PESERTA';

    if (sidebar) {
      if (isPeserta) {
        sidebar.className = 'fixed lg:sticky top-0 left-0 z-40 h-screen w-64 shrink-0 flex flex-col justify-between transition-transform duration-200 -translate-x-full lg:translate-x-0 bg-white border-r border-slate-200/80 shadow-sm';
        if (brandTitle) brandTitle.className = 'text-xl font-extrabold leading-snug text-[#1967ab]';
        if (brandSubtitle) {
          brandSubtitle.className = 'text-xs font-medium text-slate-500 mt-1';
          brandSubtitle.innerText = 'Portal Peserta';
        }
        if (footerBadge) footerBadge.className = 'flex items-center gap-2 font-medium text-slate-400';
      } else {
        sidebar.className = 'fixed lg:sticky top-0 left-0 z-40 h-screen w-64 shrink-0 flex flex-col justify-between transition-transform duration-200 -translate-x-full lg:translate-x-0 examkita-sidebar-gradient text-white shadow-lg';
        if (brandTitle) brandTitle.className = 'text-xl font-extrabold leading-snug text-white';
        if (brandSubtitle) {
          brandSubtitle.className = 'text-xs font-medium text-blue-100/80 mt-1';
          brandSubtitle.innerText = this.currentUser.role === 'ADMIN' ? 'Portal Administrator' : 'Portal Penyelenggara';
        }
        if (footerBadge) footerBadge.className = 'flex items-center gap-2 font-medium text-blue-100/70';
      }
    }

    let items = [];
    if (isPeserta) {
      items = [
        { id: 'view-peserta-home', label: 'Beranda', icon: 'fa-house', action: "App.navigatePeserta('view-peserta-home')" },
        { id: 'view-peserta-exams', label: 'Daftar Ujian', icon: 'fa-file-lines', action: "App.navigatePeserta('view-peserta-exams')" },
        { id: 'view-peserta-rules', label: 'Aturan Ujian', icon: 'fa-shield-halved', action: "App.navigatePeserta('view-peserta-rules')" },
        { id: 'view-peserta-results', label: 'Hasil Ujian', icon: 'fa-square-poll-vertical', action: "App.navigatePeserta('view-peserta-results')" }
      ];
    } else if (this.currentUser.role === 'ADMIN') {
      items = [
        { id: 'view-admin-users', label: 'Kelola Pengguna', icon: 'fa-users-gear', action: "App.navigateStaff('view-admin-users')" },
        { id: 'view-reports', label: 'Laporan', icon: 'fa-chart-column', action: "App.navigateStaff('view-reports')" }
      ];
    } else {
      items = [
        { id: 'view-penyelenggara-exams', label: 'Bank Soal', icon: 'fa-book-bookmark', action: "App.navigateStaff('view-penyelenggara-exams')" },
        { id: 'view-live-monitor', label: 'Monitoring', icon: 'fa-display', action: "App.navigateStaff('view-live-monitor')" },
        { id: 'view-grading-manager', label: 'Penilaian', icon: 'fa-award', action: "App.navigateStaff('view-grading-manager')" },
        { id: 'view-reports', label: 'Laporan', icon: 'fa-chart-column', action: "App.navigateStaff('view-reports')" }
      ];
    }

    if (sidebarMenus) {
      sidebarMenus.innerHTML = items
        .map(
          (item) => `
          <button type="button" data-nav-view="${item.id}" onclick="${item.action}; App.toggleSidebar(false);"
            class="sidebar-nav-item w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all text-left">
            <i class="fa-solid ${item.icon} w-4 text-center"></i>
            <span>${item.label}</span>
          </button>
        `
        )
        .join('');
    }
  },

  setActiveMenu(viewId) {
    const isPeserta = this.currentUser && this.currentUser.role === 'PESERTA';
    let matchId = viewId;
    if (viewId === 'view-exam-detail') matchId = 'view-penyelenggara-exams';
    if (viewId === 'view-monitor-student') matchId = 'view-live-monitor';

    document.querySelectorAll('.sidebar-nav-item').forEach((btn) => {
      const target = btn.getAttribute('data-nav-view');
      const isActive = target === matchId;

      if (isPeserta) {
        btn.className = isActive
          ? 'sidebar-nav-item w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-bold transition-all text-left examkita-btn-primary shadow-sm'
          : 'sidebar-nav-item w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all text-left text-slate-500 hover:bg-slate-100 hover:text-slate-800';
      } else {
        btn.className = isActive
          ? 'sidebar-nav-item w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-bold transition-all text-left bg-white text-[#134c82] shadow-sm'
          : 'sidebar-nav-item w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all text-left text-blue-100 hover:bg-white/10 hover:text-white';
      }
    });
  },

  toggleSidebar(open) {
    const sidebar = document.getElementById('app-sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (!sidebar || !backdrop) return;
    if (open) {
      sidebar.classList.remove('-translate-x-full');
      backdrop.classList.remove('hidden');
    } else {
      sidebar.classList.add('-translate-x-full');
      backdrop.classList.add('hidden');
    }
  },

  navigatePeserta(viewId) {
    this.showView(viewId);
    if (viewId === 'view-peserta-home' && typeof PesertaExams !== 'undefined') {
      PesertaExams.loadHome();
    } else if (viewId === 'view-peserta-exams' && typeof PesertaExams !== 'undefined') {
      PesertaExams.loadExams();
    } else if (viewId === 'view-peserta-results' && typeof PesertaResults !== 'undefined') {
      PesertaResults.loadResults();
    }
  },

  navigateStaff(viewId) {
    let targetView = viewId;
    if (this.currentUser && this.currentUser.role === 'ADMIN') {
      if (!['view-admin-users', 'view-reports'].includes(targetView)) {
        targetView = 'view-admin-users';
      }
    } else if (this.currentUser && this.currentUser.role === 'PENYELENGGARA') {
      if (targetView === 'view-admin-users') {
        targetView = 'view-penyelenggara-exams';
      }
    }

    this.showView(targetView);
    if (targetView === 'view-admin-users' && typeof AdminUsers !== 'undefined') {
      AdminUsers.loadUsers();
    } else if (targetView === 'view-penyelenggara-exams' && typeof ExamManager !== 'undefined') {
      ExamManager.loadExams();
    } else if (targetView === 'view-live-monitor' && typeof LiveMonitor !== 'undefined') {
      LiveMonitor.initFromSidebar();
    } else if (targetView === 'view-grading-manager' && typeof GradingManager !== 'undefined') {
      GradingManager.initFromSidebar();
    } else if (targetView === 'view-reports' && typeof ReportManager !== 'undefined') {
      ReportManager.initFromSidebar();
    }
  },

  switchRulesTab(tab) {
    const btnSummary = document.getElementById('tab-rules-summary');
    const btnViolations = document.getElementById('tab-rules-violations');
    const panelSummary = document.getElementById('rules-summary-panel');
    const panelViolations = document.getElementById('rules-violations-panel');
    if (!btnSummary || !btnViolations || !panelSummary || !panelViolations) return;

    if (tab === 'violations') {
      panelSummary.classList.add('hidden');
      panelViolations.classList.remove('hidden');
      btnViolations.className = 'px-5 py-1.5 rounded-full text-xs font-bold examkita-btn-primary shadow-sm';
      btnSummary.className = 'px-5 py-1.5 rounded-full text-xs font-bold bg-white text-[#1967ab] border border-slate-200 hover:bg-slate-50';
    } else {
      panelSummary.classList.remove('hidden');
      panelViolations.classList.add('hidden');
      btnSummary.className = 'px-5 py-1.5 rounded-full text-xs font-bold examkita-btn-primary shadow-sm';
      btnViolations.className = 'px-5 py-1.5 rounded-full text-xs font-bold bg-white text-[#1967ab] border border-slate-200 hover:bg-slate-50';
    }
  },

  showView(viewId) {
    this.currentView = viewId;
    const views = document.querySelectorAll('.app-view');
    views.forEach((v) => v.classList.add('hidden'));

    const shell = document.getElementById('app-shell');
    const target = document.getElementById(viewId);

    if (viewId === 'view-login' || viewId === 'view-exam-room') {
      if (shell) shell.classList.add('hidden');
      if (target) target.classList.remove('hidden');
    } else {
      if (shell) shell.classList.remove('hidden');
      if (target) target.classList.remove('hidden');
      this.setActiveMenu(viewId);
    }

    if (viewId !== 'view-live-monitor' && viewId !== 'view-monitor-student' && typeof LiveMonitor !== 'undefined' && LiveMonitor.pollTimer) {
      clearInterval(LiveMonitor.pollTimer);
      LiveMonitor.pollTimer = null;
    }
  }
};

window.App = App;
