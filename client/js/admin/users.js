const AdminUsers = {
  usersCache: [],
  revealedIds: new Set(),

  escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  async loadUsers() {
    const tableBody = document.getElementById('table-users-body');
    if (!tableBody) return;

    tableBody.innerHTML = `<tr><td colspan="6" class="text-center py-6 text-slate-400"><i class="fa-solid fa-spinner fa-spin mr-2"></i> Memuat pengguna...</td></tr>`;

    try {
      const res = await API.get('/api/users');
      const users = res.data || [];
      this.usersCache = users;

      if (users.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="6" class="text-center py-6 text-slate-400">Belum ada pengguna.</td></tr>`;
        return;
      }

      this.renderUsersTable();
    } catch (err) {
      tableBody.innerHTML = `<tr><td colspan="6" class="text-center py-6 text-red-500">${err.message}</td></tr>`;
    }
  },

  renderUsersTable() {
    const tableBody = document.getElementById('table-users-body');
    if (!tableBody) return;

    const currentUser = API.getUser() || {};

    tableBody.innerHTML = this.usersCache
      .map((u, idx) => {
        const isSelf = Number(u.id) === Number(currentUser.id);
        const hasPlain = u.plain_password !== null && u.plain_password !== undefined && u.plain_password !== '';
        const isRevealed = this.revealedIds.has(u.id);
        const passwordCell = hasPlain
          ? `
            <div class="inline-flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
              <span class="font-mono text-xs text-slate-700">${isRevealed ? this.escapeHtml(u.plain_password) : '••••••••'}</span>
              <button type="button" onclick="AdminUsers.togglePasswordReveal(${u.id})"
                class="text-slate-400 hover:text-[#1967ab] transition-colors" title="${isRevealed ? 'Sembunyikan' : 'Lihat Password'}">
                <i class="fa-regular ${isRevealed ? 'fa-eye-slash' : 'fa-eye'} text-xs"></i>
              </button>
            </div>`
          : `<span class="text-xs italic text-slate-400">Terenkripsi (belum disetel ulang)</span>`;

        return `
          <tr class="border-b border-slate-100 hover:bg-slate-50">
            <td class="py-3 px-4 text-slate-500 font-medium">${idx + 1}</td>
            <td class="py-3 px-4 font-semibold text-slate-800">${this.escapeHtml(u.name)}${isSelf ? ' <span class="text-[10px] font-bold text-[#1967ab] bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded-full ml-1">Anda</span>' : ''}</td>
            <td class="py-3 px-4 text-slate-600">${this.escapeHtml(u.email)}</td>
            <td class="py-3 px-4">${passwordCell}</td>
            <td class="py-3 px-4">
              <select onchange="AdminUsers.changeRole(${u.id}, this.value)" ${isSelf ? 'disabled title="Tidak dapat mengubah peran akun Anda sendiri"' : ''} class="text-xs font-semibold px-2 py-1 rounded border disabled:opacity-60 disabled:cursor-not-allowed ${
                u.role === 'ADMIN'
                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                  : u.role === 'PENYELENGGARA'
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }">
                <option value="ADMIN" ${u.role === 'ADMIN' ? 'selected' : ''}>ADMIN</option>
                <option value="PENYELENGGARA" ${u.role === 'PENYELENGGARA' ? 'selected' : ''}>PENYELENGGARA</option>
                <option value="PESERTA" ${u.role === 'PESERTA' ? 'selected' : ''}>PESERTA</option>
              </select>
            </td>
            <td class="py-3 px-4 text-right whitespace-nowrap space-x-1">
              <button type="button" onclick="AdminUsers.openPasswordModal(${u.id})"
                class="text-xs font-semibold text-[#1967ab] hover:bg-sky-50 px-2.5 py-1 rounded-lg border border-sky-200">
                <i class="fa-solid fa-key mr-1"></i> Ubah Password
              </button>
              <button type="button" onclick="AdminUsers.deleteUser(${u.id})" ${isSelf ? 'disabled title="Tidak dapat menghapus akun sendiri"' : ''}
                class="text-xs font-medium text-red-600 hover:text-red-800 px-2 py-1 rounded hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed">
                <i class="fa-solid fa-trash-can mr-1"></i> Hapus
              </button>
            </td>
          </tr>
        `;
      })
      .join('');
  },

  togglePasswordReveal(userId) {
    if (this.revealedIds.has(userId)) {
      this.revealedIds.delete(userId);
    } else {
      this.revealedIds.add(userId);
    }
    this.renderUsersTable();
  },

  openPasswordModal(userId) {
    const user = this.usersCache.find((u) => Number(u.id) === Number(userId));
    if (!user) return;
    document.getElementById('edit-password-user-id').value = String(user.id);
    document.getElementById('edit-password-user-name').innerText = `${user.name} (${user.email})`;
    const input = document.getElementById('edit-user-new-password');
    input.value = '';
    input.type = 'password';
    const eye = document.getElementById('edit-password-eye');
    if (eye) eye.className = 'fa-regular fa-eye';
    document.getElementById('modal-edit-password').classList.remove('hidden');
  },

  closePasswordModal() {
    document.getElementById('modal-edit-password').classList.add('hidden');
  },

  toggleModalPasswordVisibility() {
    const input = document.getElementById('edit-user-new-password');
    const eye = document.getElementById('edit-password-eye');
    if (!input) return;
    if (input.type === 'password') {
      input.type = 'text';
      if (eye) eye.className = 'fa-regular fa-eye-slash';
    } else {
      input.type = 'password';
      if (eye) eye.className = 'fa-regular fa-eye';
    }
  },

  async handleUpdatePassword(e) {
    e.preventDefault();
    const userId = document.getElementById('edit-password-user-id').value;
    const password = document.getElementById('edit-user-new-password').value;

    try {
      await API.put(`/api/users/${userId}/password`, { password });
      Swal.fire({
        icon: 'success',
        title: 'Password Diperbarui',
        text: 'Password pengguna berhasil diubah.',
        timer: 1300,
        showConfirmButton: false
      });
      this.closePasswordModal();
      this.revealedIds.add(Number(userId));
      await this.loadUsers();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal Mengubah Password', text: err.message });
    }
  },

  async changeRole(userId, newRole) {
    try {
      await API.put(`/api/users/${userId}/role`, { role: newRole });
      Swal.fire({
        icon: 'success',
        title: 'Peran Diperbarui',
        timer: 1000,
        showConfirmButton: false
      });
      this.loadUsers();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal', text: err.message });
      this.loadUsers();
    }
  },

  async deleteUser(userId) {
    const user = this.usersCache.find((u) => Number(u.id) === Number(userId));
    const userName = user ? user.name : 'pengguna ini';
    const confirm = await Swal.fire({
      title: 'Hapus Pengguna?',
      text: `Apakah Anda yakin ingin menghapus akun ${userName}?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Ya, Hapus',
      cancelButtonText: 'Batal'
    });

    if (confirm.isConfirmed) {
      try {
        await API.delete(`/api/users/${userId}`);
        Swal.fire({ icon: 'success', title: 'Berhasil Dihapus', timer: 1000, showConfirmButton: false });
        this.loadUsers();
      } catch (err) {
        Swal.fire({ icon: 'error', title: 'Gagal Menghapus', text: err.message });
      }
    }
  },

  openAddModal() {
    document.getElementById('modal-add-user').classList.remove('hidden');
  },

  closeAddModal() {
    document.getElementById('modal-add-user').classList.add('hidden');
  },

  async handleAddUser(e) {
    e.preventDefault();
    const name = document.getElementById('user-name').value.trim();
    const email = document.getElementById('user-email').value.trim();
    const password = document.getElementById('user-password').value;
    const role = document.getElementById('user-role').value;

    try {
      await API.post('/api/users', { name, email, password, role });
      Swal.fire({ icon: 'success', title: 'Pengguna Ditambahkan', timer: 1200, showConfirmButton: false });
      this.closeAddModal();
      document.getElementById('form-add-user').reset();
      this.loadUsers();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Gagal Menambahkan', text: err.message });
    }
  }
};

window.AdminUsers = AdminUsers;
