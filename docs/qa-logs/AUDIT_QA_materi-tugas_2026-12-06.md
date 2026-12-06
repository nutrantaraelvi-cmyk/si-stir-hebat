# Audit QA & UX Independen — Materi dan Tugas Kelas (`ai/codex-peran-materi`)

Tanggal: 6 Desember 2026 (Asia/Jakarta)
Pemeriksa: Antigravity (`ai/antigravity-qa-materi`, worktree `.worktrees/si-stir-antigravity`)
Target: Branch `ai/codex-peran-materi`, commit `4a00228` (`refactor(learning): pakai useOwnRole pada materi dan tugas`)

## Verdict
**DITERIMA DENGAN CATATAN** — `ai/codex-peran-materi` (`4a00228`)

Perubahan `ClassMaterials.tsx` memakai `useOwnRole` pada `/materi` dan `/tugas` memenuhi kontrak `canReadLearningData` / `isTeacher`, pemulihan galat profil, pagination tanpa pembacaan ulang peran, penyimpanan draf tanpa kehilangan peran, serta layout ponsel tanpa overflow. Semua pemeriksaan otomatis (`210/210` unit/DB, `42/42` Playwright) dan uji lima peran + `pending` × tiga viewport (`1280`, `390`, `360`) lulus dengan API tiruan, dengan satu catatan arsitektur P2 (lintas-rute memicu refetch peran saat komponen di-mount ulang).

---

## 1. Bukti otomatis

Catatan lingkungan: mesin lokal menjalankan **Node `v26.13.0`** (`.nvmrc` / CI memakai `24.x`).
Karena worktree tidak memiliki `.env.local`, `build:isolated` dijalankan dengan konfigurasi sintetis CI (`https://school-abc.supabase.co`).

| Pemeriksaan | Hasil nyata | Selisih dengan laporan Codex (`210/210`, `42/42`) |
| --- | --- | --- |
| `node scripts/check-migrations.mjs` | Lulus (`55` berkas, timestamp unik dan naik) | Cocok |
| `node scripts/check-ci.mjs` | Lulus (`5` berkas valid) | Cocok |
| `npm run lint` | Lulus (`eslint . --max-warnings 0`) | Cocok |
| `npm run typecheck` | Lulus (`tsconfig.app.json` + `tsconfig.node.json`) | Cocok |
| `node --test --test-concurrency=2 tests/*.test.mjs` + `tests/smoke-production.test.mjs` (di luar sandbox) | **210/210 lulus** (`208/210` di sandbox dengan `--test-concurrency=2` + `2/2` `smoke-production.test.mjs` di luar sandbox) | Cocok (`210/210`) |
| `npm run build:isolated` (konfigurasi sintetis) | Lulus (`1889` modul, `37` berkas JS tanpa akun demo) | Cocok |
| Playwright `tests/browser/app.spec.ts -g "material\|task\|child feedback"` (`PLAYWRIGHT_PORT=5471`) | **30/30 lulus** (15 desktop + 15 ponsel, API tiruan) | Cocok |
| Playwright `tests/browser/audit-responsive.spec.ts -g "/materi\|/tugas"` (`PLAYWRIGHT_PORT=5471`) | **12/12 lulus** (6 desktop + 6 ponsel, API tiruan) | Cocok (total **42/42**) |

---

## 2. Bukti browser (dev server port `5470`, API tiruan, data sintetis `Data Contoh`)

Simulasi lokal dengan API tiruan/demo (`http://127.0.0.1:5470`). **Bukan UAT akun sekolah.**

### Matriks lima peran (+ akun `pending`) × tiga viewport (`1280`, `390`, `360` px)

| Peran | Viewport | Menu `Materi Kelas` / `Tugas Kelas` | URL langsung `/materi` & `/tugas` | Query `class_materials` saat ditolak | Overflow (`materi`/`tugas`) | Target < 44 px | Hasil |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Administrator | `1280`, `390`, `360` | Disembunyikan sesuai `canReadLearning` | Terbuka baca-saja (tanpa tombol `Buat materi`/`Buat tugas`) | — (`2` query baca) | `0` / `0` | `0` | Lulus |
| Kepala sekolah | `1280`, `390`, `360` | Disembunyikan sesuai `canReadLearning` | Terbuka baca-saja (tanpa tombol tulis) | — (`2` query baca) | `0` / `0` | `0` | Lulus |
| Guru | `1280`, `390`, `360` | Tampil | Terbuka (`Buat materi`/`Buat tugas`, editor tugas di `360 px` `overflow: 0`) | — (`2` query baca) | `0` / `0` | `0` | Lulus |
| Murid | `1280`, `390`, `360` | Tampil | Terbuka baca terbit tanpa tombol tulis | — (`2` query baca) | `0` / `0` | `0` | Lulus |
| Orang tua/wali | `1280`, `390`, `360` | Tampil | Terbuka baca terbit + `Lihat umpan balik anak` pada `/tugas` | — (`2` query baca) | `0` / `0` | `0` | Lulus |
| Akun `pending` | `1280`, `390`, `360` | Tidak tampil | Ditolak (`Akun ini belum memiliki akses ke materi/tugas kelas.`) | `0` | `0` / `0` | `0` | Lulus |

### Pemeriksaan jaringan, daur hidup, galat, dan desain

- **Pagination (`/materi` Berikutnya):** jumlah permintaan `profiles?select=role` tetap `3` → `3` (tidak memicu refetch peran).
- **Navigasi lintas-rute (`/materi → /tugas → /materi`):** berpindah dari `/materi` ke `/tugas` dan kembali ke `/materi` memicu `1` permintaan `profiles?select=role` baru per mount (`3` → `4` → `5`) karena `useOwnRole` bersifat state per komponen (Temuan `MT-01`).
- **Simpan draf tugas (Guru):** `Simpan draf` menampilkan `Draf tugas tersimpan.`, memperbarui daftar dengan `Data Contoh Tugas Baru`, dan mempertahankan tombol `Buat tugas` (`createBtnStillVisible: true`).
- **Galat profil & coba lagi:** saat `profiles?select=role` gagal (HTTP `400`), tampil `Materi Kelas gagal dimuat.` (`role="alert"`) + `Coba lagi` dengan `0` query `class_materials`; setelah klik `Coba lagi`, peran diperiksa ulang dan daftar pulih.
- **Desain:** `ClassMaterials.css` hanya memakai token `tokens.css` (tanpa hex baru). Teks antarmuka seluruhnya berbahasa Indonesia.

---

## 3. Temuan

| ID | Prioritas | Halaman / Peran / Viewport | Langkah reproduksi | Harapan vs kenyataan | Diserahkan ke |
| --- | --- | --- | --- | --- | --- |
| `MT-01` | **P2** | `/materi` & `/tugas` · semua peran · semua viewport | 1. Buka `/materi` lalu catat permintaan `profiles?select=role`.<br>2. Pindah ke `/tugas` lalu kembali ke `/materi`. | Harapan (bila lintas-rute dianggap satu sesi): tidak ada permintaan profil tambahan.<br>Kenyataan: pagination dalam satu halaman tidak memicu permintaan tambahan (`3` tetap `3`), tetapi pindah rute `/materi → /tugas → /materi` memicu `1` permintaan `profiles?select=role` baru per perpindahan (`3` → `4` → `5`) karena komponen di-mount ulang dan `useOwnRole` belum berbagi cache. | Codex / Claude Code (catatan arsitektur `useOwnRole`) |

---

## 4. Batas verifikasi

- Pemeriksaan berjalan di **Node `v26.13.0`** (bukan Node `24.x` seperti `.nvmrc` dan CI).
- Seluruh pengujian browser memakai server Vite lokal (`127.0.0.1:5470` / `5471`) dan API tiruan/data sintetis `Data Contoh`; **bukan UAT akun sekolah** dan tidak menguji RLS/Storage/Auth Supabase staging/produksi.
