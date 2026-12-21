# Sistem CBT • TKA (Supabase + GitHub + Vercel)

Aplikasi ujian berbasis komputer untuk sekolah — peran **Admin**, **Guru Kelas 1–6**, **Siswa**; 6 tipe soal; penilaian otomatis di server.

## Struktur proyek
```
cbt-tka/
├─ public/                 ← frontend statis (HTML + JS modul)
│  ├─ index.html
│  └─ js/ core.js · staff.js · staff2.js · student.js · main.js   (config.js dibuat otomatis saat build)
├─ api/admin-users.js      ← backend (Vercel Serverless): buat akun, GANTI PASSWORD, hapus, impor massal
├─ supabase/schema.sql     ← tabel, keamanan RLS, fungsi penilaian otomatis
├─ scripts/                ← build-config.mjs, seed-admin.mjs
├─ vercel.json · package.json · .env.example · .gitignore
```

## Fitur yang diperbaiki / ditambah
| Permintaan | Hasil |
|---|---|
| Hapus akses demo cepat & teks "mendukung 3 peran" | Halaman login bersih, tanpa akun demo |
| Admin ganti password siswa | Menu **Siswa** → tombol **Sandi** (admin: semua; guru: siswa kelasnya). Juga untuk akun guru oleh admin |
| Klik ruang → peserta | Menu **Ruang** → klik kartu → daftar peserta, status ujian, tambah/keluarkan peserta (admin) |
| Jadwal ujian + waktu | Menu **Ujian** → Buat/Edit: tanggal & jam mulai/selesai, durasi, ruang, token, pilih soal |
| Monitoring: login / mengerjakan / selesai + soal terjawab | Menu **Monitoring Live** → Lihat: status tiap peserta, progres, klik **Lihat soal** untuk nomor terjawab / belum / ragu |
| Unduh hasil per kelas / jenis ujian | Menu **Hasil & Laporan** → filter kelas, mapel, ujian → **CSV / Excel / Cetak PDF** |

---
# LANGKAH DEPLOY

## 1. Siapkan Supabase
1. Buka https://supabase.com → **New project** (catat password database, pilih region terdekat, mis. Singapore).
2. Menu **SQL Editor → New query** → tempel seluruh isi `supabase/schema.sql` → **Run**. Harus sukses tanpa error.
3. **Authentication → Providers → Email**: matikan **"Confirm email"** (opsional, akun dibuat admin & sudah terkonfirmasi).
4. **Authentication → Sign In / Providers** (atau *Settings*): matikan **"Allow new users to sign up"** — penting agar orang luar tidak bisa mendaftar sendiri.
5. **Project Settings → API**, catat: `Project URL`, `anon public key`, dan `service_role key` (**rahasia!**).

## 2. Jalankan di komputer (opsional, untuk uji coba)
```bash
cp .env.example .env        # isi SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, dan data admin
npm install
npm run seed:admin          # membuat akun admin pertama
npm i -g vercel && npm run dev   # buka http://localhost:3000
```
> Perlu Node.js 20+. Domain email internal default `cbt-tka.id` (hanya identitas teknis; siswa login dengan **username**).

## 3. Upload ke GitHub
```bash
git init && git add . && git commit -m "CBT TKA"
git branch -M main
git remote add origin https://github.com/USERNAME/cbt-tka.git
git push -u origin main
```
Pastikan `.env` **tidak** ikut ter-commit (sudah ada di `.gitignore`).

## 4. Deploy ke Vercel
1. https://vercel.com → **Add New → Project** → import repo GitHub `cbt-tka`.
2. Framework Preset: **Other**. Biarkan Build/Output default (sudah diatur di `vercel.json`).
3. **Environment Variables** (centang Production, Preview, Development):
   | Nama | Nilai |
   |---|---|
   | `SUPABASE_URL` | Project URL |
   | `SUPABASE_ANON_KEY` | anon public key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role key (rahasia) |
   | `EMAIL_DOMAIN` | `cbt-tka.id` (atau domain sekolah) |
4. Klik **Deploy**. Setiap `git push` berikutnya otomatis ter-deploy.

## 5. Buat admin pertama & mulai pakai
Jalankan `npm run seed:admin` **dari komputer** (langkah 2) satu kali — admin masuk ke project Supabase yang sama. Lalu buka URL Vercel dan login.
Urutan setup di aplikasi: **Pengaturan** → **Guru** (1 per kelas) → **Siswa** (tambah / impor CSV) → **Ruang** (tambah & atur peserta) → guru membuat **Mapel** & **Bank Soal** → **Ujian** (jadwal) → **Monitoring**.

## Troubleshooting
- *Layar "Gagal memuat aplikasi"*: `public/js/config.js` belum ada → jalankan `npm run build` / pastikan env var Vercel terisi lalu **Redeploy**.
- *Gagal membuat akun / "email invalid"*: set `EMAIL_DOMAIN` ke domain nyata (mis. domain sekolah) di Vercel & `.env`, lalu redeploy.
- *Siswa tidak bisa mulai ujian*: cek jadwal (mulai–selesai), status **Aktif**, token, dan peserta ruang (jika ruang berisi peserta, hanya mereka yang boleh).
- *Error "permission denied"/data kosong*: pastikan seluruh `schema.sql` sudah dijalankan tanpa error.

## Catatan keamanan
- Kunci jawaban & token ada di tabel terpisah yang **tidak dapat dibaca siswa**; nilai dihitung oleh fungsi database (siswa tidak bisa mengubah nilai).
- `SUPABASE_SERVICE_ROLE_KEY` hanya dipakai di `api/` (server). Jangan pernah dimasukkan ke kode frontend / GitHub.
- Jawaban siswa tersimpan otomatis di server tiap perubahan; bila browser tertutup, siswa dapat melanjutkan dengan waktu yang tetap berjalan.
- Waktu pengerjaan = yang lebih dulu antara **durasi** atau **waktu selesai ujian**.
- Nilai akhir dihitung skala 0–100 = (skor otomatis + skor esai) ÷ total bobot × 100.


---
# UPDATE v2 — Foto soal, tampilan HP, mode ketat

Cara memasang pada aplikasi yang sudah berjalan:
1. **Supabase → SQL Editor → New query**: tempel seluruh isi `supabase/update_v2.sql` → **Run** (hasil harus *Success*).
2. Timpa file proyek di komputer dengan versi baru (folder `public`, `supabase`, `README.md`).
3. **GitHub Desktop**: isi Summary `Update v2` → **Commit to main** → **Push origin**.
4. Vercel otomatis men-deploy (1–2 menit). Buka aplikasi lalu tekan Ctrl + F5.

Fitur baru:
- **Foto soal**: Bank Soal → Buat Soal → pilih foto (otomatis dikecilkan). Soal lama bisa ditambah/diganti foto lewat tombol **+ Foto**. Foto tampil di layar siswa dan dapat di-zoom.
- **Responsif HP**: tabel otomatis menjadi kartu, formulir/modal layar penuh di HP, tombol navigasi soal menempel di bawah layar.
- **Mode ketat** (opsi pada form Ujian, aktif secara bawaan): selama ujian, berpindah tab/aplikasi, keluar layar penuh, atau menutup/memuat ulang halaman = pelanggaran → ujian **terkunci**, waktu pengerjaan berhenti. Guru membuka **Monitoring Live** → pilih **Setujui lanjut** (token baru sekali pakai untuk siswa) atau **Suruh ulang** (pengerjaan dihapus, siswa mulai dari awal).

Catatan: web tidak dapat memblokir tab lain secara fisik; sistem mendeteksi lalu mengunci. Foto soal disimpan pada bucket publik dengan nama acak (tidak bisa ditebak) — jangan gunakan untuk materi yang harus benar-benar rahasia.


---
# UPDATE v3 — Impor soal dari Word, nama aplikasi & logo sekolah

Cara memasang:
1. **Supabase → SQL Editor**: jalankan `supabase/update_v3.sql` (pastikan `update_v2.sql` sudah pernah dijalankan). Hasil harus *Success*.
2. Timpa file proyek dengan versi baru, lalu **Commit** + **Push origin** di GitHub Desktop. Vercel men-deploy otomatis.
3. Muat ulang aplikasi dengan Ctrl + F5.

Fitur baru:
- **Bank Soal → Impor dari Word**: baca file `.docx` (atau teks tempel). Jenis soal dikenali otomatis dari judul bagian dan struktur soal (PG, PG Kompleks, Benar-Salah, Isian Singkat, Uraian/Esai, Menjodohkan). Kelas dan mata pelajaran diambil dari tabel kop dokumen. Gambar pada soal ikut diimpor. Ada **pratinjau**, pengubah jenis soal, dan kolom **Tempel kunci jawaban** (format `1. B`, `21. A,C`, `26. Salah`).
- **Edit soal & kunci**: tombol **Edit** pada kartu soal (teks, bobot, pilihan, kunci).
- **Isian singkat**: beberapa jawaban benar dipisahkan tanda `|`, contoh `perangkat keras|hardware`.
- **Pengaturan**: nama sekolah otomatis menjadi nama aplikasi (`CBT <Nama Sekolah>`) di login, header, judul tab; **logo sekolah** dapat diunggah (tampil di login, header, dan ikon tab).


---
# UPDATE v4 — Kartu peserta, ukuran tulisan, kotak centang PG Kompleks, peringatan 2x

Cara memasang:
1. **Supabase → SQL Editor**: jalankan `supabase/update_v4.sql` (prasyarat: v2 dan v3 sudah dijalankan).
2. Timpa file proyek, **termasuk folder `api` dan file `vercel.json`** (berubah pada versi ini), lalu Commit + Push / unggah ke GitHub.
3. Vercel men-deploy otomatis. Tekan Ctrl + F5.

Fitur baru:
- **Menu Kartu Peserta**: pilih ujian + siswa → kartu (8 per halaman A4) berisi judul ujian, identitas, username, dan kata sandi acak. Tombol: Cetak/Simpan PDF, Unduh file .html, Unduh daftar akun .csv. Mode "buat kata sandi baru" mengganti kata sandi lama siswa.
- **Ukuran tulisan ujian**: tombol A− / A+ di header ujian siswa (85%–175%), tersimpan di perangkat siswa.
- **PG Kompleks** tampil dengan kotak centang persegi; **PG** dengan tombol bulat.
- **Mode ketat**: pelanggaran ke-1 dan ke-2 = peringatan kecurangan (narasi layar penuh); pelanggaran ke-3 = ujian terkunci, perlu persetujuan guru (token baru) atau ulang. Setelah guru menyetujui, hitungan peringatan dimulai dari awal.

---
# Versi 4.1 — pengaman pembaruan
- Footer aplikasi menampilkan versi (`v4.1`). Bila file `index.html` dan skrip tidak sinkron, muncul banner merah berisi petunjuk.
- Layar putih otomatis dipulihkan dan pesan kesalahan ditampilkan, bukan halaman kosong.
- Pesan "Aksi tidak dikenal" berarti folder `api` di GitHub/Vercel masih versi lama: unggah ulang `api/admin-users.js` dan `vercel.json`.
- Cek cepat SQL v4: `select column_name from information_schema.columns where table_name='exam_attempts' and column_name='warn_count';` harus menghasilkan 1 baris.
