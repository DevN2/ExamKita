// Admin User Management (Nauval - UC-07)
const AdminUsers = {
  async loadUsers() {
    const tableBody = document.getElementById('table-users-body');
    if (!tableBody) return;

    tableBody.innerHTML = `<tr><td colspan="5" class="text-center py-6 text-slate-400"><i class="fa-solid fa-spinner fa-spin mr-2"></i> Memuat pengguna...</td></tr>`;

    try {
      const res = await API.get('/api/users');
      const users = res.data;

      if (users.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="5" class="text-center py-6 text-slate-400">Belum ada pengguna.</td></tr>`;
        return;
      }

      tableBody.innerHTML = users
        .map(
          (u, idx) => `
        <tr class="border-b border-slate-100 hover:bg-slate-50">
          <td class="py-3 px-4 text-slate-500 font-medium">${idx + 1}</td>
          <td class="py-3 px-4 font-semibold text-slate-800">${u.name}</td>
          <td class="py-3 px-4 text-slate-600">${u.email}</td>
          <td class="py-3 px-4">
            <select onchange="AdminUsers.changeRole(${u.id}, this.value)" class="text-xs font-semibold px-2 py-1 rounded border ${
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
          <td class="py-3 px-4 text-right">
            <button onclick="AdminUsers.deleteUser(${u.id}, '${u.name}')" class="text-xs font-medium text-red-600 hover:text-red-800 px-2 py-1 rounded hover:bg-red-50">
              <i class="fa-solid fa-trash-can mr-1"></i> Hapus
            </button>
          </td>
        </tr>
      `
        )
        .join('');
    } catch (err) {
      tableBody.innerHTML = `<tr><td colspan="5" class="text-center py-6 text-red-500">${err.message}</td></tr>`;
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

  async deleteUser(userId, userName) {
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
