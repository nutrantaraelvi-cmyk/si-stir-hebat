# Audit QA & UX Independen — Modul Ajar (`ai/codex-peran-modul`)

Tanggal: 6 Desember 2026 (Asia/Jakarta)
Pemeriksa: Antigravity (`ai/antigravity-qa-modul`, worktree `.worktrees/si-stir-antigravity`)
Target: Branch `ai/codex-peran-modul`, commit `19a696e` (`refactor(learning): pakai useOwnRole pada modul ajar`)

## Verdict
**DITERIMA DENGAN CATATAN** — `ai/codex-peran-modul` (`19a696e`)

Perubahan `TeachingModules.tsx` memakai `useOwnRole` memenuhi kontrak RBAC, pemulihan galat profil, pagination tanpa pembacaan ulang peran, dan penyimpanan tanpa kehilangan peran. Semua pemeriksaan otomatis dan uji lima peran × tiga viewport (`1280`, `390`, `360`) lulus dengan API tiruan, dengan dua catatan non-blokir (P2 catatan cakupan `useOwnRole` lintas-rute, P3 pemisah `·` menggantung di layar sempit).

---

## 1. Bukti otomatis

Catatan lingkungan: mesin lokal menjalankan **Node `v26.13.0`** (`.nvmrc` / CI memakai `24.x`).
Karena worktree tidak memiliki `.env.local`, `build:isolated` dijalankan dengan konfigurasi sintetis CI (`https://school-abc.supabase.co`).

| Pemeriksaan | Hasil nyata | Selisih dengan laporan Codex (`219/219`, `24/24`) |
| --- | --- | --- |
| `node scripts/check-migrations.mjs` | Lulus (`56` berkas, timestamp unik dan naik) | Cocok |
| `node scripts/check-ci.mjs` | Lulus (`5` berkas valid) | Cocok |
| `npm run lint` | Lulus (`eslint . --max-warnings 0`) | Cocok |
| `npm run typecheck` | Lulus (`tsconfig.app.json` + `tsconfig.node.json`) | Cocok |
| `npm test` (paralel bawaan) | Gagal OOM PGlite (`Zone`) pada `database.test.mjs` & `hosted-drift-quarantine.test.mjs`; `smoke-production.test.mjs` gagal `fetch failed` di dalam sandbox | Sesuai catatan Codex bahwa paralelisme proses perlu dibatasi |
| `node --test --test-concurrency=2 tests/*.test.mjs` + `tests/smoke-production.test.mjs` (di luar sandbox) | **219/219 lulus** (`217/219` di sandbox dengan `--test-concurrency=2` + `2/2` `smoke-production.test.mjs` di luar sandbox) | Cocok (`219/219`) |
| `npm run build:isolated` (konfigurasi sintetis) | Lulus (`1890` modul, `37` berkas JS tanpa akun demo) | Cocok |
| Playwright `tests/browser/app.spec.ts -g "teaching module"` (`PLAYWRIGHT_PORT=5471`) | **18/18 lulus** (9 desktop + 9 ponsel, API tiruan) | Cocok |
| Playwright `tests/browser/audit-responsive.spec.ts -g "/modul-ajar\|navigation targets"` (`PLAYWRIGHT_PORT=5471`) | **6/6 lulus** (3 desktop + 3 ponsel, API tiruan) | Cocok (total **24/24**) |

---

## 2. Bukti browser (dev server port `5470`, API tiruan, data sintetis `Data Contoh`)

Simulasi lokal dengan API tiruan/demo (`http://127.0.0.1:5470`). **Bukan UAT akun sekolah.**

### Matriks lima peran (+ akun `pending`) × tiga viewport (`1280`, `390`, `360` px)

| Peran | Viewport | Menu | URL langsung | Query `teaching_modules` saat ditolak | Overflow | Target < 44 px | Hasil |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Administrator | `1280`, `390`, `360` | Tampil & berfungsi (buka daftar baca-saja) | Terbuka (tanpa tombol `Buat modul` / kontrol tinjau) | — (`1` query baca) | `0` | `0` | Lulus |
| Kepala sekolah | `1280`, `390`, `360` | Tampil & berfungsi | Terbuka (kontrol tinjau `Catatan pemeriksaan`, `Kembalikan untuk revisi`, `Setujui modul` tampil) | — (`1` query baca) | `0` | `0` | Lulus |
| Guru | `1280`, `390`, `360` | Tampil & berfungsi | Terbuka (`Buat modul`, editor form `overflow: 0` di `360`) | — (`1` query baca) | `0` | `0` | Lulus |
| Murid | `1280`, `390`, `360` | Tidak tampil | Ditolak (`Halaman ini tersedia untuk guru dan staf sekolah yang berwenang.`) | `0` | `0` | `0` | Lulus |
| Orang tua/wali | `1280`, `390`, `360` | Tidak tampil | Ditolak (`Halaman ini tersedia untuk guru dan staf sekolah yang berwenang.`) | `0` | `0` | `0` | Lulus |
| Akun `pending` | `1280`, `390`, `360` | Tidak tampil | Ditolak (`Halaman ini tersedia untuk guru dan staf sekolah yang berwenang.`) | `0` | `0` | `0` | Lulus |

### Pemeriksaan jaringan, daur hidup, galat, dan aksesibilitas

- **Pagination (`Berikutnya` / `Sebelumnya`):** jumlah permintaan `profiles?select=role` tetap `3` → `3` → `3` (tidak memicu refetch peran).
- **Navigasi lintas-rute (`/modul-ajar → /pengumuman → /modul-ajar` & Back/Forward):** meninggalkan `/modul-ajar` membongkar komponen `TeachingModules`; kembali ke `/modul-ajar` memicu `1` permintaan `profiles?select=role` baru (`4` → `5`; Back/Forward `5` → `7`) karena `useOwnRole` bersifat state per komponen (lihat Temuan `M-01`).
- **Muat ulang (`reload`) & coba lagi (`Coba lagi`):** `reload()` memeriksa peran kembali (`7` → `10`). Saat `profiles?select=role` gagal (HTTP `400`), tampil `Modul gagal dimuat.` (`role="alert"`) + tombol `Coba lagi` dengan `0` query ke `teaching_modules`. Saat `Coba lagi` diklik dan jaringan `teaching_modules` gagal/abort, tetap menampilkan `Modul gagal dimuat.` + `Coba lagi`; klik ulang setelah pulih memuat daftar / state kosong (`Belum ada modul.`).
- **Simpan modul (Guru):** `Simpan modul` menampilkan `Modul ajar tersimpan.` (`role="status"`), memperbarui daftar dengan item baru (`Data Contoh Modul Baru`), mempertahankan tombol `Buat modul` (peran tidak hilang), dan memicu `reload()` yang memeriksa peran (`3` → `4`).
- **Aksesibilitas & desain:**
  - *Skip link* (`Langsung ke isi halaman`) memindahkan fokus ke `#main-content`.
  - Drawer ponsel *Lainnya*: `aria-expanded` berubah `"false"` → `"true"`, tombol `Escape` menutup `<dialog>` (`closedCount: 0`), mengembalikan `aria-expanded="false"`, dan mengembalikan fokus ke tombol `Lainnya`.
  - Keempat input formulir (`Penugasan`, `Judul`, `Tujuan pembelajaran`, `Kegiatan pembelajaran`) seluruhnya berlabel (`unlabeled: []`).
  - `TeachingModules.css` hanya memakai token `tokens.css` (tanpa hex baru). Teks antarmuka seluruhnya berbahasa Indonesia.

---

## 3. Temuan

| ID | Prioritas | Halaman / Peran / Viewport | Langkah reproduksi | Harapan vs kenyataan | Diserahkan ke |
| --- | --- | --- | --- | --- | --- |
| `M-01` | **P2** | `/modul-ajar` · Guru/Staf · semua viewport | 1. Buka `/modul-ajar` dan catat jumlah permintaan `profiles?select=role`.<br>2. Klik menu `/pengumuman` lalu kembali ke `/modul-ajar` (atau pakai Back/Forward). | Harapan (bila lintas-rute dianggap satu sesi halaman): tidak ada permintaan profil tambahan.<br>Kenyataan: pagination tidak memicu permintaan tambahan (`3` tetap `3`), tetapi kembali dari rute lain memicu `1` permintaan `profiles?select=role` baru (`4` → `5`) karena `TeachingModules` di-mount ulang dan `useOwnRole` tidak berbagi cache lintas rute. | Codex / Claude Code (catatan arsitektur `useOwnRole`) |
| `M-02` | **P3** | `/modul-ajar` · Administrator/Kepala sekolah/Guru · `360 px` & `390 px` | 1. Buka `/modul-ajar` pada lebar `360 px`.<br>2. Amati item daftar modul dengan judul panjang (`Data Contoh Modul IPAS Kelas 4`). | Harapan: pemisah `·` antara tombol judul dan status tidak terputus menggantung.<br>Kenyataan: `{' · '}` berada di luar `<button className="text-button">` sehingga muncul titik tunggal menggantung di akhir baris pertama atau awal baris kedua. | Codex (`si_stir_aplikasi`) |

---

## 4. Batas verifikasi

- Pemeriksaan berjalan di **Node `v26.13.0`** (bukan Node `24.x` seperti `.nvmrc` dan CI).
- Seluruh pengujian browser memakai server Vite lokal (`127.0.0.1:5470` / `5471`) dan API tiruan/data sintetis `Data Contoh`; **bukan UAT akun sekolah** dan tidak menguji RLS/Auth Supabase staging/produksi.
