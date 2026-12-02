# Kontrak API Edulock (ExamKita)
Proyek Rekayasa Perangkat Lunak - Kelompok 3 UPI Cibiru

Format respons seragam:
```json
{
  "success": true,
  "data": { ... },
  "message": "..."
}
```

## 1. Modul Autentikasi & Pengguna (FR-01 - Nauval)
- `POST /api/auth/login`: Login dengan email dan password. Mengembalikan JWT token dan info peran pengguna.
- `POST /api/auth/register`: Mendaftar akun baru.
- `GET /api/auth/me`: Mengambil info profil pengguna yang sedang login.
- `GET /api/users`: [ADMIN] Mengambil daftar semua pengguna.
- `POST /api/users`: [ADMIN] Membuat akun pengguna baru.
- `PUT /api/users/:id/role`: [ADMIN] Mengubah peran akun (`ADMIN`, `PENYELENGGARA`, `PESERTA`).
- `DELETE /api/users/:id`: [ADMIN] Menghapus akun pengguna.

## 2. Modul Bank Soal & Jadwal Ujian (FR-02 - Shiva)
- `POST /api/exams`: [PENYELENGGARA, ADMIN] Membuat ujian baru (judul, durasi, jadwal mulai/selesai, acak soal).
- `GET /api/exams`: [PENYELENGGARA, ADMIN] Melihat daftar ujian.
- `GET /api/exams/:id`: Mengambil detail ujian beserta daftar soal.
- `PUT /api/exams/:id`: [PENYELENGGARA, ADMIN] Memperbarui pengaturan ujian.
- `DELETE /api/exams/:id`: [PENYELENGGARA, ADMIN] Menghapus ujian.
- `POST /api/exams/:id/questions`: [PENYELENGGARA] Menambahkan soal pilihan ganda atau esai.
- `POST /api/exams/:id/questions/import`: [PENYELENGGARA] Mengimpor butir soal sekaligus dari file Excel (.xlsx / .xls).
- `PUT /api/questions/:id`: [PENYELENGGARA] Memperbarui data soal.
- `DELETE /api/questions/:id`: [PENYELENGGARA] Menghapus soal.
- `POST /api/questions/:id/media`: [PENYELENGGARA] Mengunggah gambar/audio/video pada soal.
- `POST /api/sessions/:id/cancel`: [T3 Lifecycle] Membatalkan sesi ujian (hanya diperbolehkan dari status `SCHEDULED`).

## 3. Modul Ujian Peserta & Lifecycle Sesi (FR-03 - Raffi)
- `GET /api/my-exams`: [PESERTA] Melihat daftar ujian yang tersedia untuk dikerjakan.
- `POST /api/exams/:id/start`: [PESERTA] Memulai ujian (Guard jadwal + membuat/melanjutkan sesi `IN_PROGRESS`, mengacak soal bila aktif).
- `PUT /api/sessions/:id/answers`: [PESERTA] Autosave berkala jawaban peserta.
  ```json
  {
    "answers": [
      { "questionId": 1, "answer": "A" },
      { "questionId": 2, "answer": "Jawaban esai..." }
    ]
  }
  ```
- `POST /api/sessions/:id/submit`: [PESERTA] Mengirim ujian (menghitung nilai objektif otomatis. Jika ada esai -> `UNDER_REVIEW`, jika tidak ada esai -> `GRADED`).

## 4. Modul Monitoring & Anti-Curang (FR-04 - Deva)
- `POST /api/sessions/:id/violations`: [PESERTA] Mencatat pelanggaran (pindah tab, keluar fullscreen, window blur).
  ```json
  {
    "type": "TAB_LEFT",
    "occurredAt": "2026-11-24T10:15:30Z",
    "notes": "Peserta membuka tab lain"
  }
  ```
- `POST /api/sessions/:id/captures`: [PESERTA] Mengirim tangkapan gambar kamera webcam peserta secara periodik.
- `GET /api/exams/:id/monitor`: [PENYELENGGARA, ADMIN] Melihat dashboard monitoring realtime, status peserta aktif, dan log pelanggaran.
- `Socket.IO Events`:
  - `join:exam`: Penyelenggara/peserta bergabung ke room ujian (`exam_{id}`).
  - `violation:new`: Notifikasi pelanggaran baru secara langsung tanpa refresh.
  - `session:update`: Notifikasi perubahan status sesi (IN_PROGRESS, SUBMITTED, GRADED).

## 5. Modul Penilaian & Rekapitulasi (FR-05 - Agniya)
- `GET /api/sessions/:id/score`: [PENYELENGGARA, ADMIN] Mengambil rincian jawaban peserta untuk koreksi esai.
- `PUT /api/answers/:id/grade`: [PENYELENGGARA, ADMIN] Memberi nilai manual pada soal esai dan menghitung nilai akhir (`GRADED`).
- `GET /api/exams/:id/report`: [PENYELENGGARA, ADMIN] Mengunduh laporan rekapitulasi nilai dan pelanggaran dalam format Excel (CSV).
- `GET /api/my-results`: [PESERTA] Melihat riwayat nilai ujian yang telah dikerjakan.
