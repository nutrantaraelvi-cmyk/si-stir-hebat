# CI/CD dan keputusan rilis SI STIR HEBAT

Diperbarui 5 Desember 2026. Arsitektur dan alasannya: [ARSITEKTUR_CICD.md](ARSITEKTUR_CICD.md). Workflow ada di [.github/workflows/](../.github/workflows/). Aturan statis semua workflow dijaga oleh [check-ci.mjs](../scripts/check-ci.mjs), bagian dari `npm run check`.

| Workflow | Pemicu | Isi |
| --- | --- | --- |
| [ci.yml](../.github/workflows/ci.yml) | push ke branch mana pun, manual | Job paralel, gerbang `verify`, lalu Preview Vercel di `main` |
| [security.yml](../.github/workflows/security.yml) | push, pull request, Senin 04.00 WIB | gitleaks, dependency review (PR), CodeQL, `npm audit` (peringatan) |
| [release.yml](../.github/workflows/release.yml) | manual dari `main`, persetujuan pemilik | Migration, deploy produksi, smoke, promote, rollback, GitHub Release |
| [drift.yml](../.github/workflows/drift.yml) | harian 06.00 WIB, manual | Skema `public` produksi dibandingkan dengan migration → issue `drift-skema` |
| [smoke.yml](../.github/workflows/smoke.yml) | per jam, manual | Smoke domain produksi → issue `smoke-produksi` |
| [dependabot.yml](../.github/dependabot.yml) | Senin | PR pembaruan npm dan GitHub Actions |

## Alur CI (`ci.yml`)

| Job | Isi | Kapan |
| --- | --- | --- |
| `changes` | Path filter: `code` (selain `docs/**` dan `*.md`), `db` (`supabase/**`) | Selalu. Di `main` semua dianggap berubah. |
| `static` | `guard-env`, `check-migrations`, `check-ci`, lint, typecheck | Selalu |
| `unit` | `npm test` (unit, smoke sintetis, replay PGlite) | `code` |
| `db` | `supabase start` (Postgres + Auth + Storage asli, semua migration), `supabase db lint`, setiap `supabase/tests/*.sql` lewat `psql -v ON_ERROR_STOP=1` di container `supabase_db_si-stir-hebat` | `db` atau `main` |
| `build` | `build:isolated` + audit akun demo, artefak `dist-check` 7 hari | `code` |
| `e2e` | Playwright, matrix `desktop` dan `mobile`, cache browser; trace diunggah bila gagal | `code` |
| `verify` | Gagal bila ada job `failure`/`cancelled`. Job yang dilewati dianggap lulus. | Selalu |
| `deploy-preview` | Preview Vercel lalu smoke Preview | push ke `main` setelah `verify` lulus |

`ci.yml` hanya dipicu `push` (bukan `pull_request`), sehingga status `verify` menempel pada SHA yang sama dengan PR tanpa run ganda. Selidiki dari job gagal pertama; gerbang `verify` hanya meringkas.

Tes SQL di `supabase/tests/` adalah SQL biasa: dibungkus `begin … rollback` dan memakai `raise exception` untuk gagal. Setiap migration yang menyentuh RLS sebaiknya menambah kasus di sana.

## Menyamakan pemeriksaan lokal

Jalankan dari direktori yang berisi `package.json` dengan Node 24. Siapkan konfigurasi publishable melalui `.env.local` sesuai `.env.example`, atau lewat environment proses.

```powershell
npm ci
npm run check
npx playwright install chromium
$env:PLAYWRIGHT_CHANNEL = 'chromium'
$env:PLAYWRIGHT_PORT = '5191'
npm run test:browser
```

Job `db` butuh Docker: `npx supabase start`, `npx supabase db lint --schema public --level error --fail-on error`, lalu `docker exec -i supabase_db_si-stir-hebat psql -X -v ON_ERROR_STOP=1 -U postgres < supabase/tests/profiles.sql`. Playwright memakai Edge sebagai default di Windows jika `PLAYWRIGHT_CHANNEL` kosong.

## Penyiapan satu kali oleh pemilik (GitHub dan Vercel)

Tanpa langkah ini, `ci.yml` dan `security.yml` tetap berjalan. Preview, drift, dan smoke **dilewati dengan pemberitahuan**, dan `release.yml` **gagal di langkah pertama** dengan daftar yang belum diisi.

1. **Branch protection `main`** (Settings → Branches): wajib PR, status wajib `verify`, branch harus up to date, larang force push. Jangan aktifkan "Require review from Code Owners" selama hanya ada satu maintainer, karena GitHub tidak mengizinkan menyetujui PR sendiri.
2. **Vercel**:
   - Token khusus CI (Account Settings → Tokens).
   - Project → Settings → Deployment Protection → **Protection Bypass for Automation**: buat secret. Secret ini dipakai smoke pada deployment yang dilindungi.
   - Project → Settings → Environment Variables: `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` untuk **Preview** dan **Production**.
3. **GitHub Environment `preview`**, dibatasi ke branch `main`: secret `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `VERCEL_AUTOMATION_BYPASS_SECRET`. Dua ID ada di `.vercel/project.json` setelah `vercel link`. Secret yang sama di level repo juga terbaca, tetapi level environment lebih aman.
4. **GitHub Environment `production`**: *Required reviewers* = pemilik (plus satu cadangan bila ada), *Deployment branches* = `main` saja.
   - Secret: keempat secret Vercel di atas, `SUPABASE_ACCESS_TOKEN` (Supabase → Account → Access Tokens), `SUPABASE_DB_PASSWORD`.
   - Variable: `SUPABASE_PROJECT_REF` = `rsvoodhdxyrrprqogwop`, `PRODUCTION_URL` = URL domain produksi lengkap dengan `https://`.
5. **GitHub Environment `production-readonly`**, tanpa reviewer (supaya jadwal tidak tertahan), *Deployment branches* = `main`. Isi `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, variable `SUPABASE_PROJECT_REF`. Bila Supabase menyediakan token dengan cakupan baca, pakai itu.
6. **Repository variables** (Settings → Secrets and variables → Actions → Variables) untuk `smoke.yml`: `PRODUCTION_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (nilai publishable, aman publik).
7. Settings → Code security: aktifkan Dependabot alerts dan secret scanning. Bila **CodeQL default setup** aktif, matikan agar tidak bentrok dengan job `codeql` di `security.yml`.

## Rilis produksi (`release.yml`)

1. Pastikan CI `verify` hijau untuk SHA di `main` dan Preview sudah dicek (UAT bila perlu).
2. Actions → **Release produksi** → *Run workflow* dari `main`. Isi `sha` (kosong = HEAD `main`). Centang `apply_migrations` hanya bila memang ada migration baru yang disetujui.
3. Pemilik menyetujui run di prompt environment `production`.
4. Workflow menjalankan urutan berikut:
   - Menolak SHA yang tidak ada di `main` atau belum lulus `verify`.
   - Menjalankan `supabase db push --dry-run`. Hasilnya tampil di ringkasan.
   - Bila ada migration tertunda tetapi `apply_migrations` tidak dicentang, rilis berhenti di sini. Bila dicentang, migration diterapkan.
   - `vercel build --prod`, lalu `deploy --prebuilt --prod --skip-domain`. Pengguna belum terkena.
   - Smoke pada URL kandidat.
   - Mencatat deployment produksi saat ini, lalu `vercel promote` kandidat.
   - Smoke domain produksi. Bila gagal, `vercel rollback` ke deployment sebelumnya dijalankan otomatis.
   - GitHub Release `vYYYY.MM.DD-<run>` berisi SHA, URL deployment, dan migration terakhir.
5. Migration **tidak** di-rollback otomatis. Perbaikan database memakai migration maju atau prosedur pemulihan di [RUNBOOK_OPERASIONAL.md](RUNBOOK_OPERASIONAL.md). Karena itu migration wajib kompatibel ke belakang (expand → deploy → contract).

`supabase/config.toml` **tidak** disentuh pipeline. Perubahannya tetap diterapkan manual dengan `supabase config push` atas persetujuan pemilik.

## Pemantauan

- `drift-skema`: skema produksi berbeda dari migration. Repo ini publik, jadi isi diff tidak ditulis ke log maupun issue. Jalankan `npx supabase db diff --remote=<project-ref> --schema public` secara lokal untuk melihatnya. Issue ditutup otomatis saat drift hilang.
- `smoke-produksi`: smoke gagal dua kali berturut-turut (jeda 2 menit). Issue ditutup otomatis saat pulih.
- Notifikasi email GitHub untuk workflow gagal dan issue baru cukup sebagai alarm awal.

Bukti produksi tetap berasal dari deployment, smoke, serta UAT peran dan email pada target yang disetujui. [Aktivasi operator](AKTIVASI_DAN_RILIS.md)
