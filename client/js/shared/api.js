const API = {
  getToken() {
    return localStorage.getItem('examkita_token');
  },

  setToken(token) {
    localStorage.setItem('examkita_token', token);
  },

  getUser() {
    const userStr = localStorage.getItem('examkita_user');
    try {
      return userStr ? JSON.parse(userStr) : null;
    } catch (e) {
      return null;
    }
  },

  setUser(user) {
    localStorage.setItem('examkita_user', JSON.stringify(user));
  },

  logout() {
    localStorage.removeItem('examkita_token');
    localStorage.removeItem('examkita_user');
    window.location.reload();
  },

  async request(endpoint, options = {}) {
    const token = this.getToken();
    const headers = {
      ...options.headers
    };

    if (!(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const response = await fetch(endpoint, {
        ...options,
        headers
      });

      const contentType = response.headers.get('content-type') || '';
      if (response.ok && (contentType.includes('text/csv') || contentType.includes('application/octet-stream'))) {
        return response.blob();
      }

      let data = {};
      if (contentType.includes('application/json')) {
        data = await response.json();
      } else {
        const rawText = await response.text();
        data = { message: rawText && rawText.length < 200 ? rawText : `Permintaan gagal (HTTP ${response.status}).` };
      }

      if (!response.ok) {
        if (response.status === 401) {
          if (endpoint !== '/api/auth/login') {
            console.warn('Sesi kedaluwarsa atau token tidak valid, mengalihkan ke login...');
            this.logout();
          }
        }
        throw new Error(data.message || 'Terjadi kesalahan pada request.');
      }

      return data;
    } catch (err) {
      throw err;
    }
  },

  get(endpoint) {
    return this.request(endpoint, { method: 'GET' });
  },

  post(endpoint, body) {
    return this.request(endpoint, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body)
    });
  },

  put(endpoint, body) {
    return this.request(endpoint, {
      method: 'PUT',
      body: body instanceof FormData ? body : JSON.stringify(body)
    });
  },

  delete(endpoint) {
    return this.request(endpoint, { method: 'DELETE' });
  }
};
