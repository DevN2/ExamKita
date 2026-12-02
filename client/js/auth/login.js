// Login & Auth Manager
const Auth = {
  init() {
    const loginForm = document.getElementById('form-login');
    if (loginForm) {
      loginForm.addEventListener('submit', (e) => this.handleLogin(e));
    }
  },

  async handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const btnSubmit = document.getElementById('btn-login-submit');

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
      }, 500);
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Gagal Masuk',
        text: err.message || 'Email atau password salah.'
      });
    } finally {
      btnSubmit.disabled = false;
      btnSubmit.innerHTML = '<span>Masuk ke Sistem</span> <i class="fa-solid fa-arrow-right ml-2"></i>';
    }
  },

  // Helper cepat untuk demo / pengujian
  fillDemo(email, password) {
    document.getElementById('login-email').value = email;
    document.getElementById('login-password').value = password;
  }
};

window.Auth = Auth;
