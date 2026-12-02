const Auth = {
  init() {
    const loginForm = document.getElementById('form-login');
    if (loginForm) {
      loginForm.addEventListener('submit', (e) => this.handleLogin(e));
    }
  },

  togglePasswordVisibility() {
    const input = document.getElementById('login-password');
    const eye = document.getElementById('login-password-eye');
    if (!input) return;
    if (input.type === 'password') {
      input.type = 'text';
      if (eye) eye.className = 'fa-regular fa-eye-slash';
    } else {
      input.type = 'password';
      if (eye) eye.className = 'fa-regular fa-eye';
    }
  },

  showForgotPassword() {
    Swal.fire({
      icon: 'info',
      title: 'Lupa Kata Sandi?',
      text: 'Silakan hubungi Admin atau Penyelenggara ujian untuk mereset kata sandi akun Anda.',
      confirmButtonColor: '#1967ab'
    });
  },

  async handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const btnSubmit = document.getElementById('btn-login-submit');
    const errBanner = document.getElementById('login-error-banner');
    const errText = document.getElementById('login-error-text');

    if (errBanner) errBanner.classList.add('hidden');

    try {
      btnSubmit.disabled = true;
      btnSubmit.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i> Masuk...';

      const res = await API.post('/api/auth/login', { email, password });
      API.setToken(res.data.token);
      API.setUser(res.data.user);

      Swal.fire({
        icon: 'success',
        title: 'Berhasil Masuk',
        text: `Selamat datang, ${res.data.user.name} (${res.data.user.role})!`,
        timer: 1000,
        showConfirmButton: false
      });

      setTimeout(() => {
        App.init();
      }, 450);
    } catch (err) {
      if (errBanner && errText) {
        errText.innerText = err.message || 'Email atau kata sandi salah. Harap coba lagi.';
        errBanner.classList.remove('hidden');
      } else {
        Swal.fire({
          icon: 'error',
          title: 'Gagal Masuk',
          text: err.message || 'Email atau password salah.'
        });
      }
    } finally {
      btnSubmit.disabled = false;
      btnSubmit.innerHTML = '<span>Masuk</span>';
    }
  },

  fillDemo(email, password) {
    document.getElementById('login-email').value = email;
    document.getElementById('login-password').value = password;
    const errBanner = document.getElementById('login-error-banner');
    if (errBanner) errBanner.classList.add('hidden');
  }
};

window.Auth = Auth;
