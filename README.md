# ExamKita (Edulock) - Secure Online Exam Platform
Tugas Besar Rekayasa Perangkat Lunak (RPL)
Kelompok 3 RPL, Program Studi Teknik Komputer, UPI Kampus di Cibiru  
anggota kelompok:
1. Agniya Nurmaisa (2504184)
2. Deva Naufal (2505939)
3. Nauval Rizky Setiawan (2503601)
4. Raffi Dewanda (2504058)
5. Shiva Aulia Kharami (2521407)


---

## Ringkasan Proyek
**ExamKita (Edulock)** adalah platform ujian online aman (*anti-cheating secure exam*) yang dirancang untuk mencegah kecurangan selama pengerjaan ujian berbasis browser dengan pengawasan *real-time* berbasis Socket.IO dan tangkapan kamera berkala.

Platform ini mengimplementasikan **3 Peran Pengguna (Aktor)**:
1. **Admin**: Mengelola akun pengguna dan pembagian hak akses (*Role-Based Access Control / RBAC*).
2. **Penyelenggara Ujian (Dosen / Guru)**: Membuat ujian, menyusun bank soal (pilihan ganda & esai berbasis multimedia), mengatur jadwal, memantau kecurangan peserta secara *real-time*, melakukan koreksi esai manual, dan mengunduh laporan rekapitulasi nilai.
3. **Peserta Ujian (Siswa / Mahasiswa)**: Mengerjakan ujian dengan proteksi layar penuh (*fullscreen*), deteksi keluar tab/jendela, perekaman webcam berkala, dan autosave jawaban otomatis ke server.

---

## Pembagian Tugas & Pemetaan FR (SRS)
| Anggota | Modul / Peran | Tanggung Jawab & Implementasi |
| :--- | :--- | :--- |
| **Muhammad Nauval** | **FR-01 & Backend Inti** | Inisialisasi repo, skema database MySQL (`db/schema.sql`, `db.js`), autentikasi JWT, middleware RBAC, manajemen akun pengguna (`modules/users`), dan keamanan dasar. |
| **Shiva Aulia Kharami** | **FR-02** | Bank soal (pilihan ganda dan esai), bobot nilai, upload media soal, pengacakan urutan soal (*shuffle*), jadwal ujian, pembatalan sesi (*T3 CANCELLED*), dan UI manajemen ujian. |
| **Raffi Dewanda** | **FR-03** | Halaman ruang ujian peserta: *forced fullscreen*, blokir klik kanan, copy-paste, dan shortcut keyboard, autosave berkala (10 detik), timer countdown, submit otomatis saat waktu habis (*T6*), dan *state machine ExamSession*. |
| **Deva Naufal** | **FR-04** | Tangkapan webcam berkala (15 detik), deteksi pindah tab (`visibilitychange`) dan kehilangan fokus (`window.onblur`), rekaman pelanggaran (*violations*), notifikasi *real-time* Socket.IO ke pengawas, dan dashboard live monitoring. |
| **Agniya Nurmaisa** | **FR-05 & QA** | Penilaian objektif otomatis (pilihan ganda), antarmuka koreksi esai manual (*T10 manualGradingSaved*), perhitungan nilai akhir (*GRADED*), laporan rekapitulasi ujian dalam format Excel (CSV), dan halaman riwayat nilai peserta. |

---

## Siklus Hidup Sesi Ujian (*State Machine Lifecycle - P9*)
Sistem mengimplementasikan 6 status sesi pengerjaan ujian:
```
[SCHEDULED] --(startExam)--> [IN_PROGRESS] --(submitExam / timeUp)--> [SUBMITTED]
                                   |
                  (hasEssay ? [UNDER_REVIEW] : [GRADED])
                                   |
                         (manualGradingSaved)
                                   v
                               [GRADED]

[SCHEDULED] --(cancelSession)--> [CANCELLED]
```

---

## Struktur Direktori
```text
ExamKita/
├── package.json               # Dependensi & script proyek
├── .env                       # Konfigurasi database & environment
├── .env.example
├── README.md                  # Dokumentasi lengkap
├── docs/
│   └── api-contract.md        # Kontrak endpoint REST API
├── server/
│   ├── app.js                 # Entry point Express & Socket.IO server
│   ├── db/
│   │   ├── schema.sql         # DDL tabel MySQL
│   │   ├── db.js              # Connection pool MySQL
│   │   └── init.js            # Auto-create database & initial seed data
│   ├── middleware/
│   │   ├── auth.js            # Verifikasi JWT Token
│   │   └── role.js            # RBAC Guard (Admin, Penyelenggara, Peserta)
│   ├── sockets/
│   │   └── monitoring.js      # Socket.IO Real-time Handler
│   ├── uploads/               # Direktori media soal & tangkapan webcam
│   └── modules/
│       ├── auth/              # FR-01: Login, register, profil
│       ├── users/             # FR-01: Admin user management
│       ├── soal/              # FR-02: Bank soal & jadwal ujian
│       ├── ujian/             # FR-03: Pengerjaan ujian & autosave
│       ├── monitoring/        # FR-04: Pelanggaran & live monitoring
│       └── nilai/             # FR-05: Penilaian, esai, & rekapitulasi
└── client/
    ├── index.html             # Single Page Application (SPA) UI
    ├── css/
    │   └── style.css          # Styling & animasi anti-cheat
    └── js/
        ├── shared/            # api.js, auth-guard.js
        ├── auth/              # login.js
        ├── admin/             # users.js
        ├── soal/              # exam-manager.js
        ├── monitoring/        # live-monitor.js
        ├── nilai/             # grading.js, results.js
        └── ujian/             # exam-list.js, exam-room.js
```

---

## Panduan Menjalankan Proyek di Laptop

### 1. Prasyarat
* **Node.js** (v18 ke atas) terpasang di komputer.
* **XAMPP / MySQL**: Pastikan Apache & MySQL di **XAMPP Control Panel** dalam status **START**.

### 2. Instalasi Dependensi
Buka terminal / PowerShell di folder proyek ini (`ExamKita`), lalu jalankan:
```bash
npm install
```

### 3. Inisialisasi Database Otomatis
Pastikan MySQL di XAMPP sudah menyala, lalu jalankan script berikut untuk membuat database `examkita`, seluruh tabel, dan akun demo secara otomatis:
```bash
npm run init-db
```

### 4. Menjalankan Server
Jalankan server aplikasi:
```bash
npm start
```
Buka browser dan akses:  
**`http://localhost:3000`**

---

## Akun Demo Pengujian Bawaan (*Seed Data*)
Gunakan akun bawaan berikut untuk menguji masing-masing peran (atau klik tombol cepat di halaman login):

| Peran | Alamat Email | Kata Sandi | Hak Akses Utama |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@examkita.com` | `admin123` | Kelola seluruh akun, ganti peran pengguna, pantau sistem. |
| **Penyelenggara** | `guru@examkita.com` | `guru123` | Buat ujian, buat soal (PG/Esai), pantau kecurangan live, koreksi esai, unduh Excel. |
| **Peserta** | `siswa@examkita.com` | `siswa123` | Kerjakan ujian online, autosave, webcam anti-cheat, lihat riwayat nilai. |
