# Arsitektur CI/CD SI STIR HEBAT (rancangan)

Rancangan 5 Desember 2026. Status: **tahap 1–5 diterapkan di repo pada 5 Desember 2026.** Bagian hosted (Preview, rilis, drift, smoke) aktif setelah pemilik mengisi environment dan secret. Cara pakai dan daftar penyiapan ada di [CI_RUNBOOK.md](CI_RUNBOOK.md). Semua langkah ke hosted (migration, produksi) tetap memerlukan persetujuan pemilik sesuai [DECISIONS.md](DECISIONS.md).

## 1. Titik awal dan celah

Sebelum perubahan ini hanya ada satu workflow, `verify.yml`: job `verify` (lint, typecheck, unit, PGlite, build, Playwright) lalu `deploy-preview` ke Vercel Preview pada push ke `main`. Fondasinya sudah baik: `npm ci`, Node 24 terkunci, `permissions: contents: read`, audit bundle demo, header keamanan di `vercel.json`, dan skrip smoke ([smoke-production.mjs](../scripts/smoke-production.mjs)).

| # | Celah | Risiko |
| --- | --- | --- |
| G1 | Migration hanya diuji di PGlite, tidak di Postgres/Supabase sungguhan. `supabase/tests/profiles.sql` tidak pernah dijalankan CI. | RLS, trigger `auth.users`, atau ekstensi lolos CI lalu gagal di hosted. |
| G2 | Tidak ada pemindaian keamanan: secret, dependensi, SAST. Repo **publik**. | Kebocoran kunci atau dependensi rentan tidak terdeteksi. |
| G3 | Penerapan migration dan produksi sepenuhnya manual dari laptop. | Urutan salah (frontend mendahului skema), tanpa jejak audit, tanpa smoke otomatis. |
| G4 | Tidak ada deteksi drift skema hosted vs repo. | Perubahan lewat dashboard Supabase tidak terlihat sampai rusak. |
| G5 | `verify` berjalan dua kali (push + pull_request) dan serial dalam satu job. | Umpan balik lambat; menit Actions terbuang. |
| G6 | Action dipasang per tag (`@v4`), bukan SHA; tidak ada Dependabot. | Rantai pasok Actions/npm tidak terkunci. |
| G7 | Tidak ada pemantauan pasca-rilis atau prosedur rollback otomatis. | Produksi rusak diketahui dari laporan guru. |
| G8 | [check-ci.mjs](../scripts/check-ci.mjs) mewajibkan **setiap** file workflow memuat `npm run check`, Playwright, dll. | Menambah workflow lain (keamanan, deploy) membuat `npm run check` gagal. Harus diubah lebih dulu. |

## 2. Prinsip

1. **Satu SHA, satu jalur.** Yang dirilis ke produksi adalah commit yang sama yang lulus CI dan diuji di Preview. Build Vite membakar `VITE_SUPABASE_*`, jadi build dibuat per environment dari SHA yang sama, bukan artefak tunggal.
2. **Database lebih dulu, kompatibel ke belakang (expand → deploy → contract).** Migration harus aman untuk frontend yang sedang hidup. Kolom/tabel lama dihapus di migration terpisah setelah frontend baru stabil. Dengan begitu rollback frontend selalu aman.
3. **Gerbang manusia hanya di titik berisiko.** Otomatis sampai Preview; migration hosted dan produksi lewat GitHub Environment `production` dengan reviewer wajib (pemilik).
4. **Hak minimum.** `contents: read` default; secret hosted hanya di environment `production`, tidak di level repo; workflow PR dari fork tidak pernah melihat secret.
5. **Gagal cepat, murah dulu.** Pemeriksaan statis menit pertama; e2e dan Supabase lokal paralel setelahnya.

## 3. Gambaran pipeline

```
 PR / push branch                      push main                       manual (workflow_dispatch)
 ─────────────────                     ─────────                       ──────────────────────────
 ci.yml                                ci.yml (sama)                   release.yml  [env: production, reviewer pemilik]
 ┌──────────┐                          ┌──────────────┐                ┌─────────────────────────────┐
 │ static   │ lint, typecheck,         │ semua job CI │                │ 1 cek SHA lulus CI di main  │
 │          │ check-migrations, check-ci└──────┬───────┘                │ 2 db: dry-run → db push     │
 └────┬─────┘                                 │                        │ 3 deploy --prod --skip-domain│
      ├──────────────┬─────────────┐          ▼                        │ 4 smoke pada URL deployment │
 ┌────▼────┐  ┌──────▼─────┐ ┌─────▼──────┐  deploy-preview            │ 5 promote → domain produksi │
 │ unit +  │  │ supabase   │ │ e2e        │  → smoke Preview           │ 6 smoke domain, tag vX.Y.Z  │
 │ PGlite  │  │ lokal+pgTAP│ │ desktop ║  │                            │   gagal → rollback otomatis │
 └────┬────┘  └──────┬─────┘ │ mobile     │                            └─────────────────────────────┘
      │       ┌──────▼─────┐ └─────┬──────┘
      │       │ build +    │       │                                   terjadwal
      │       │ audit demo │       │                                   ─────────
      │       └──────┬─────┘       │                                   drift.yml  harian: diff skema hosted vs repo
      └──────────────┴──────┬──────┘                                   smoke.yml  per jam: smoke produksi
                      ┌─────▼─────┐                                    → buka/perbarui issue bila gagal
 security.yml         │ verify    │  ← satu-satunya status wajib
 gitleaks, CodeQL,    │ (gerbang) │     di branch protection
 dependency-review    └───────────┘
```

## 4. Rincian workflow

### 4.1 `ci.yml` (ganti `verify.yml`)

- **Pemicu:** `push` ke semua branch saja, tanpa `pull_request`. Status `verify` menempel pada SHA commit, jadi PR dari branch repo ini tetap tertutup tanpa run ganda (G5). `concurrency: ci-${{ github.ref }}`, `cancel-in-progress` untuk non-main. PR dari fork tidak menjalankan CI; ini dapat diterima selama hanya ada satu maintainer.
- **Job paralel:**

| Job | Isi | Catatan |
| --- | --- | --- |
| `static` | `check-migrations`, `check-ci`, `lint`, `typecheck` | ±1 menit; semua job lain `needs: static`. |
| `unit` | `npm test` (unit, smoke sintetis, PGlite) | Tetap cepat; tidak butuh Docker. |
| `db` | `supabase start -x <layanan tak terpakai>` (CLI `3.1.0` dari devDependencies; migration diterapkan saat start) → `supabase db lint --fail-on error` → setiap `supabase/tests/*.sql` lewat `psql -v ON_ERROR_STOP=1` di container `supabase_db_si-stir-hebat` (tes berupa SQL biasa dengan `raise exception`, bukan pgTAP) | Menutup G1. Satu-satunya tempat migration diuji di Postgres + Auth + Storage asli. Hanya bila `supabase/**` berubah atau di `main`. |
| `build` | `build:isolated` + audit bundle demo; unggah `dist-check` sebagai artefak 7 hari | Bukti build per SHA. |
| `e2e` | matrix `project: [desktop, mobile]`, cache `~/.cache/ms-playwright` per versi Playwright; unggah trace/report hanya saat gagal | Dua shard paralel. |
| `verify` | `needs: [static, unit, db, build, e2e]`, `if: always()`, gagal bila ada yang `failure`/`cancelled` (job `skipped` karena path filter dianggap lulus) | Nama `verify` dipertahankan agar branch protection tidak perlu diubah. |

- Path filter (mis. `dorny/paths-filter`) memotong job berat untuk perubahan `docs/**` saja; gerbang `verify` tetap selalu melapor sehingga PR dokumen tidak tertahan.

### 4.2 `security.yml`

- `gitleaks` pada setiap push (commit yang di-push) dan jadwal mingguan (seluruh riwayat). Repo publik; `.env.local` sudah di-ignore, ini jaring kedua.
- `actions/dependency-review-action` pada PR: tolak dependensi baru dengan CVE high/critical atau lisensi di luar daftar.
- CodeQL `javascript-typescript` pada push + mingguan (dan PR dari fork).
- `npm audit --omit=dev --audit-level=high` sebagai peringatan (tidak memblokir) agar tidak macet karena advisory tanpa perbaikan.
- `.github/dependabot.yml`: `npm` dan `github-actions`, mingguan, dikelompokkan (minor/patch satu PR).
- Semua `uses:` dipin ke SHA dengan komentar versi (Dependabot memperbaruinya). Menutup G2 dan G6.

### 4.3 `preview` (bagian dari `ci.yml`, push ke `main`)

Pertahankan `deploy-preview` yang ada, lalu tambah langkah `node scripts/smoke-production.mjs "$url"` terhadap URL Preview. Opsional tahap lanjut: Preview per PR (hanya PR dari repo sendiri, bukan fork, karena butuh secret).

### 4.4 `release.yml` (produksi, manual)

`workflow_dispatch` dengan input `sha` (default HEAD `main`) dan `apply_migrations: boolean`. Job memakai `environment: production` → GitHub menahan run sampai pemilik menyetujui.

1. **Gerbang SHA:** pastikan SHA ada di `main` dan check `verify` untuk SHA itu `success` (API Checks). Tolak bila tidak.
2. **Database:** `supabase db push --remote=$SUPABASE_PROJECT_REF --dry-run` selalu dijalankan dan ditulis ke step summary. Ada migration tertunda tanpa centang `apply_migrations` → rilis berhenti. Dengan centang → `db push --remote=… --yes`. Bila langkah ini gagal, berhenti sebelum frontend disentuh.
3. **Build & deploy tanpa domain:** `vercel pull --environment=production` → `vercel build --prod` → `vercel deploy --prebuilt --prod --skip-domain`. Pengguna belum terkena.
4. **Smoke kandidat:** `smoke-production.mjs <url-deployment>` dengan header `x-vercel-protection-bypass`, karena URL deployment dilindungi Vercel Authentication.
5. **Promosi:** `vercel promote <url-deployment>` → domain produksi pindah tanpa downtime.
6. **Smoke domain produksi**, lalu GitHub Release bertag `vYYYY.MM.DD-<run>` berisi SHA, URL deployment, dan migration terakhir (format tanggal dipilih sementara; lihat keputusan terbuka).
7. **Rollback otomatis:** bila langkah 6 gagal → `vercel rollback` ke deployment sebelumnya (aman karena prinsip expand/contract) dan job ditandai gagal. Migration **tidak** di-rollback otomatis; perbaikan memakai migration maju sesuai [RUNBOOK_OPERASIONAL.md](RUNBOOK_OPERASIONAL.md).

`concurrency: release-production`, `cancel-in-progress: false` agar dua rilis tidak tumpang tindih. Menutup G3.

### 4.5 Terjadwal

- **`drift.yml` (harian):** `supabase migration list --remote` lalu `supabase db diff --remote=<ref> --schema public`. Bila ada baris SQL berbeda → buka/perbarui satu issue `drift-skema`; issue ditutup otomatis saat bersih. Karena repo publik, **isi diff tidak dipublikasikan**, hanya jumlah barisnya. Memakai environment `production-readonly` tanpa reviewer, supaya jadwal tidak menunggu persetujuan. Menutup G4.
- **`smoke.yml` (tiap 10 menit di jam sekolah WITA, per jam di luar itu):** `smoke-production.mjs` ke domain produksi; gagal dua kali berturut-turut → issue + notifikasi email GitHub, komentar lanjutan maks. sekali per jam. Menutup G7. Alasan resolusi: [OBSERVABILITAS_PEMULIHAN_BIAYA.md](OBSERVABILITAS_PEMULIHAN_BIAYA.md) bagian 3.3.

## 5. Environment, secret, dan perlindungan

| Lokasi | Isi | Siapa bisa memakai |
| --- | --- | --- |
| Repo secrets | (kosong; tidak ada secret hosted di level repo) | — |
| Environment `preview` | `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | Job di `main` saja |
| Environment `production` | Secret Vercel + `VERCEL_AUTOMATION_BYPASS_SECRET`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`; variable `SUPABASE_PROJECT_REF`, `PRODUCTION_URL` | Hanya `release.yml`, reviewer wajib: pemilik, branch `main` saja |
| Environment `production-readonly` | `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`; variable `SUPABASE_PROJECT_REF` | Hanya `drift.yml`, tanpa reviewer, branch `main` saja |
| Repository variables | `PRODUCTION_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable) | `smoke.yml` |
| Vercel env Production/Preview | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Build Vercel |

Branch protection `main`: wajib PR, status `verify` (dan `security`) wajib lulus, branch harus up to date, larang force push. `CODEOWNERS` menandai `supabase/migrations/`, `.github/`, `vercel.json`, `supabase/config.toml`, dan skrip CI/smoke. Aturan "Require review from Code Owners" baru diaktifkan bila ada maintainer kedua, karena pemilik tidak bisa menyetujui PR sendiri. `check-ci.mjs` juga menolak action tanpa pin SHA, `pull_request_target`, dan secret hosted di workflow tanpa `environment` atau yang dipicu PR.

`supabase/config.toml` tetap **di luar** pipeline otomatis: perubahannya diterapkan manual dengan `supabase config push`, karena berdampak ke Auth hosted.

## 6. Aturan migration untuk pipeline ini

- Satu migration = satu perubahan logis, tidak pernah mengedit file yang sudah diterapkan (sudah dijaga `check-migrations.mjs`).
- Expand dulu (tambah kolom nullable/tabel/policy baru), frontend memakai keduanya, contract di rilis berikutnya.
- Setiap migration yang menyentuh RLS menambah kasus di `supabase/tests/` agar dijalankan job `db`.
- Migration destruktif (drop/rename/ubah tipe) wajib label PR `migration-destruktif` dan bukti backup di deskripsi PR.

## 7. Tahapan penerapan

| Tahap | Isi | Status 5 Desember | Bergantung pada pemilik |
| --- | --- | --- | --- |
| 1 | `check-ci.mjs` (aturan umum + khusus `ci.yml`, dengan tes); `verify.yml` → `ci.yml` paralel + gerbang `verify`; smoke Preview | Diterapkan | Tidak |
| 2 | `security.yml`, Dependabot, pin SHA, CODEOWNERS | Diterapkan | Branch protection, matikan CodeQL default setup bila aktif |
| 3 | Job `db` dengan Supabase lokal + tes SQL | Diterapkan, lulus di GitHub (`7530c51`) | Tidak |
| 4 | `release.yml` + environment `production` | Diterapkan | Buat environment, isi secret, tetapkan reviewer |
| 5 | `drift.yml`, `smoke.yml` | Diterapkan | Environment `production-readonly`, repository variables |

`ci.yml` dan `security.yml` sudah hijau di GitHub (`7530c51`). `release.yml`, `drift.yml`, dan `smoke.yml` belum pernah berjalan. Langkah yang paling mungkin butuh penyesuaian saat run pertama adalah deteksi "up to date" pada dry-run migration; bila teksnya tidak cocok, rilis berhenti dengan aman.

## 8. Keputusan terbuka untuk pemilik

1. Apakah ada project Supabase **staging** terpisah? Bila ya, `release.yml` mendapat langkah staging sebelum produksi; bila tidak, Supabase lokal di CI + Preview menjadi pengganti.
2. Siapa reviewer environment `production` selain pemilik (cadangan saat pemilik tidak tersedia)?
3. Format versi rilis: tanggal (`v2026.12.05-1`) atau semver.
