# SMK Muhammadiyah 8 Medan — Website Sekolah & Mapan Learning Ecosystem

Aplikasi web resmi **SMK Pusat Keunggulan SMK Muhammadiyah 8 Medan (MAPAN)**. Frontend React ini menyatukan tiga lapis kebutuhan sekolah:

1. **Website publik** — profil sekolah, program keahlian, fasilitas, galeri, direktori guru, dan informasi PPDB.
2. **Mapan Learning Ecosystem (LMS)** — portal siswa dan guru untuk jadwal, materi, tugas, presensi, dan ujian CBT.
3. **CMS Admin** — konten website dan data akademik dikelola dari satu dashboard.

Seluruh data diambil dari **SMKM 8 Medan API** (Laravel 13 + Sanctum) melalui `src/lib/api.js`. Frontend tidak mengakses database, Supabase Data API, atau service key secara langsung.

| Informasi | Detail |
| :--- | :--- |
| **Sekolah** | SMK Muhammadiyah 8 Medan — Jl. Gedung Arca No. 52, Medan Kota |
| **Akreditasi** | A (BAN-SM) · NPSN 10210871 |
| **Program Keahlian** | TKJ · DKV · AKL · TSM |
| **Peran pengguna** | `admin` · `guru` · `siswa` |
| **Frontend** | https://smkmapan.vercel.app |
| **API produksi** | https://smkm8medan-api-production.up.railway.app |

---

## Fitur Utama

### Website publik (`/`)

- Hero, profil, visi/misi, program keahlian, fasilitas, galeri, ekstrakurikuler, direktori guru, dan kontak.
- Modal PPDB dengan empat kartu jurusan dan tautan WhatsApp.
- Nama dan foto kepala sekolah mengikuti guru yang ditandai **Kepala Sekolah**
  di tab Data Guru, bukan input teks terpisah di CMS.
- Modal video profil, tema terang/gelap, dan navigasi responsif.
- Halaman **404 kustom** untuk route yang tidak dikenal, dengan CTA kembali ke beranda atau portal.

### Portal siswa (`/lms/dashboard`)

- Ringkasan tugas, daftar mata pelajaran, materi, presensi, dan jadwal.
- Pengumpulan tugas berupa PDF/dokumen melalui API.
- CBT: kode ujian, timer, autosave, resume, peringatan pindah tab, dan hasil ujian.

### Portal guru (`/guru/dashboard`)

- Presensi kelas, materi, tugas, penilaian, dan umpan balik.
- Bank soal, pembuatan ujian, kode ujian, dan rekap nilai.

### Admin & CMS (`/admin/dashboard`, `/admin/cms`)

- Ringkasan KPI dan 19 modul CMS: konten landing, jurusan, fasilitas, eskul, guru, galeri, siswa, kelas, jadwal, mapel, presensi, ujian, pesan, dan akun.
- Tambah/edit siswa sekaligus membuat akun LMS, reset sandi, filter role, pencarian akun, dan perubahan role.
- `/admin/cms` tampil sebagai halaman penuh (bukan modal) agar sidebar dan panel tidak bertumpuk.

---

## Teknologi

| Kategori | Teknologi |
| :--- | :--- |
| UI | React 19, React Router 7 |
| Build | Vite 8 (Rolldown), Tailwind CSS 4 |
| Ikon & animasi | `lucide-react`, `framer-motion`, `motion`, `gsap`, `three`, Rive |
| Grafik & ekspor | `recharts`, `jspdf`, `jspdf-autotable`, `xlsx` |
| Linter | `oxlint` |
| API | Laravel 13, PHP 8.4, Sanctum bearer token |
| Database produksi | PostgreSQL (Supabase, hanya diakses server Laravel) |
| Penyimpanan | Laravel Storage: media publik dan berkas tugas privat |

---

## Struktur Folder

```text
src/
├── landing/                 # Website publik (CSS murni per section)
├── pages/                   # Login, DashboardAdmin/Guru/Siswa, NotFound
├── components/
│   ├── ui/                  # AppModal, skeleton, dialog konfirmasi
│   ├── siswa/               # ExamRunner, materi, presensi, submission
│   ├── guru/                # Bank soal, kode ujian, penilaian, rekap
│   └── AdminCMSDashboard.jsx + Admin*.jsx
├── context/                 # ContentContext, ThemeContext
├── hooks/                   # useAuth, useSessionGuard, useExamLiveEvents
├── lib/                     # api.js, examSession, sessionGuard, uploadImage
├── styles/                  # portal-shell.css, dashboard.css
└── App.jsx / main.jsx
```

**Pola penting:**

- `src/lib/api.js` adalah satu-satunya client REST; token disimpan di `localStorage` (`mapan.auth.token`) dan dikirim sebagai Bearer.
- `ContentContext` memuat konten CMS; data akademik diambil per dashboard melalui API.
- `portal-shell.css` adalah lapisan tema dashboard dan banyak memakai `!important`.
- Modal memakai `AppModal` yang diportal ke `document.body`; fokus, Escape, dan scroll lock ditangani `useModalA11y`.

---

## Routing & Hak Akses

| Route | Komponen | Guard |
| :--- | :--- | :--- |
| `/` | `LandingPage` | publik |
| `/login` | `LoginPortal` (siswa & guru) | publik |
| `/admin/login` | `LoginAdmin` | publik |
| `/lms/dashboard` | `DashboardSiswa` | `RequireRole role="siswa"` |
| `/guru/dashboard` | `DashboardGuru` | `RequireRole role="guru"` |
| `/admin/dashboard` | `DashboardAdmin` | `RequireRole role="admin"` |
| `/admin/cms` | `AdminCMSDashboard` full-page | `RequireRole role="admin"` |
| `*` | `NotFound` (404 kustom) | publik |

Alias lama `/elearning`, `/lms`, `/lms/login`, `/login/guru`, `/login/siswa`, dan `/admin` dialihkan ke route yang berlaku. Guard klien hanya untuk navigasi; otorisasi sebenarnya tetap dilakukan API.

### Autentikasi dan sesi

- Login mengirim identifier (username/NISN/email) dan kata sandi ke `POST /auth/login`.
- Respons berisi token, data pengguna, dan sesi perangkat. Frontend menyimpan token, device id, dan session id.
- `useSessionGuard` mengirim heartbeat ke API. Sesi tanpa aktivitas lebih dari lima menit kedaluwarsa.
- Satu akun hanya aktif di satu perangkat; login perangkat kedua menghasilkan `409 SESSION_CONFLICT`.
- `SessionResume` melanjutkan sesi aktif ke dashboard setelah refresh; token yang dicabut diarahkan kembali ke login.
- Logout memanggil API dan menghapus token lokal; token lama langsung tidak berlaku.

---

## Menjalankan Proyek

**Prasyarat:** Node.js 20+ (dikembangkan di Node 24), npm, PHP 8.4, Composer.

### 1. Backend

```bash
cd ../smkm8medan-api
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate --seed
php -d opcache.enable_cli=1 artisan serve --host=127.0.0.1 --port=8003
```

Konfigurasi database, Supabase pooler, dan seeder dijelaskan di [`../smkm8medan-api/README.md`](../smkm8medan-api/README.md). Jangan menjalankan `migrate:fresh` pada database produksi.

### 2. Frontend

```bash
npm ci
# buat .env.local
# VITE_API_URL=http://127.0.0.1:8003
npm run dev
```

Buka `http://localhost:5173`. Jika `VITE_API_URL` tidak diisi, frontend memakai API produksi Railway.

| Variabel | Wajib | Keterangan |
| :--- | :--- | :--- |
| `VITE_API_URL` | tidak | Origin API tanpa `/api/v1`, mis. `http://127.0.0.1:8003` |

### 3. Pemeriksaan

```bash
npx oxlint src
npm run build
```

---

## Akun Demo

Akun development dari seeder backend (password `password`, kecuali disebut lain):

| Peran | Kredensial | Halaman |
| :--- | :--- | :--- |
| Admin | `admin` / `password` | `/admin/login` |
| Guru | `guru1` / `password` | `/login` |
| Siswa | NISN `2026000001` / `password` | `/login` |
| Kepala sekolah | `kepsek` / `password` | `/login` |

Ganti seluruh kata sandi dan hapus akun contoh sebelum produksi.

---

## Unggah Berkas

- Foto CMS (JPG/PNG/WEBP, maks. 5 MB) dikirim ke `POST /admin/uploads/{context}` melalui `uploadImage`.
- Materi guru dan tugas siswa berupa PDF/dokumen divalidasi API; ekstensi berbahaya seperti `.exe` ditolak.
- Batas unggah aplikasi 25 MB. Image produksi menulis `zz-uploads.ini` agar `upload_max_filesize`/`post_max_size` cukup (32 MB/34 MB).
- Berkas tugas disimpan privat dan diakses melalui signed URL; materi memakai disk publik.

---

## Deploy

`vercel.json` mengatur build Vite, output `dist/`, SPA rewrite ke `index.html`, dan header `X-Robots-Tag` untuk area admin.

1. Set `VITE_API_URL` di environment Vercel ke origin API Railway.
2. Push ke `main`; Vercel membangun otomatis.
3. Pastikan API Railway aktif dan variabel `FRONTEND_URL`/CORS mengizinkan domain Vercel.

Route tak dikenal tetap dilayani SPA dan menampilkan halaman 404 kustom dengan `noindex, follow`. Karena fallback SPA, status HTTP-nya 200; halaman tetap tidak diindeks.

---

## Pengujian Blackbox

Laporan lengkap ada di [`blackbox-testing-smkmapan.html`](./blackbox-testing-smkmapan.html) dan [`blackbox-testing-smkmapan.docx`](./blackbox-testing-smkmapan.docx): **89 skenario, 89 lulus**. Seluruh temuan pengujian telah diperbaiki dan diuji ulang; laporan disusun mengikuti format dokumen hasil pengujian black box.

Cakupan: halaman publik, autentikasi/sesi, CMS admin, portal guru, portal siswa/CBT, serta API dan keamanan pada viewport 360/768/1280/1440 px.

---

## Batasan

1. Guard role di frontend bukan pengganti otorisasi API; setiap endpoint tetap memeriksa peran dan kepemilikan data.
2. Chunk utama cukup besar karena `xlsx`, `three`, dan `jspdf`; kandidat optimasi adalah dynamic import modul ekspor.
3. Fallback SPA membuat route tak dikenal merespons 200. Halaman 404 kustom tetap tampil dan diberi `noindex`.
4. Pengujian beban, pembayaran, pengiriman WhatsApp/email eksternal, dan pemulihan bencana belum menjadi cakupan.
5. Dokumentasi kontrak API, Postman, dan OpenAPI ada di [`../smkm8medan-api/docs/`](../smkm8medan-api/docs/).

---

Dikembangkan untuk **SMK Muhammadiyah 8 Medan (MAPAN)** — SMK Pusat Keunggulan, Medan, Sumatera Utara.