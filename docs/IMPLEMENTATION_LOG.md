## Database disesuaikan dengan desain sistem (Claude) - 31 Desember 2026

Branch `ai/claude-desain-sistem-db`, di atas `ai/claude-penghambat-rilis`. Enam migration, **belum diterapkan di produksi**.

Sebelum menulis apa pun, skema produksi dibandingkan dengan putar ulang 66 migration di PGlite: kolom, constraint, fungsi, indeks, policy, trigger, dan grant kolom identik. Jadi yang dokumen sebut "Ada" memang ada di produksi.

- **Draf asesmen** (`20261231100000`). Administrator dan kepala sekolah hanya membaca asesmen, nilai, dan riwayat yang sudah terbit (D31 no. 22, K-03). Penyaring "Draf" di rekap akademik kini hanya tampil untuk guru.
- **Alasan penolakan** (`20261231100100`). Menolak koreksi absensi guru wajib beralasan minimal 5 karakter, di RPC dan di formulir (D31 no. 31, K-12).
- **Ringkasan per peran** (`20261231100200` sampai `20261231100400`). `principal_queue()`, `teacher_today_summary()`, dan `guardian_overview()`. Kontraknya di [API_CONTRACT.md](API_CONTRACT.md#ringkasan-per-peran). Halaman yang memakainya belum dibuat.
- **Kabar koreksi nilai** (`20261231100500`). Murid dan walinya dikabari saat nilai pada asesmen terbit berubah, tanpa memuat nilai (C-7, G-15).
- **Dokumen desain.** Label yang basi diperbaiki: jenis Sakit/Izin, layar dan notifikasi permintaan penghapusan sudah di produksi.

Keputusan teknis:

- `principal_queue()` memakai hak pemanggil, bukan `security definer` seperti usul awal, karena kepala sekolah sudah boleh membaca semua tabelnya. Tidak ada WARN 0029 baru.
- `guardian_overview()` tidak memuat apakah tugas sudah dikumpulkan, karena RBAC tidak memberi wali akses ke pengumpulan.
- Yang sengaja tidak dikerjakan: usulan yang belum diputuskan pemilik atau dijadwalkan sesudah fase guru (perubahan jurnal, kenaikan kelas, izin hari mendatang, notifikasi Alpa, wali kelas, supervisi dua tahap).

Temuan di branch lain: `20261223100000_scheduled_reminders.sql` di `ai/claude-pengingat-terjadwal` menghapus `deletion_request` dari CHECK notifikasi. Rinciannya di "Permintaan terbuka" [AI_COORDINATION.md](AI_COORDINATION.md).

Verifikasi:

- Node 24.23.0: **418/418** tes unit/database, dijalankan dalam dua bagian. Node 26: 76 migration dan 5 workflow OK, lint, tipe, build terisolasi dengan nilai sintetis CI, dan pemeriksaan bundel OK.
- Playwright (API tiruan), desktop dan ponsel: absensi guru **32/32**, asesmen dan rekap akademik **32/32**. Suite penuh tidak dijalankan di mesin pemilik.
- CI pada `000b5d2` hijau, termasuk suite browser penuh di desktop dan ponsel serta Supabase lokal (`db`). `Workers Builds` gagal karena variabel build Cloudflare belum diisi, sama seperti di `main`.
- Putar ulang gabungan dengan migration `20261227090000`, `20261228090000`, dan `20261231090000` (versi `468e574`) dari branch lain, Node 24: 10 berkas tes RLS dan database, **162/162**.
- Belum diuji dengan akun sungguhan. Cakupan tes tidak diukur.

Urutan rilis: satukan branch yang memuat migration bernomor lebih kecil, buat cadangan, terapkan migration menurut nomornya, baru naikkan frontend. Daftarnya di [PROJECT_STATUS.md](PROJECT_STATUS.md).

## Enam penghambat rilis hasil audit (Claude) - 30 Desember 2026

Pemilik memilih cakupan ini serta aturan susulan dan "tidak ikut"; lihat [DECISIONS.md](DECISIONS.md).

- **Impor murid.** `npm run murid:impor` membaca CSV di laptop pemilik; bawaannya uji coba, `--jalankan` menulis data. Semua baris diperiksa dulu, lalu semuanya masuk atau tidak sama sekali, dan aman diulang. Migration `20261230090300_import_students`, hanya untuk `service_role`. Panduan: [IMPOR_MURID.md](IMPOR_MURID.md).
- **Login saat jaringan putus.** Gangguan jaringan atau server tidak lagi disebut salah kata sandi dan tidak lagi dihitung sebagai percobaan gagal.
- **Tautan pemulihan kata sandi.** Di perangkat yang terakhir dipakai lebih lama dari batas idle, tautan langsung dikeluarkan lagi. Catatan aktivitas kini terikat pada `session_id`: sesi baru mulai dari nol, sesi yang sama tetap memakai catatan lama.
- **Koreksi absensi guru.** Guru yang lupa absen masuk bisa mengajukan koreksi untuk hari tanpa catatan. Baris absensi baru dibuat saat kepala sekolah menyetujui. Migration `20261230090000_teacher_correction_missing_day`.
- **Asesmen.** Murid yang tidak ikut bisa ditandai "Tidak ikut", sehingga asesmen dapat diselesaikan tanpa nilai palsu. Migration `20261230090100_assessment_not_participating`.
- **Absensi kelas dan jurnal susulan.** Sampai 3 hari ke belakang (WITA) dengan alasan wajib. Migration `20261230090200_late_attendance_and_journal`. Peserta sesi susulan adalah anggota kelas yang aktif saat sesi dibuat, bukan pada tanggal sesi.
- **Harus ditutup sebelum akun murid dibuka (fase 2).** Halaman murid tidak menampilkan alasan susulan, tetapi kolom `attendance_sessions.late_reason` masih terbaca murid lewat API karena hak SELECT berlaku untuk seluruh tabel.

Urutan rilis:

- Keempat migration **belum diterapkan di hosted** dan baru diuji di PGlite. Terapkan setelah cadangan produksi dibuat, sebelum atau bersama frontend. Frontend baru membaca `late_reason`, `not_participating`, dan `attendance_on`; tanpa kolom itu halaman absensi, jurnal, asesmen, dan absensi guru gagal dimuat.
- Migration PR 2 (`20261227090000`) diterapkan lebih dulu, atau diberi nomor baru. Migration `ai/claude-pengaturan-sekolah` (`20261228090000`) menyusul sesudah launch (D38), jadi harus diberi nomor baru di atas `20261230090300`.
- Kemungkinan konflik merge: `ai/claude-semua-perangkat` dan `ai/claude-huruf-sendiri` (`IdleSessionGuard.tsx`, `Login.tsx`, `session-security.ts`); `ai/claude-pengaturan-sekolah` (`AcademicReport.tsx`, `kkm.ts`).
- `murid:impor --jalankan` belum pernah dicoba ke Supabase sungguhan.

Verifikasi di Node 24.24.0, langkah dijalankan terpisah karena memori terbatas:

- 70 migration dan workflow OK, lint dan tipe bersih, **398/398** tes unit/database, build terisolasi dengan nilai sintetis CI dan pemeriksaan bundel OK.
- Playwright (API tiruan): desktop **310/310**, ponsel **310/310**. Run ponsel pertama gagal karena dua server Vite menulis cache bersamaan, lalu diulang penuh.
- Sesudah kedua suite itu, alasan susulan disembunyikan dari halaman murid dan dua tes ditambahkan. Yang diulang di desktop dan ponsel hanya tes `attendance` di `app.spec.ts`: 33 dari 34 lulus, satu gagal karena tab browser mati (`Target crashed`). Kedua tes baru lalu diulang tiga kali per ukuran layar, 12/12 lulus.
- CI GitHub pada `e886e36`: `verify`, tes browser desktop dan ponsel, serta pemeriksaan keamanan hijau. `Workers Builds` (Cloudflare) gagal, sama seperti di `main`.
- Setelah `8f7ea75` dari `ai/claude-unslop-dashboard` digabungkan: lint, tipe, **398/398** tes unit/database, dan build OK. Tes browser kode gabungan dijalankan di CI, bukan di mesin pemilik, karena memori habis.
- Belum diuji dengan akun sungguhan.

## Halaman masuk tetap terlihat saat peran diganti, dan panduan rilis (Claude) - 30 Desember 2026

- Panel masuk dan daftar menjadi transparan setelah peran diganti, karena React menulis ulang `className` dan menghapus penanda animasi `is-in`. Penandanya sekarang atribut `data-am="in"`. Kode baru jangan memakai `is-in`.
- Di layar sampai 860 px, hiasan halaman masuk disembunyikan dan pilihan peran dipadatkan supaya formulir cepat terlihat dan tidak bergeser. Tes baru: `tests/browser/login-role.spec.ts`.
- [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md) dan [DECISIONS.md](DECISIONS.md) mengikuti keputusan 28-30 Desember: Supabase tetap Free (D17) serta D37-D41. Ejaan tiga nama guru di PRD bagian 4.2 dibetulkan.
- Data dasar sekolah sudah diisi di produksi pada 30 Desember. Pembersihan data UAT tidak boleh menghapusnya.

## Izin skrip pembuatan akun melewati gerbang 2FA (Claude) - 27 Desember 2026

- **Penghalang launch dari entri 26 Desember diperbaiki di kode.** Migration `20261226090000_service_role_gate_access` memberi `service_role` izin menjalankan `school_gate.check_request()`, ditambah hak tabel yang dipakai `scripts/buat-akun.mjs`. Aturan 2FA pengguna tidak berubah.
- Tes baru `tests/service-role-accounts.test.mjs`: kelima tesnya gagal `42501` tanpa migration ini. Dengan izin gerbang saja, empat masih gagal karena hak tabel; dengan migration lengkap semuanya lulus. Stub di `scripts/lib/replay-migrations.mjs` dan `tests/database.test.mjs` kini memiliki peran `service_role` tanpa hak bawaan di tabel.
- [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md) langkah 6 memuat migration ini dan kueri pemeriksaan izinnya.
- Verifikasi di Node 26.13.0, langkah dijalankan terpisah: 66 migration dan workflow OK, lint, tipe, **374/374** tes unit/database, build dan pemeriksaan bundel OK. Tes browser tidak dijalankan karena kode aplikasi tidak berubah.
- **Belum diterapkan di hosted** dan belum diuji terhadap Supabase sungguhan. Branch `ai/claude-arsitektur-auth` harus masuk PR 1 sebelum `db push`.

## Arsitektur autentikasi (Claude) - 26 Desember 2026

- Dokumen baru [ARSITEKTUR_AUTH.md](ARSITEKTUR_AUTH.md): komponen, siklus hidup akun, alur masuk, usulan gerbang sesi tunggal di database, pengaturan Auth, tahapan, dan cara membatalkan.
- **Penghalang launch ditemukan, belum diperbaiki.** Pre-request dari migration `20261224090000` tidak memberi izin kepada `service_role`, sehingga `npm run akun:buat` (juga `--sandi-baru`) akan ditolak `42501`. Diperagakan di PGlite dengan semua migration; belum diperiksa di hosted karena project dijeda. Usulan migration ada di bagian 2 dokumen itu dan perlu terpasang sebelum GO_LIVE langkah 9.
- Tidak ada migration, perubahan kode, perubahan hosted, atau deploy. `npm run check` tidak dijalankan.

## Perbaikan celah hasil audit seluruh kode (Claude) - 25 Desember 2026

Setiap perbaikan punya tes yang gagal pada kode lama (`fda0c59`) atau saat perbaikan itu dicabut, dan lulus sesudahnya.

- **Dokumen sekolah.** Unggah draf dan versi baru selalu ditolak database (`42501`): klien mengirim `id` dan `revision` tanpa hak kolom, dan policy SELECT belum bisa melihat baris yang sedang dibuat. Tes lama tidak menangkapnya karena API tiruan menerima kolom apa pun. Administrator juga dapat mengganti berkas dan catatan tinjauan dokumen yang sudah disetujui, dan berkas versi yang tercatat dapat dihapus atau ditimpa lewat Storage. Karena unggahan guru kini berfungsi, syaratnya disamakan dengan absensi: akun harus terhubung ke data guru aktif. Token unggah bertanda tangan ditolak, dokumen tanpa berkas tidak dapat diajukan, keputusan kepala sekolah tidak dapat ikut terbuang, dan sisa berkas yang gagal dibersihkan menghasilkan galat "hubungi operator". `pesanGalatDokumen` menyediakan kalimatnya; `SchoolDocuments.tsx` **belum** memakainya, jadi layar masih menampilkan pesan umum. Pemasangannya diminta ke pemegang berkas itu (`ai/claude-file-ringkas`) lewat Permintaan terbuka di [AI_COORDINATION.md](AI_COORDINATION.md). Migration `20261225090000_school_document_write_access`.
- **Laporan ketidakhadiran.** Guru yang mengampu dua mapel atau lebih di satu kelas tidak bisa mengonfirmasi laporan wali (`55000`), karena satu catatan absensi terhitung sekali per mapel. Migration `20261225090100_absence_review_multi_subject`.
- **Absensi guru.** Guru yang lupa absen keluar tidak bisa mengajukan jam keluar saja (`22023`). Migration `20261225090200_teacher_correction_check_out_only`; RPC kini membandingkan urutan jam dengan jam tercatat. Di halaman, kepala sekolah melihat nama guru, tanggal, dan jam tercatat sebelum memutuskan; absensi hari ini tidak hilang saat riwayat disaring; penolakan yang pasti, termasuk akun yang belum terhubung ke data guru, tidak lagi meminta guru mengirim ulang. "Terapkan rentang" dengan tanggal yang sama tidak lagi berhenti di layar memuat, dan isian koreksi yang diubah setelah jawaban server hilang tidak lagi dilaporkan tersimpan.
- **Komunikasi.** Pilihan penerima berisi satu baris per mapel dan halaman hanya memuat 25 baris pertama. Guru kelas dengan 8 mapel dan 28 murid hanya bisa memilih 4 wali. Migration `20261225090300_communication_recipient_per_family` dan `semuaPenerima`. Kolom `assignment_ids` menjaga nama pada riwayat pesan lama.
- **Antrean absensi luring.** Galat gateway, database sibuk, sesi berakhir, dan kode 2FA yang belum dimasukkan dicap "Ditolak server", padahal entri itu tidak pernah dikirim lagi. Kini entri tetap menunggu dan halaman menjelaskan sebabnya. Antrean juga tetap tampil bila data absensi gagal dimuat. Tiga jalur lain yang menghilangkan tanda guru ikut ditutup: tanda yang belum disimpan terhapus saat antrean terkirim; simpan luring kedua pada sesi yang sama selalu menjadi "Konflik"; dan 404 kosong dari gateway dihitung sebagai berhasil. Bila satu siswa diubah guru lain, siswa lain dalam kiriman yang sama tetap tersimpan; tanda yang belum disimpan untuk siswa itu dilepas dan namanya disebut, sehingga tidak menimpa perubahan yang lebih baru. Hal yang sama berlaku saat simpan daring bentrok (`40001`): daftar dimuat ulang tanpa membuang tanda siswa lain.
- **Kata sandi akun 2FA.** `/kata-sandi` tidak meminta kode, sehingga Supabase menolak setiap penggantian kata sandi akun ber-2FA, termasuk dari tautan pemulihan. Formulir kini berada di balik `TwoFactorGate`, dan pesan galat menyebut sebabnya.
- **Service worker dan CSP.** Cangkang disimpan dari `/index.html`, yang dialihkan Cloudflare (307); peramban menolak respons hasil pengalihan, sehingga kunjungan kedua gagal dibuka. Kini disimpan dari `/`. `connect-src` ditambah dua host font Google karena service worker mengambil font lewat `fetch`.
- **Log audit.** Akun mana pun, termasuk pendaftar yang belum diverifikasi, dapat memanggil `record_auth_event` tanpa batas dan menimbun log audit sampai kuota database habis. Kejadian di atas 100 per jam per akun kini diabaikan; pencabutan sesi oleh administrator tidak ikut dihitung. Migration `20261225090400_auth_event_limit`.
- Tes `deletion-requests.spec.ts` kadang gagal karena mencari satu elemen `status` saat pesan sukses dan "Memuat data" tampil bersamaan; pencariannya kini menyebut teksnya.
- Urutan rilis: kelima migration harus sampai di hosted sebelum atau bersama frontend. Tidak ada perubahan hosted atau deploy.

## Dua tes browser yang tidak stabil (Claude) - 25 Desember 2026

- Impor Excel: `unzipit` dan `read-excel-file/universal` hanya diimpor web worker, jadi tidak ikut disiapkan server dev Vite. File Excel pertama memicu muat ulang halaman dan pilihan file hilang. Keduanya kini ada di `optimizeDeps.include`. Build produksi tidak terpengaruh. Bukti dengan cache Vite kosong: 0/2 lulus sebelum, 2/2 sesudah.
- `deletion-requests.spec.ts` mencari satu elemen `status`, padahal pesan sukses dan "Memuat data…" bisa tampil bersamaan. Tes kini menyaring menurut teksnya.
- Tes (Node 26, ponsel): lima tes terkait diulang lima kali, 25/25 lulus. Suite penuh diserahkan ke CI. Saat dua server uji dengan cache kosong dinyalakan bersamaan, 3 dari 28 tes gagal di pemuatan halaman pertama karena beban mesin.
- CI `de85d3f` gagal di job browser ponsel, sedangkan `0ba14f1` dengan kode aplikasi yang sama lulus. Nama tes yang gagal di CI tidak terbaca tanpa login, jadi hubungannya dengan dua tes ini dugaan kuat, bukan bukti.
- Tidak ada migration, perubahan hosted, atau deploy.

## Muat ulang dashboard, lapisan dialog, dan target sentuh (Claude) - 25 Desember 2026

- "Muat ulang" di dashboard mempertahankan layar sampai data baru siap. Layar langsung dikosongkan bila peran akun berubah, profil hilang, atau server menolak akses (401/403, termasuk `mfa_required`). Profil dan kabar kini satu state, sehingga angka satu peran tidak tampil di ruang peran lain. Galat lain (500, jaringan putus) mempertahankan data lama dengan keterangan bahwa itu hasil pemuatan sebelumnya.
- `.am-page-enter` memakai `backwards`, karena transform yang tertahan di `<main>` membuat latar dialog setinggi halaman. Dua hal yang tadinya bergantung pada transform itu ikut diperbaiki: peringatan sesi kini di atas latar dialog (z-index 95), dan `<main>` memakai `position: relative` supaya label `sr-only` di tabel lebar tidak melebarkan halaman ponsel (tadinya 53 px di Identitas sekolah).
- Halaman di belakang menu ponsel dan dialog konfirmasi tidak ikut tergulir. Kontrol pintasan dan saringan layanan administrator minimal 44 px.
- Tes (Node 26 lokal): build terisolasi, tipe, lint, dan 310 tes unit/database lulus. Browser: 80 tes terkait (40 desktop, 40 ponsel) lulus pada isi final. Suite browser penuh sebelum perubahan terakhir: 564 lulus, 2 gagal (`xlsx import rejects duplicate pupils` dan `deletion-requests.spec.ts` di ponsel); keduanya lulus saat diulang. Suite penuh pada isi final dijalankan CI (Node 24).
- Tidak ada migration, perubahan hosted, atau deploy.

## Keputusan launch D16-D35 dan setel ulang kata sandi (Claude) - 24 Desember 2026

- Pemilik mendelegasikan 36 pertanyaan launch. Jawabannya tercatat sebagai D16-D35 di [DECISIONS.md](DECISIONS.md). [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md) ditulis ulang menjadi dua fase: guru 5 Januari, wali menyusul. Yang baru di dalamnya: gerbang rilis Cloudflare, pendaftaran ditutup selama fase guru, uji restore yang sekaligus membersihkan data UAT, dan persetujuan orang tua sebelum data murid dimasukkan.
- Dokumen baru: [BACKLOG_SETELAH_LAUNCH.md](BACKLOG_SETELAH_LAUNCH.md) dan [TEMPLAT_PERSETUJUAN_ORANG_TUA.md](TEMPLAT_PERSETUJUAN_ORANG_TUA.md). CHECKLIST_PEMILIK, PROJECT_STATUS, dan AI_COORDINATION disesuaikan.
- `npm run akun:buat -- akun.csv --sandi-baru` menyetel ulang kata sandi akun yang sudah ada. Selama SMTP belum siap, pemulihan lewat email tidak berfungsi. Nama dan peran di CSV harus sama dengan akun, sehingga administrator dan email yang salah ketik dilewati. Tes: `tests/bulk-accounts.test.mjs`.
- Kata sandi dari skrip akun ditulis ke file hasil per baris, dan file dibuka sebelum akun pertama diubah. Hasil setel ulang masuk ke `akun-sandi-baru-hasil.csv`, dan file hasil lama tidak pernah ditimpa. Sebelumnya semua kata sandi hilang bila file itu sedang terbuka di Excel. Tes: `tests/account-results.test.mjs`.
- Templat CSV yang dirujuk panduan tidak pernah masuk repo karena nama `akun.csv` diabaikan git. Gantinya `docs/templates/contoh-akun.csv`.
- UAT disiapkan untuk 31 Desember. [PANDUAN_UAT.md](PANDUAN_UAT.md) dan [UAT_CHECKLIST.md](UAT_CHECKLIST.md) memuat skenario 2FA dan absensi offline yang ditulis Codex (worktree `si-stir-uat-hasil`, belum pernah digabung). Target ujinya mengikuti D20, dan daftar skenario kritis sebelum 5 Januari sekarang tertulis.
- [RUNBOOK_STAGING_DAN_MIGRASI.md](RUNBOOK_STAGING_DAN_MIGRASI.md) menandai bagian yang hanya berlaku untuk project lama dan memakai Cloudflare. Sebutan Asia/Jakarta yang tertinggal di tujuh dokumen diganti WITA.
- `npm run check:supabase` melewatkan empat tabel: `account_identity_verifications`, `security_audit_events`, `student_data_change_requests`, dan `student_data_change_events`. Daftarnya dipindah ke `scripts/lib/anon-denied-tables.mjs` dan dilengkapi. `tests/anon-table-check.test.mjs` gagal bila migration menambah tabel yang tidak tercatat di sana.
- `ai/claude-peta-system-design` digabungkan (entri berikutnya). Urutan rilisnya diganti gerbang D21: migration diterapkan dari `main`, lalu versi baru dinaikkan. Deploy pertama aman walau mendahului migration karena alamatnya belum dibagikan.
- Tidak ada perubahan hosted, pengaturan Auth, atau deploy.

## Peta system design dan batas kegagalan per halaman (Claude) - 24 Desember 2026

- Arsitektur dicocokkan dengan 40 topik system design. Hasilnya satu peta ringkas: [PETA_SYSTEM_DESIGN.md](PETA_SYSTEM_DESIGN.md).
- `PageErrorBoundary` membungkus rute di dalam `<main>`: satu halaman yang gagal tidak lagi menghilangkan navigasi, dan pindah halaman memulihkannya. Tes: `tests/browser/page-error-boundary.spec.ts`. Tes itu lulus 4/4 (desktop dan ponsel) dan gagal 4/4 tanpa perubahan ini. Karena memori mesin habis saat Vite dan browser hidup bersamaan, tes browser dijalankan terhadap bundel esbuild dari `src/main.tsx`, bukan server dev Vite. Build produksi dan sebagian besar tes database juga berhenti karena memori, dan suite browser penuh belum dijalankan; CI yang harus membuktikannya.
- Urutan go-live tidak diubah di branch ini. Versi terbarunya ada di branch `ai/claude-privasi-galat` (D19-D21); peta mengikuti keputusan itu.
- Status dokumen yang basi dikoreksi: smoke/drift belum pernah berjalan, 2FA dan WITA selesai di kode tetapi belum di hosted, header Cloudflare, penanda versi, dan batas 200 akun menunggu.
- Tidak ada migration baru, perubahan hosted, atau deploy.

## Skill desain dan perbaikan dari tinjauannya (Claude) - 24 Desember 2026

- Enam skill ditambahkan ke `.agents/skills/` dari commit yang dipatok, isinya dicocokkan dengan hash git sumber: `anti-slop-design`, `caveman`, `codebase-design`, `design-taste-frontend`, `micro-interactions`, `web-design-guidelines`. Semuanya hanya teks, tanpa hook atau skrip. Sumber, lisensi, dan aturan prioritas ada di `CLAUDE.md` bagian 6.
- `design-taste-frontend` memakai edisi teks. Versi terbaru di hulu berisi 3.531 berkas dan hook `Stop` yang menjalankan skrip otomatis, jadi tidak dipasang.
- Tailwind memindai semua berkas teks repo, sehingga dokumen skill menambah CSS utilitas dari 8,3 KB menjadi 27,5 KB (sebelum minify). `src/styles/tailwind.css` kini mengecualikan `.agents`, `.claude`, dan `.qoder`.
- Tinjauan `web-design-guidelines` pada navigasi dan dashboard menemukan dua bug yang diperbaiki: menu ponsel "Perubahan data" tanpa ikon, dan jam di riwayat komunikasi, notifikasi, serta tanggal aktif 2FA yang mengikuti zona perangkat. Tanggal 7 Kebiasaan ikut memakai `formatSchoolDate`.
- Tes: `tests/ui-guards.test.mjs` (baru) dan satu penjaga di `tests/school-time.test.mjs`; ketiganya gagal sebelum perbaikan.
- Tidak ada perubahan gaya, migration, hosted, atau push.

## Batas hari WITA di database (Claude) - 24 Desember 2026

- Keputusan pemilik 24 Desember: semua batas "hari ini" memakai WITA. Migration `20261224100000_school_day_wita` mendefinisikan ulang 10 fungsi (2 RPC check-in/koreksi jam guru, 8 trigger/fungsi `school_private`: absensi, jurnal, tugas, pengumpulan tugas, penilaian, 7 Kebiasaan, ringkasan mingguan, laporan wali) dan 44 komentar skema. Isinya diambil dari definisi terbaru hasil replay semua migration, hanya `Asia/Jakarta` diganti `Asia/Makassar`; `create or replace` mempertahankan grant dan trigger.
- `schoolToday()`/`schoolDateOffset()` memakai `SCHOOL_TIME_ZONE`; konstanta `DATABASE_DAY_ZONE` dihapus.
- Tes: batas tengah malam WITA dan tahun baru (`school-time`, `attendance`), koreksi jam guru 00.30 WITA di PGlite (gagal tanpa migration), dan penjaga skema yang menolak `Asia/Jakarta` di fungsi atau komentar mana pun.
- Urutan rilis: migration ke hosted sebelum atau bersama frontend. Tidak ada perubahan hosted atau push.

## Persiapan launch dan personalisasi (Claude) - 24 Desember 2026

- Identitas sekolah satu sumber di `src/config/school.ts` (header, beranda, login, daftar, akun, pengumuman, PDF rekap, nama di aplikasi autentikator 2FA). `index.html` mendapat favicon, manifest PWA (`public/manifest.webmanifest`, mulai di `/dashboard`), dan meta Open Graph untuk tautan WhatsApp. `tests/school-identity.test.mjs` menjaga config, HTML, manifest, dan token `--brand` tetap sama, serta menolak nama sekolah yang ditulis langsung di komponen.
- Jam sekolah WITA: semua tampilan tanggal/jam lewat `src/utils/date.ts` (`Asia/Makassar`), termasuk check-in guru, audit, riwayat, rekap, dan PDF. "Hari ini" untuk penulisan data sengaja tetap memakai batas hari database (UTC+7) agar tidak bertentangan dengan trigger; migration WITA dicatat sebagai tindak lanjut.
- Ruang per peran: sapaan sesuai jam WITA dengan nama akun (murid nama depan, orang dewasa nama lengkap) dan catatan hari sekolah/libur per persona. Tanpa pembacaan data baru.
- Email Auth berbahasa Indonesia: 8 template dari `scripts/build-email-templates.mjs`, dirujuk `supabase/config.toml` lokal. Template tidak memakai `{{ .Data }}` (metadata pendaftaran dapat diisi siapa pun). Panduan pemasangan dan SMTP: [EMAIL_AUTH.md](EMAIL_AUTH.md).
- Migration 2FA diberi versi `20261224090000` (sebelumnya `20261223090000`, bertabrakan dengan migration di `ai/claude-kepsek-f1-f3`), stub `auth.jwt`/`auth.mfa_factors` ditambahkan ke replay PGlite bersama, dan `tests/mfa-enforcement.test.mjs` menguji perilakunya (aal1 ditolak, aal2 dan akun tanpa faktor lolos, audit login tetap tercatat, policy ada di semua tabel).
- Checklist pemilik: [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md).
- Branch `ai/claude-cloudflare`, `ai/claude-laporan-wali-jenis`, dan `ai/claude-kepsek-f1-f3` digabung ke branch ini (konflik `vite.config.ts`, `.gitignore`, `AbsenceReportCard.tsx`, `PrincipalWorkspace.tsx`, dan dokumen diselesaikan), sehingga launch cukup satu PR. `ai/claude-zona-wita` digantikan; tes belum ter-commit di worktree `wt-zona-wita` bertentangan dengan keputusan batas hari database.
- Perbaikan: halaman Akun di ponsel (kartu identitas 52 px, sudah ada di produksi sejak e832a1f) dan navigasi yang tidak membaca ulang peran setelah sesi naik ke aal2.
- Tidak ada perubahan hosted, `config push`, atau deploy.

## Timeout global klien Supabase dan dokumen ketahanan (Claude) - 23 Desember 2026

- Celah: klien Supabase memakai `fetch` tanpa batas waktu, sehingga permintaan bisa menggantung selamanya di jaringan sekolah. `src/lib/supabase.ts` kini memakai `buatFetchDenganTimeout` (`src/lib/api/timeout.ts`): 15 dtk untuk REST/RPC/Auth, 120 dtk untuk Storage. Lewat batas menjadi `TimeoutError` dengan pesan Indonesia, termasuk di browser lama yang mengabaikan alasan abort.
- `normalisasiError` memetakan `TimeoutError` ke `timeout` (dapat diulang). `isNetworkFailure` di antrean absensi offline mengenali `TimeoutError`, sehingga absensi yang kena timeout masuk antrean dan dicoba lagi, bukan ditandai ditolak.
- Dokumen baru [KETAHANAN_SISTEM.md](KETAHANAN_SISTEM.md): pemetaan timeout, retry, backoff/jitter, circuit breaker, rate limit, bulkhead, load shedding, backpressure, graceful degradation, isolasi, redundansi; keputusan R1-R3 dan rencana bertahap.
- Tes: `tests/api-timeout.test.mjs` (11 tes baru) dan tambahan di `tests/offline-queue.test.mjs`; lint berkas yang diubah dan typecheck lulus. Tidak ada perubahan migrasi, konfigurasi hosted, atau deploy.

## Workflow terjadwal belum terdaftar karena branch default (Claude) - 6 Desember 2026

- API Actions publik hanya mengenal `CI`, `Security`, dan `Verify application`. `smoke.yml`, `drift.yml`, dan `release.yml` belum pernah berjalan dan tidak bisa dipicu manual, karena branch default repo masih `ai/codex-foundation` (42 commit di belakang `main`, hanya berisi `verify.yml`). GitHub membaca jadwal dan `workflow_dispatch` dari branch default.
- Tindakan pemilik dicatat di [CHECKLIST_PEMILIK.md](CHECKLIST_PEMILIK.md) bagian GitHub: ganti default ke `main`. Tidak ada dokumen atau skrip yang bergantung pada `ai/codex-foundation` (hanya catatan sejarah).
- PR #4 (Copilot) ditinjau: hanya dokumen, CI dan Security hijau, `dependency-review` lulus. Isinya digabung ke `ai/claude-d14-persetujuan` dan konfliknya diselesaikan di sana. Smoke `scripts/smoke-production.mjs` lulus 4/4 terhadap `wrangler dev` lokal (REST dilewati karena konfigurasi sintetis).

## Hosting Cloudflare Workers, tahap 1: berjalan berdampingan dengan Vercel (Claude) - 6 Desember 2026

- Keputusan pemilik D15: hosting pindah ke Cloudflare. Proyek Workers Builds `si-stir-hebat` sudah terhubung ke repo sejak 30 November, tetapi setiap build gagal. Penyebab yang mungkin: tanpa `wrangler.jsonc`, `VITE_SUPABASE_*` belum disetel sebagai build variable (build sengaja berhenti), dan `public/_redirects` berisi `/* /index.html 200` yang ditolak Cloudflare sebagai loop. Log build Cloudflare tidak dapat dibaca dari sini.
- Baru: `wrangler.jsonc` (aset `dist/`, SPA), `public/_headers` (header keamanan dan cache, disalin ke `dist/`), `worker/index.js`, dan `scripts/lib/headers-file.ts`. `public/_redirects` dihapus. `vite preview` kini membaca header dari `_headers`.
- Worker dibutuhkan karena SPA bawaan Cloudflare membalas chunk `/assets/*` yang hilang dengan `index.html` 200 ber-cache `immutable`. Selain itu, rute dalam tanpa header `Sec-Fetch-Mode` (iOS < 16.4, skrip smoke) mendapat 404. Worker meniru rewrite Vercel: `/assets/*` → 404 `no-store`, rute lain → `index.html` dengan header `_headers`.
- `vercel.json` dipertahankan selama transisi. `tests/security-headers.test.mjs` memastikan isinya sama persis dengan `_headers` dan menguji perilaku Worker.
- Verifikasi pada Node 26: `wrangler deploy --dry-run` (wrangler 4.171.0) membaca 60 berkas. `wrangler dev` lokal memberi hasil `/`, `/login`, `/dashboard/murid` 200 HTML dengan CSP; chunk ada 200 `immutable`; chunk hilang 404 `no-store`; `sw.js` `no-cache`. Lint, typecheck, cek migrasi/CI, dan `build:isolated` lulus. Dari `npm test`, 130/133 lulus. Tiga yang gagal (`PGlite failed to initialize`, `spawn UNKNOWN`) lulus 13/13 saat dijalankan ulang terpisah; RAM bebas saat itu sekitar 1 GB.
- Belum: pengaturan build dan variabel di dashboard Cloudflare (pemilik), deploy dan smoke di `*.workers.dev`, pemindahan URL Auth Supabase, serta pelepasan Vercel (`vercel.json`, job `deploy-preview`, `release.yml`).
## Audit pemindahan pekerjaan lama Copilot - 6 Desember 2026

- Branch kerja `ai/copilot-pindah-browser-alerts` dibuat dari `origin/main` di worktree Copilot.
- `tests/demo-auth.test.mjs` dan `src/lib/demo-auth.ts` pada snapshot `_review_sixth/kandidat` ditinggalkan: main kanonis sudah memakai arsitektur demo-auth terpisah, tes produksi/demo, dan fixture terpusat yang lebih baru.
- Papan koordinasi lama pada `_review_sixth/kandidat/docs/AI_COORDINATION.md` ditinggalkan karena sudah digantikan papan kanonis saat ini.
- Intruksi `.github/copilot-instructions.md` lama ditinggalkan sebagai versi usang; main kanonis mempertahankan instruksi aktif yang lebih terkini.

## D14 persetujuan tetap dan papan koordinasi empat agen (Claude) - 6 Desember 2026

- `docs/DECISIONS.md`: D14 mencatat persetujuan tetap pemilik beserta tujuh pengecualian dan gerbang yang tetap berlaku. `AGENTS.md` *Rules of engagement* poin 2 dan 4 merujuk ke D14.
- Keputusan hosting Cloudflare yang sebelumnya diberi nomor D14 di commit `53977e2` (belum masuk `main`) dinomori ulang menjadi **D15** di branch `ai/claude-cloudflare`, karena pemilik menetapkan nomor D14 untuk persetujuan tetap.
- `docs/AI_COORDINATION.md`: tabel tim empat agen (Claude Code, Codex, Antigravity, Copilot), aturan 4 versi D14, dan tabel klaim yang disusun dari `git worktree list`. Klaim `ai/claude-roadmap-2-7` dilepas (PR #2 di-merge). Tujuh worktree Codex dengan perubahan belum di-commit ditandai *Belum dicatat Codex*.
- `CLAUDE.md` baru: salinan master prompt pemilik dengan `@AGENTS.md` di atas, agar dimuat otomatis di setiap sesi Claude Code.
- Fast-forward `main` ke `ai/claude-integrasi-6des` (CI `verify` + Security hijau, verdict Antigravity DITERIMA DENGAN CATATAN) **ditolak oleh pengaturan izin alat** di mesin ini, jadi dicatat sebagai tindakan pemilik.

## Ruang kepala sekolah dan layar permintaan penghapusan data (Claude) - 23 Desember 2026

- Tahap F1 dan F3 dari [alur kepala sekolah](desain-sistem/ALUR_KEPALA_SEKOLAH.md), branch `ai/claude-kepsek-f1-f3`.
- F1: `PrincipalWorkspace` kini menautkan Jurnal mengajar, 7 Kebiasaan, Data sekolah, Audit log, dan Penghapusan data. Asesmen sengaja tidak ditautkan karena menu itu disembunyikan untuk kepala sekolah sejak temuan A-01.
- F3: rute `/penghapusan-data` (`src/features/deletion-requests/`). Admin mencatat permintaan dan pelaksanaannya, kepala sekolah memutuskan dengan catatan wajib dan dialog konfirmasi. Tabel dan RPC sudah ada sejak `20261121090000`; sebelumnya tidak ada layar sama sekali.
- Migrasi baru `20261223090000_deletion_request_notifications.sql`: notifikasi ke semua kepala sekolah saat permintaan dibuat dan ke admin pengaju saat diputuskan, `reference_type` `deletion_request`. **Belum diterapkan ke produksi**, perlu persetujuan pemilik dan job CI `db`.
- Tes: PGlite (notifikasi dan cakupan baca), unit validasi, tautan notifikasi, dan Playwright alur admin, kepala sekolah, admin di desktop dan ponsel dengan API tiruan. Mesin lokal kehabisan memori virtual selama sesi karena banyak proses agen lain, sehingga beberapa run perlu diulang. Satu kegagalan Playwright desktop adalah batas waktu dan lulus saat diulang.

## Verifikasi independen Materi dan Tugas Kelas (Antigravity) - 6 Desember 2026

- Memeriksa branch `ai/codex-peran-materi` (commit `4a00228`) di worktree `.worktrees/si-stir-antigravity` (`ai/antigravity-qa-materi`). Verdict: **DITERIMA DENGAN CATATAN**.
- `npm run check` komponennya lulus pada Node `v26.13.0`: migrasi (55), CI workflow (5), lint, typecheck, `build:isolated` (konfigurasi sintetis, 37 berkas JS tanpa akun demo), dan **210/210** tes unit/database (`--test-concurrency=2` di sandbox + `smoke-production.test.mjs` di luar sandbox). Playwright Materi & Tugas pada `PLAYWRIGHT_PORT=5471` lulus **42/42** (`30/30` `app.spec.ts` + `12/12` `audit-responsive.spec.ts`, cocok dengan laporan Codex).
- Verifikasi browser pada `127.0.0.1:5470` (API tiruan, `Data Contoh`) di viewport `1280`, `390`, dan `360` px lulus untuk kelima peran dan akun `pending`: menu sesuai `canReadLearning`, URL langsung sesuai `canReadLearningData`, `pending` ditolak dengan `0` query `class_materials`, pagination tanpa refetch peran, simpan draf tugas mempertahankan peran guru, pemulihan galat profil, serta `overflow: 0` dan target sentuh `>= 44 px`. Catatan P2: navigasi lintas-rute `/materi → /tugas → /materi` memicu `1` refetch `profiles?select=role` per mount ulang karena `useOwnRole` belum berbagi cache. Laporan lengkap di [AUDIT_QA_materi-tugas_2026-12-06.md](qa-logs/AUDIT_QA_materi-tugas_2026-12-06.md).

## Pembacaan peran Materi dan Tugas Kelas (Codex) - 6 Desember 2026

- `ClassMaterials` memakai `useOwnRole` di `/materi` dan `/tugas`. Memindah halaman memakai hasil pembacaan peran yang sama. Tombol **Coba lagi** memuat ulang peran dan data, mengikuti perilaku muat ulang setelah penyimpanan.
- Pemeriksaan peran di UI tetap memakai `canReadLearningData` dan `isTeacher`. Kontrak Data API dan kebijakan RLS tetap berlaku.
- Skenario Playwright mencakup pemulihan galat profil, perpindahan halaman tanpa pembacaan ulang peran, keadaan kosong bagi administrator/kepala sekolah/wali, dan penolakan akun pending pada kedua URL.
- `npm run check` lulus pada Node 24.22.3 setelah membatasi paralelisme proses. Tes Playwright terpilih lulus pada desktop dan ponsel dengan API tiruan, Chromium headless, dan server Vite lokal yang dikelola terpisah untuk mengatasi kendala runner Windows. Tes regresi perpindahan halaman gagal pada versi awal dengan satu permintaan peran tambahan. Angka verifikasi ada di [status proyek](PROJECT_STATUS.md).
## Verifikasi independen Modul Ajar (Antigravity) - 6 Desember 2026

- Memeriksa branch `ai/codex-peran-modul` (commit `19a696e`) di worktree `.worktrees/si-stir-antigravity` (`ai/antigravity-qa-modul`). Verdict: **DITERIMA DENGAN CATATAN**.
- `npm run check` komponennya lulus pada Node `v26.13.0`: migrasi (56), CI workflow (5), lint, typecheck, `build:isolated` (konfigurasi sintetis, 37 berkas JS tanpa akun demo), dan **219/219** tes unit/database (`--test-concurrency=2` untuk menghindari OOM PGlite, plus `smoke-production.test.mjs` di luar sandbox). Playwright Modul Ajar dan audit responsif pada `PLAYWRIGHT_PORT=5471` lulus **24/24** (cocok dengan laporan Codex).
- Verifikasi browser pada `127.0.0.1:5470` (API tiruan, data `Data Contoh`) di viewport `1280`, `390`, dan `360` px lulus untuk administrator, kepala sekolah, guru, murid, wali, dan akun `pending` (menu, URL langsung, penyimpanan modul, pemulihan galat profil/jaringan, state kosong, `overflow: 0`, target sentuh `>= 44 px`, drawer `aria-expanded`/`Escape`/fokus, dan label formulir). Temuan: P2 catatan arsitektur `useOwnRole` (pagination tidak refetch peran, tetapi navigasi lintas-rute memicu 1 refetch saat mount ulang) dan P3 titik pemisah `·` menggantung di daftar modul `360`/`390` px. Laporan lengkap di [AUDIT_QA_modul-ajar_2026-12-06.md](qa-logs/AUDIT_QA_modul-ajar_2026-12-06.md).

## Pembacaan peran Modul Ajar (Codex) - 6 Desember 2026

- `/modul-ajar` memakai `useOwnRole`. Perpindahan halaman memakai peran yang sudah dimuat, sementara percobaan ulang dan penyegaran setelah penyimpanan memeriksa peran kembali.
- Skenario browser mencakup pemulihan galat profil, pagination tanpa pembacaan ulang peran, daftar kosong administrator, serta penolakan URL langsung bagi murid, wali, dan akun pending.
- `npm run check` lulus pada Node 24.22.3 dengan paralelisme proses dibatasi. Playwright Modul Ajar dan audit responsif lulus di desktop dan ponsel dengan API tiruan. Dengan server Vite baru, tes regresi gagal pada versi awal karena satu permintaan profil tambahan saat berpindah halaman. Angka verifikasi ada di [status proyek](PROJECT_STATUS.md).

## Laporan wali tercatat Sakit/Izin, bukan Alpa (Claude) - 22 Desember 2026

- Masalah: `review_guardian_absence_report` selalu menulis status `absent` (Alpa) saat guru mengonfirmasi laporan wali, sehingga murid yang sakit dengan pemberitahuan wali terhitung Alpa di rekap.
- Migrasi ke-57 `20261222090000_guardian_absence_kind.sql` (lokal, **belum diterapkan ke produksi**): kolom `guardian_absence_reports.absence_kind` (`sick`/`excused`, bawaan `excused` untuk klien lama; baris lama dibiarkan NULL karena jenisnya tidak diketahui dan laporan terkonfirmasi lama tercatat Alpa; constraint NOT VALID mewajibkan jenis pada baris baru), grant insert kolom itu, dan RPC diganti ke 5 argumen dengan `absence_kind` opsional. Panggilan lama 4 argumen tetap berjalan. Konfirmasi menulis status sesuai jenis akhir dan menyimpannya di laporan; penolakan tidak mengubah jenis maupun absensi.
- Urutan rilis: terapkan migrasi ke produksi **sebelum** deploy frontend, karena frontend baru selalu mengirim `absence_kind`. Absensi lama hasil laporan wali yang tercatat Alpa tidak diubah otomatis; perbaikannya lewat koreksi guru bila diperlukan.
- UI: wali wajib memilih Sakit atau Izin (tanpa nilai bawaan); kartu laporan menampilkan jenis; guru dapat mengganti jenis lewat "Catat sebagai" sebelum konfirmasi.
- Tes: `tests/database.test.mjs` menguji jenis tidak sah ditolak (`23514`, `22023`), penggantian jenis oleh guru, status absensi `sick`, bawaan `excused`, dan wali tidak bisa mengubah jenis setelah kirim. Versi sebelum migrasi gagal (`42703`). Unit `absence-reports.test.mjs` dan Playwright `absence-reports.spec.ts` diperbarui.
- Verifikasi Node 26 di worktree `ai/claude-laporan-wali-jenis`: migrasi 57 berkas OK, CI workflow OK, lint, typecheck, **221/221** tes unit/database, `build:isolated` dengan konfigurasi sintetis OK. Playwright API tiruan: `absence-reports.spec.ts` **14/14** dan `audit-responsive.spec.ts` terpilih **48/48** (desktop + ponsel).

## Migrasi WITH CHECK diterapkan ke produksi dan TOTP dicocokkan (Claude) - 6 Desember 2026

- `20261206090000_explicit_update_with_check.sql` diterapkan ke `rsvoodhdxyrrprqogwop` lewat `supabase db push --remote` setelah job CI `db` (Supabase asli, termasuk `rls_invariants.sql`) lulus pada commit `bbf09c2`. Sesudahnya `db push --dry-run --remote` menyatakan *up to date*, dan kueri katalog tidak lagi menemukan policy UPDATE/ALL tanpa `WITH CHECK`. Advisor keamanan hanya menampilkan 21 RPC `SECURITY DEFINER` yang memang disengaja (sudah diaudit), tanpa temuan baru.
- `supabase config diff` (baca-saja) tidak menunjukkan perbedaan MFA, artinya TOTP di produksi sudah aktif. Karena itu `config.toml` dengan TOTP aktif di-commit. Diff yang sama menunjukkan `site_url`, redirect, konfirmasi email, dan pooler lokal berbeda dari produksi, jadi `config.toml` repo **tidak boleh** di-`config push` utuh.

## CAPTCHA Turnstile siap pakai di login, daftar, dan lupa kata sandi (Claude) - 6 Desember 2026

- `src/components/auth/Captcha.tsx` baru: widget Cloudflare Turnstile yang dimuat hanya bila `VITE_TURNSTILE_SITE_KEY` disetel. Bila kosong, komponen tidak merender apa pun dan formulir berjalan seperti sebelumnya. Token dikirim lewat `captchaToken` ke `signInWithPassword`, `signUp`, dan `resetPasswordForEmail`, lalu widget di-reset setelah setiap percobaan karena token hanya sekali pakai.
- CSP `vercel.json`: `script-src` dan `frame-src` kini mengizinkan `https://challenges.cloudflare.com` (satu-satunya skrip luar). `tests/security-headers.test.mjs` mengunci nilai persisnya.
- Langkah pemilik (akun Cloudflare, site key di Vercel, secret di Supabase, urutannya) ada di [CHECKLIST_PEMILIK.md](CHECKLIST_PEMILIK.md). CAPTCHA di Supabase **belum** diaktifkan.
- Verifikasi pada Node 26: lint dan typecheck lulus, tes header 3/3 lulus. Tes browser login/daftar/pemulihan 34/34 lulus dengan CAPTCHA nonaktif. Jalur aktif diuji sekali di luar suite: Vite dengan site key uji dan skrip Turnstile tiruan. Ketiga endpoint (`/token`, `/recover`, `/signup`) menerima `captcha_token`, dan widget di-reset 3 kali. Belum diuji dengan Turnstile dan Supabase asli.

## Checklist keamanan 20 poin sebelum rilis (Claude) - 6 Desember 2026

- Diperiksa terhadap kode: kunci API (hanya publishable, `guard-env.mjs`), secret Git (gitleaks di CI, `.env*` diabaikan, tak ada `.env` di riwayat), RLS dan hak kolom, auth di server (RLS + RPC `SECURITY DEFINER` yang memeriksa pemanggil), hash kata sandi, batas login, kueri berparameter (supabase-js; `format()` di migrasi memakai `%I`/`%L`/`regclass`), validasi input (constraint DB + form), escape konten (tidak ada `innerHTML`/`dangerouslySetInnerHTML`), unggahan (bucket privat dengan batas ukuran/MIME + cek di klien), header keamanan dan HTTPS (`vercel.json`: CSP, HSTS, `upgrade-insecure-requests`), dependensi (`npm audit --omit=dev` 0 kerentanan; CodeQL, dependency review, npm audit di CI).
- Diperbaiki: dua kueri `select('*')` (`lesson_schedules`, `schedule_proposals`) kini memilih kolom yang dipakai UI saja, sehingga UUID pengguna (`created_by`, `teacher_id`, `author_id`, `decided_by`) tidak lagi dikirim ke browser.
- Belum ada, butuh keputusan pemilik: CAPTCHA pada daftar/masuk/lupa kata sandi (`[auth.captcha]` masih nonaktif; perlu akun Turnstile/hCaptcha, secret di Supabase, dan pelonggaran CSP). Cookie sesi tidak berlaku: supabase-js menyimpan token di `localStorage`, dimitigasi CSP ketat dan logout saat menganggur 30 menit.
- Verifikasi: lint dan typecheck lulus; 22/22 tes browser jadwal lulus pada Node 26.

## `npm test` hemat memori dan tes browser kunci login (Claude) - 6 Desember 2026

- `package.json`: `npm test` kini memakai `--test-concurrency=2`. Sebelumnya kelima berkas tes PGlite (`database`, `hosted-drift-quarantine`, `schema-guards`, `school-configuration`, `security-audit`) berjalan bersamaan dan kehabisan memori di mesin dengan RAM bebas sekitar 1 GB. Dengan dua sekaligus, tes selesai sekitar 26–29 detik, lebih cepat dari mode berurutan (sekitar 51 detik). Job CI `verify` ikut memakai skrip ini.
- `tests/browser/app.spec.ts`: dua skenario baru. (1) Gagal masuk 5 kali mengunci formulir, kunci bertahan setelah muat ulang, terbuka setelah 30 detik (`page.clock`), dan login berhasil menghapus status kunci. (2) Galat 429 dari Supabase mengunci formulir sekitar 1 menit tanpa menampilkan pesan mentah dari server.
- Verifikasi pada Node 24.22.3: `npm run check` lulus (219/219 tes, build lulus). Playwright `app.spec.ts -g login` di desktop dan ponsel lulus 8/8 dengan API tiruan pada port 5391. Uji kunci login dengan Supabase Auth asli belum dijalankan.

## Penataan perubahan belum di-commit 6 Desember (Claude, koordinator) - 6 Desember 2026

- Meninjau semua perubahan di checkout utama `ai/claude-roadmap-2-7` (tiga entri di bawah, ditambah dua yang belum tercatat):
  - **Batas percobaan login** (`src/lib/login-throttle.ts`, `src/app/Login.tsx`, `tests/login-throttle.test.mjs`): sesudah 5 kali gagal, tombol Masuk dikunci 30 detik, lalu dua kali lipat sampai 15 menit. Galat 429 dari Supabase mengunci 60 detik. Status disimpan di `localStorage`, sehingga kegagalan di tab lain ikut terhitung. Ini lapisan UX di atas batas server Supabase, bukan penggantinya.
  - **Kolom eksplisit** pada `select` di `Schedules.tsx` dan `ScheduleProposals.tsx`, menggantikan `*`. Semua kolom dicek ada dan memiliki hak SELECT untuk `authenticated` setelah replay migrasi.
- Migrasi `20261206090000_explicit_update_with_check.sql` kini dibungkus `begin; … commit;` sesuai aturan. Isi `WITH CHECK` sudah dicocokkan dengan `USING` asalnya, jadi perilakunya tidak berubah.
- `supabase/tests/rls_invariants.sql` kini juga dijalankan di `npm test` (`tests/schema-guards.test.mjs`) di atas replay PGlite. Stub `public.rls_auto_enable` di `scripts/lib/replay-migrations.mjs` diberi `search_path` seperti fungsi bawaan Supabase. Tes regresi: bila migrasi WITH CHECK dilepas, tes gagal dan menyebut ketiga policy.
- **Tidak di-commit:** `supabase/config.toml` (TOTP lokal aktif). Perubahan ini masih menunggu keputusan pemilik karena berkasnya bisa sampai ke produksi lewat `supabase config push`.
- Verifikasi pada **Node 24.22.3**: `check-migrations` dan `check-ci` lulus, lint dan typecheck lulus, `node --test --test-concurrency=1` lulus 218/218, `build:isolated` lulus. Setelah tes invarian ditambahkan, `schema-guards` dan `database` lulus 85/85. `npm test` paralel bawaan gagal karena kehabisan memori (sisa RAM mesin sekitar 1 GB dari 7,5 GB), bukan karena kode. Kegagalan "lulus bila dijalankan sendiri" pada entri di bawah berasal dari penyebab yang sama.
- Belum diuji: Playwright untuk kunci login dan service worker (desktop dan ponsel), job CI `db` dengan Supabase asli, dan semua tindakan hosted.

## Kata sandi mode demo disimpan sebagai hash (Claude) - 6 Desember 2026

- Login asli sudah lewat Supabase Auth (kata sandi di-hash bcrypt di server). Satu-satunya tempat kata sandi tersimpan polos adalah mode demo (hanya DEV): `src/lib/demo-auth-core.ts` menyimpannya ke `localStorage` dan membandingkannya apa adanya.
- Kini hanya `password_hash` (PBKDF2-SHA256, 100.000 iterasi, salt acak 16 byte per akun, lewat Web Crypto) yang ditulis ke `localStorage`. Verifikasinya memakai perbandingan waktu-konstan. `getDemoProfiles()` tidak lagi mengembalikan kata sandi maupun hash. Data lama di `localStorage` yang masih berisi kata sandi polos di-hash dan dibersihkan saat pertama dipakai. Pemulihan sesi tidak lagi memerlukan kata sandi.
- `signInDemo`, `updateDemoProfile`, dan `updateDemoPassword` kini async (stub produksi ikut disesuaikan). Belum ada pemanggil di `src/app`.
- Verifikasi: `tests/demo-auth.test.mjs` 7/7 lulus (2 tes baru), lint dan typecheck lulus pada Node 26. Pada `npm test` penuh, 214/218 lulus. Empat yang gagal (`database`, `schema-guards`, `school-configuration`, `security-audit`) lulus bila dijalankan sendiri, dan satu tes smoke juga gagal; semuanya tidak menyentuh berkas demo. `build:isolated` tidak dijalankan.
## Audit dan pengerasan RLS (Claude) - 6 Desember 2026

- Audit baca-saja katalog produksi `rsvoodhdxyrrprqogwop` (advisor keamanan + kueri katalog). Hasilnya: semua tabel `public` ber-RLS, tidak ada hak `anon`, tidak ada hak DELETE/TRUNCATE untuk klien, hak tulis per kolom (kolom `role`, `author_id`, `teacher_id` tidak bisa diubah klien), tidak ada policy `true`/`user_metadata`/`auth.role()`, 21 RPC `SECURITY DEFINER` semuanya ber-`search_path=''` dan memeriksa pemanggil, transisi status dijaga trigger `guard_*`, view `audit_log` ber-`security_invoker`, keempat bucket Storage privat dengan batas ukuran dan MIME.
- Satu-satunya celah: tiga policy UPDATE (`academic_supervisions_update`, `class_materials_update`, `teaching_modules_update`) tanpa `WITH CHECK`. Bukan kebocoran karena PostgreSQL memakai ulang `USING` dan kolom pemiliknya tidak bisa diubah, tetapi kini ditulis eksplisit di migrasi `20261206090000_explicit_update_with_check.sql` (belum diterapkan ke hosted).
- `supabase/tests/rls_invariants.sql` baru: 11 invarian keamanan dicek di job CI `db` agar migrasi berikutnya tidak bisa melonggarkannya tanpa ketahuan. Kueri yang sama dijalankan baca-saja ke produksi dan hanya menemukan tiga policy di atas.
- Verifikasi: 93/93 tes database (replay migrasi di PGlite) lulus pada Node 26. `rls_invariants.sql` sendiri belum dijalankan di Supabase lokal karena CLI/Docker tidak ada di mesin ini; job CI `db` yang akan menjalankannya.

## Cache cangkang aplikasi agar halaman terbuka seketika (Claude) - 6 Desember 2026

- `public/sw.js` (cache `v2`): navigasi kini *stale-while-revalidate*. `index.html` tersimpan langsung ditampilkan, lalu diperbarui di latar belakang, sehingga rilis baru dipakai pada kunjungan berikutnya. Saat `index.html` disimpan, aset entri yang dirujuknya (JS/CSS) ikut di-precache. Font Google (`fonts.googleapis.com`, `fonts.gstatic.com`) di-cache *cache-first* di `si-stir-fonts-v1`. Respons Supabase dan data pribadi tetap tidak pernah di-cache.
- `src/register-sw.ts`: bila cangkang lama merujuk chunk yang sudah hilang setelah deploy (`vite:preloadError`), halaman dimuat ulang sekali. Ada penjaga 10 detik agar tidak terjadi loop.
- Verifikasi: `npm run check` lulus pada Node 26. Uji service worker di browser (luring dan rilis baru) belum dijalankan.

## Pipeline CI/CD tahap 1–5 (Claude) - 5 Desember 2026

- Rancangan di [ARSITEKTUR_CICD.md](ARSITEKTUR_CICD.md), cara pakai dan penyiapan pemilik di [CI_RUNBOOK.md](CI_RUNBOOK.md).
- `verify.yml` diganti `ci.yml`: job `static`, `unit`, `db`, `build`, `e2e` (desktop/ponsel) berjalan paralel dengan path filter untuk perubahan dokumen saja. Gerbang `verify` mempertahankan nama status untuk branch protection. Preview kini diikuti smoke. Variabel fixture dipindah ke job CI agar tidak ikut terbaca `vercel build`.
- Job `db` baru: Supabase lokal (Postgres, Auth, Storage asli), `supabase db lint`, dan `supabase/tests/*.sql`. Sebelumnya migration hanya diuji di PGlite.
- `security.yml` (gitleaks, dependency review, CodeQL, `npm audit` sebagai peringatan), `dependabot.yml`, dan `CODEOWNERS`. Semua action dipin ke SHA commit versi terbaru.
- `release.yml` manual di balik environment `production`. Urutannya: gerbang SHA + `verify`, `db push --dry-run`, migration hanya bila dicentang, deploy `--skip-domain`, smoke, promote, smoke domain, rollback frontend otomatis, lalu GitHub Release.
- `drift.yml` (harian, isi diff tidak dipublikasikan karena repo publik) dan `smoke.yml` (per jam). Keduanya membuka dan menutup issue otomatis.
- `check-ci.mjs` ditulis ulang: aturan umum untuk semua workflow (pin SHA, permissions, larangan `pull_request_target`, secret hosted wajib di balik environment) dan aturan khusus `ci.yml` yang diturunkan dari skrip `check` di `package.json`. Ada tes baru `tests/check-ci.test.mjs`. `smoke-production.mjs` mengirim header `x-vercel-protection-bypass` bila `VERCEL_AUTOMATION_BYPASS_SECRET` disetel, hanya ke aplikasi dan tidak ke Supabase (ada tesnya).
- Verifikasi: `npm run check` lulus pada Node 26 dengan 210/210 tes. Di GitHub, run pertama memunculkan dua masalah yang langsung diperbaiki:
  - gitleaks menandai kunci publishable palsu. Solusinya `.gitleaks.toml` yang mengecualikan hanya nilai fixture persis; aturan bawaan tetap aktif.
  - `supabase db query -f` gagal menjalankan `profiles.sql`, padahal file itu lulus di replay PGlite. Diganti `psql -v ON_ERROR_STOP=1` di container database.
  Commit `7530c51`: CI dan Security hijau semua. `release`, `drift`, `smoke`, dan Preview menunggu penyiapan pemilik. Validasi YAML dengan actionlint tidak dilakukan.

## Audit agen Codex dan sinkronisasi checkout utama (Claude) - 5 Desember 2026

- Automation Codex **Pengembangan SI STIR HEBAT · Tiga Agen** berstatus `ACTIVE` dengan jadwal per jam sejak 3 Desember. Saat audit (sekitar 16.50 WIB) satu putaran sedang berjalan di worktree `codex/si-stir-rekap-terpadu`. Lima worktree Codex di `~/.codex/worktrees/` (branch `codex/si-stir-*`, basis `530f948`) masih berisi perubahan yang belum di-commit pada `AttendanceReport.tsx`, `AccountRelationships.tsx`, dan `tests/browser/app.spec.ts`. Tidak ada yang beririsan dengan berkas 2FA atau notifikasi.
- Kejanggalan yang ditemukan: papan klaim hanya mencatat satu dari lima worktree Codex. Putaran Codex juga menulis dokumen (`IMPLEMENTATION_LOG.md`, `PROJECT_STATUS.md`, panduan dan checklist UAT, `dokumentasi.md`) langsung di checkout utama yang dipakai Claude. Verifikasi Codex berjalan di Node 26, sedangkan `engines` dan CI memakai Node 24 (mesin ini juga hanya punya Node 26). Fitur 2FA TOTP dari 2 Desember belum tercatat di log maupun status.
- Keputusan: disinkronkan, tidak dihentikan. Proses Codex tidak dimatikan dan konfigurasi automation tidak diubah. Seluruh pekerjaan di checkout utama di-commit agar tidak tertimpa diam-diam, klaim Claude diperbarui, dan permintaan untuk Codex dicatat di [papan koordinasi](AI_COORDINATION.md). Menjeda automation tetap keputusan pemilik.
- `supabase/config.toml` (TOTP lokal diaktifkan) sengaja belum di-commit. Berkas ini bisa sampai ke produksi lewat `supabase config push`, jadi menunggu keputusan pemilik.

## Verifikasi dua langkah TOTP dan perbaikan gerbang sesi (Claude) - 5 Desember 2026

- Fitur (berkas bertanggal 2 Desember yang belum pernah di-commit atau dicatat): kartu **Verifikasi dua langkah** di `/akun` untuk aktivasi lewat QR aplikasi autentikator, konfirmasi kode 6 angka, dan mematikan dengan konfirmasi. `TwoFactorGate` menahan halaman terlindungi sampai akun ber-2FA memasukkan kode (sesi `aal1` → `aal2`). Fitur memakai Supabase Auth MFA, dan rahasia TOTP tidak disimpan aplikasi. Gerbang ini lapisan tampilan, sedangkan data tetap dijaga RLS. Tes unit ada di `tests/two-factor.test.mjs`.
- Perbaikan: gerbang sebelumnya diberi `key` access token. Akibatnya setiap perpanjangan token otomatis (sekitar tiap jam) dan aktivasi 2FA membongkar seluruh halaman terlindungi dan menghapus isian formulir yang belum disimpan. Kini gerbang di-key per akun dan memeriksa ulang tingkat sesi saat token berganti tanpa remount.
- Tes regresi baru di `audit-session.spec.ts` meniru perpanjangan token dari tab lain lewat storage dan BroadcastChannel, jalur yang sama dengan supabase-js. Tes memastikan halaman tidak di-remount dan layar pemeriksaan 2FA tidak muncul. Tes ini gagal ketika perbaikan dibatalkan sementara dan lulus setelah perbaikan dipulihkan.
- Belum diperiksa: status TOTP di project produksi (dashboard Supabase → Authentication → Multi-Factor) dan UAT 2FA dengan akun sekolah.
- Verifikasi lokal dengan Node 26 dan API tiruan: `npm run check` lulus (55 migration, lint, tipe, **203/203** tes, build terisolasi). `npm run build` dengan konfigurasi sintetis lulus. Suite browser penuh **506/506** lulus (16,6 menit, desktop + ponsel). CI `verify` dengan Node 24 berjalan saat push.

## Skenario UAT batas rekap (Codex) - 5 Desember 2026

- Menyelaraskan GR-06 dan G-06 untuk membandingkan tabel, CSV, serta XLSX pada rentang 31 hari inklusif. Skenario juga memeriksa penolakan rentang 32 hari.
- Tes unit rekap lulus. Skenario dengan akun uji staging belum dijalankan.

## Galat filter rekap absensi (Codex) - 5 Desember 2026

- Perubahan kelas atau tanggal kini membersihkan galat dan hasil rekap dari filter sebelumnya. Validasi dan pemuatan berjalan ketika pengguna memilih **Tampilkan rekap**.
- Tinjauan independen, `npm run check`, dan tes browser terkait dengan API tiruan lulus pada worktree `codex/si-stir-rekap-filter`. Hasil UAT staging masih terbuka.

## Pasangan rute untuk UAT lima peran (Codex) - 4 Desember 2026

- Skenario SEC-01 dan X-01 kini meminta penguji membuka rute yang diizinkan dan rute yang dibatasi dalam sesi yang sama. Hasil dapat dicatat dengan alias peran, perangkat, rute, dan hasil UI.
- Tes browser terpilih untuk penautan akun dan rekap akademik lulus dengan API tiruan. Matriks lengkap masih menunggu kandidat staging dan akun uji.

## Skenario UAT aktivasi akun (Codex) - 4 Desember 2026

- Menambahkan skenario aktivasi dua langkah untuk pendaftar sintetis P-AKT, dengan akun P terpisah untuk pemeriksaan akses akun menunggu. Playwright akun sekolah lulus pada desktop dan ponsel dengan API tiruan. UAT staging masih terbuka.

## Regresi status kosong pada rekap (Codex) - 4 Desember 2026

- Memperketat tes browser rekap agar memeriksa nilai di kolom Alpa, Belum diisi, dan Catatan terlihat pada baris dengan status kosong. Perubahan tersedia di worktree `codex/si-stir-rekap-unmarked`.
- `npm run check` lulus pada worktree terpisah. Playwright desktop dan ponsel dengan API tiruan lulus. Tinjauan independen mencocokkan nilai dan urutan kolom.

## Bukti kesiapan UAT (Codex) - 3 Desember 2026

- Menambah tabel kandidat di checklist UAT untuk mencatat target, revisi, migrasi dan akun sintetis. Membedakan skenario terblokir, hasil gagal, dan bukti API tiruan.
- Pemeriksaan urutan migrasi lokal lulus. Validasi target staging dan pelaksanaan UAT akun sekolah masih terbuka.

## Regresi ekspor rekap absensi (Codex) - 3 Desember 2026

- Tes Playwright pemuatan rekap yang gagal sebagian kini memeriksa tombol ekspor Excel bersama CSV, di worktree `codex/si-stir-rekap-xlsx`. Pemeriksaan menjaga agar laporan yang belum lengkap tidak bisa diunduh.
- `npm run check` dan kedua skenario Playwright API tiruan lulus pada Node 26. UAT akun sekolah masih terbuka.

## Jadwal pengembangan dan dokumentasi perawatan (Codex) - 3 Desember 2026

- Mengaktifkan putaran pengembangan per jam untuk tiga profil Codex. Putaran awal mengidentifikasi konsolidasi `useOwnRole` pada Tautan akun dan celah pemeriksaan ekspor Excel saat pemuatan rekap gagal sebagian.
- Menambahkan `dokumentasi.md` untuk struktur aplikasi, peran agen, perawatan, verifikasi, dan prioritas UAT. Menyelaraskan catatan rilis penautan akun dan mendokumentasikan kontrak pencarian akun. Pemeriksaan urutan migrasi lokal lulus.
- Halaman Tautan akun pada branch lokal `codex/si-stir-hebat-putaran-awal` memakai `useOwnRole`. Review independen memeriksa akses administrator, galat pemuatan profil, dan reset formulir saat akun berganti. `npm run check` dan skenario Playwright penautan lulus. Detail pemeriksaan dicatat di status proyek.

## Kantor Agen dan persiapan UAT (Codex) - 3 Desember 2026

- `tools/agent-office/` menyajikan panel kantor lokal dengan animasi status dan riwayat pembaruan tiga agen. Profil proyek mengirim pembaruan pada awal, perubahan tahap, dan akhir tugas. Penyimpanan aktivitas bersifat lokal dan diabaikan Git.
- Tiga agen meninjau alur lima peran, kesiapan akun uji, serta absensi. Panduan dan checklist UAT diselaraskan dengan UI dokumen sekolah dan mencakup ekspor XLSX, sinkronisasi offline, serta lampiran laporan wali.
- Panel diverifikasi di browser dengan pembaruan riil dan filter per agen. Hasil tes lokal tercatat di `PROJECT_STATUS.md`. UAT akun sekolah masih terbuka.

## Kesiapan trafik 100.000 pengunjung (Claude) - 2 Desember 2026

- Audit: beranda statis (tanpa kueri database); header live terverifikasi dengan `curl` (`/` `max-age=0, must-revalidate` + `X-Vercel-Cache: HIT`; `/assets/*` immutable 1 tahun, Brotli, HIT; `/sw.js` `no-cache`). `vercel.json` tidak diubah.
- `use-unread-notifications.ts`: muat ulang jumlah belum dibaca dari pindah halaman/fokus/kembali ke tab dibatasi sekali per 30 detik; peristiwa `notificationsChangedEvent` tetap memaksa muat ulang; kegagalan atau pembatalan membuka kembali jeda.
- `docs/INFRA_SCALING_CACHE_DB.md` ditulis ulang: DNS domain sendiri, batas laju Auth per IP (Wi-Fi sekolah), SMTP, paket Supabase/Vercel. Tidak ada perubahan hosted.
- Verifikasi: `npm run check` OK; Playwright `notifications`, `assessment-notifications`, `habits`, `app` **300/300**.

## Deploy ke project Supabase baru (Claude) - 1 Desember 2026

- Vercel (`mario-4053/si-stir-hebat`, tidak terhubung Git, deploy dari CLI): dua variabel Production `VITE_SUPABASE_*` diganti dari `.env.local` (project `rsvoodhdxyrrprqogwop`, diperiksa dulu dengan `npm run check:supabase`) tanpa mencetak nilai; `vercel deploy --prod` dari commit `6466d72`. Bundel live kini berisi `rsvoodhdxyrrprqogwop.supabase.co` (sebelumnya `ysworvoaqqwppwcrnmqk`); `/login`, `/kata-sandi`, `/tautan-akun` HTTP 200.
- Auth produksi: `site_url` dan `additional_redirect_urls` (domain Vercel `/login` dan `/kata-sandi`, serta `127.0.0.1`/`localhost` port 5173 dan 4173) didorong lewat `supabase config push` dengan `config.toml` minimal di luar repo. `config diff` sebelumnya hanya menunjukkan dua properti itu; 9 properti `remote_only` (mis. konfirmasi email, MFA TOTP) tidak diubah.
- `vercel link` sempat menambah `.env*` ke `.gitignore` (akan mengabaikan `.env.example`) dan `VERCEL_OIDC_TOKEN` ke `.env.local`; keduanya dikembalikan. Folder `.vercel/` tetap diabaikan Git.

## Perbaikan penautan akun (Claude) - 1 Desember 2026

Branch `ai/claude-roadmap-2-7`. Migration ke-55 `20261201100000_admin_account_lookup.sql` **diterapkan** ke produksi `rsvoodhdxyrrprqogwop` pada 1 Desember 2026 atas persetujuan pemilik (`supabase db push --remote`, dry-run lebih dulu hanya berisi migration ini).

- Bug: `/tautan-akun` membaca `profiles` milik akun lain sebelum menyimpan, padahal RLS `profiles_read_self` hanya membuka baris sendiri (juga untuk admin). Di database nyata setiap penautan berhenti dengan "ID akun harus berperan sebagai ...". Tes browser lolos karena mock `/profiles` mengembalikan profil untuk filter `id` apa pun.
- RPC baru `find_school_account(lookup_email)` (SECURITY DEFINER, `search_path=''`, admin saja lewat `require_administrator`): satu akun berdasarkan email terverifikasi yang persis sama (tanpa pencarian sebagian), mengembalikan ID, nama, email, peran. RLS `profiles` tidak diubah.
- `AccountRelationships.tsx`: kolom "ID akun" (UUID) diganti "Email akun"; pembacaan `profiles` orang lain dihapus; kecocokan peran diputuskan server oleh `set_account_relationship` (23514) dengan pesan yang lebih jelas. Dialog konfirmasi menampilkan data registri, nama, email, dan peran akun, plus peringatan bila peran tidak cocok.
- `SchoolAccounts.tsx`: setelah aktivasi guru/murid/wali muncul tombol "Tautkan ke data guru/murid/anak" yang membuka `/tautan-akun` dengan jenis dan email terisi (lewat state router, bukan URL). Kepala sekolah tidak mendapat tombol.
- Tes: PGlite baru (admin tetap hanya membaca profil sendiri; pencarian email persis/terverifikasi; kepsek/guru/anon ditolak; tautan guru, murid, wali berhasil dan akun tertaut membaca registrinya). Mock `/profiles` di `app.spec.ts` kini mengikuti RLS; dua tes penautan ditulis ulang (memastikan tidak ada pembacaan profil lain) dan tes serah terima di `school-accounts.spec.ts`.
- Verifikasi (Node 26): `check-migrations` 55 berkas OK, lint, typecheck, `npm test` **199/199**, `build:isolated` OK. Browser: `app.spec.ts` + `school-accounts.spec.ts` **272/272**, `audit-responsive` untuk `/tautan-akun` dan `/akun` admin 4/4. Suite browser penuh tidak dijalankan. Belum diuji dengan akun nyata.
- Verifikasi produksi (read-only): `migration list` Local = Remote 55; `find_school_account` SECURITY DEFINER, `search_path=""`, `anon` tanpa EXECUTE, `authenticated` EXECUTE, berketerangan. Security Advisor: WARN 0029 naik dari 20 ke 21 karena fungsi ini (disengaja, admin diperiksa di dalam fungsi).

## Perapian dan dokumentasi database (Claude) - 1 Desember 2026

Branch `ai/claude-roadmap-2-7`. Migration ke-54, belum diterapkan ke produksi.

- Audit read-only produksi lewat MCP Supabase: 53 migration = lokal, 57 tabel ber-RLS dan ber-PK, semua FK berindeks, `anon` tanpa EXECUTE RPC. Kekurangan: tidak ada satu pun COMMENT tabel/kolom, `updated_at` tidak diperbarui otomatis pada tabel yang diubah langsung lewat PostgREST, dan 2 kebijakan permissive ganda (Advisor 0006).
- `20261201090000_schema_documentation_and_tidy.sql`: COMMENT untuk schema, 57 tabel, seluruh 485 kolom (khusus domain + pengisi kolom umum/FK), dan 20 RPC SECURITY DEFINER beserta peran yang diizinkan; trigger `zz_touch_updated_at` di semua tabel ber-`updated_at`; gabung `habits_update`+`habits_validate` dan `people_read`+`students_assigned_teacher_read` (akses tetap sama karena permissive = OR).
- Tes baru di `tests/database.test.mjs`: gagal bila ada tabel/kolom `public` tanpa COMMENT, tabel ber-`updated_at` tanpa trigger, atau kebijakan ganda di dua tabel tersebut.
- `docs/ARSITEKTUR_DATABASE.md` ditulis ulang: angka terkini, ERD lengkap, 4 tabel yang belum tercantum (`account_identity_verifications`, `security_audit_events`, `student_data_change_requests/_events`), tabel konvensi kolom, dan alasan RPC SECURITY DEFINER.
- Verifikasi: `check-migrations` 54 berkas OK, `node --test tests/database.test.mjs` 80/80, `npm test` 198/198. Lint/typecheck/build dan suite browser tidak dijalankan (tidak ada perubahan frontend).

## Tampilan ponsel menyeluruh (Claude) - 29 November 2026

Branch `ai/copilot-fix-browser-alerts`, belum di-commit. Hanya frontend; tanpa migration.

- Audit 31 rute (publik, admin, kepsek, guru, wali, murid) di layar 360 px: tidak ada luapan horizontal. Masalah yang ditemukan: label bilah bawah terpotong, menu "Lainnya" menggantung setengah layar, banyak kolom form di bawah 44 px, dan font 14 px di Jadwal yang memicu zoom otomatis iOS.
- `Header.tsx`: bilah bawah dan menu "Lainnya" kini berikon (lucide). Bilah bawah memakai label ringkas (Dasbor, Sekolah, Pengguna, dll.) dengan label lengkap tetap tersedia untuk pembaca layar. Ikon tidak ditampilkan di sidebar desktop.
- `Header.css`: menu "Lainnya" di layar < 1000 px menjadi lembar bawah (bottom sheet) dua kolom dengan pegangan dan judul lengket; badge notifikasi pindah ke pojok ikon.
- `global.css` (<= 760 px): input/select/textarea minimal 16 px dan 44 px tinggi; `overflow-x: clip` pada body.
- `Schedules.tsx`: paginasi jadwal memakai `.pagination` seperti halaman lain.
- Audit lanjutan di 320 px dan 768 px (5 peran, 29 rute): tidak ada luapan horizontal. Dua temuan diperbaiki: label "Pengguna" terpotong di 320 px (huruf label 10 px di <= 359 px) dan menu "Lainnya" dua kolom memotong kata di tengah (satu kolom di < 375 px).
- Kegagalan `audit-session` sebelumnya (mock belum menjawab `GET /rest/v1/teachers` dari `RoleProfile.tsx`) sudah tertutup oleh mock `/teachers` di `tests/browser/audit-session.spec.ts`; file itu lulus 26/26 bersama `absence-reports`.

## Pengajuan perubahan data oleh murid (Claude) - 29 November 2026

Sudah di `main` (commit `e832a1f`). Migration `20261129120000_student_data_change_requests.sql` dan `20261129130000_merge_admin_principal_read_policies.sql` **diterapkan** ke produksi `rsvoodhdxyrrprqogwop` pada 29 November 2026 (`supabase db push --remote`).

- Tabel `student_data_change_requests` dan `student_data_change_events`. Semua tulisan lewat RPC `submit_` / `cancel_` / `review_student_data_change` (security definer, `search_path=''`). Rincian di [API_CONTRACT.md](API_CONTRACT.md).
- Murid mengajukan perbaikan nama, kelas, atau data lain dan dapat membatalkan selama masih menunggu. Administrator meninjau. Persetujuan nama langsung mengganti `students.name`; kelas dan data lain tetap diubah manual di Data Sekolah.
- Halaman `/perubahan-data` (`src/features/data-changes/`): formulir dan riwayat untuk murid (bahasa *kamu*), antrean "Menunggu / Semua riwayat" untuk admin. Penolakan wajib bercatatan; persetujuan nama memakai dialog konfirmasi. Peran lain melihat keterangan tanpa permintaan data.
- Tautan: kartu profil murid ("Ajukan perubahan data"), kartu profil dan pusat layanan admin, menu admin "Perubahan data", dan notifikasi (`/perubahan-data`). Audit log memuat modul "Perubahan data murid".
- Tes: blok database baru di `tests/database.test.mjs` (hak tiap peran, validasi, satu pengajuan terbuka, konflik revisi, penerapan nama, notifikasi, audit), `tests/data-changes.test.mjs` (3), tambahan `tests/notifications.test.mjs`, dan `tests/browser/data-changes.spec.ts` (5 skenario x desktop/ponsel: 10/10).
- Catatan: selama pekerjaan ini muncul migration `20261129130000_merge_admin_principal_read_policies.sql` dari proses lain. Isinya tidak berbenturan (hanya `deletion_requests`/`retention_policies`), dan urutan timestamp sudah valid.

## Halaman profil per peran (Claude) - 29 November 2026

Branch `ai/copilot-fix-browser-alerts`, belum di-commit. **Tanpa migration**: semua data dibaca lewat RLS/RPC yang sudah ada.

- `/akun` kini menjadi halaman profil per peran. Kepala halaman menampilkan avatar inisial, nama dari `profiles.full_name`, label peran, serta karakter dan sifat ruang dari `role-persona.ts`. Aksen warna mengikuti peran (murid pink, wali biru muda, guru lila, kepsek/admin netral).
- Kartu baru `src/app/profile/RoleProfile.tsx` berisi data sesuai peran:
  - Guru: nama dan kode registri, status, serta penugasan aktif (kelas · mapel) dari `teachers` milik sendiri dan `teacher_assignments`.
  - Murid: nama, nomor murid, kelas aktif, dan tahun ajaran dari `students` milik sendiri dan `class_enrollments`. Teks memakai sapaan *kamu*.
  - Orang tua/wali: ananda terverifikasi dan ringkasan kehadiran dari RPC `guardian_attendance` (tabel `students` tidak dibaca langsung).
  - Admin/kepsek: jumlah murid, guru, dan kelas aktif dari RPC `dashboard_overview`.
  - Akun `pending` tidak mendapat kartu peran.
- Setiap kartu memuat catatan cara mengajukan perbaikan data (PRD: murid "mengajukan perubahan data") dan pintasan yang disaring dengan fungsi izin di `utils/permissions.ts`. Pengajuan perubahan data masih berupa arahan ke wali kelas/administrator. Alur pengajuan di dalam aplikasi butuh tabel dan migration baru, jadi belum dibuat.
- Formulir nama: tombol *Simpan nama* tidak lagi dinonaktifkan sebelum diklik (memakai panduan UX "Submit Button Not Pre-Disabled"). Nama yang tidak berubah kini memunculkan pesan "Tidak ada perubahan nama.", dan ada teks bantuan di bawah kolom.
- Logika murni ada di `src/app/profile/role-profile.ts`. Tes: `tests/role-profile.test.mjs` (6 tes) dan 5 tes browser baru di `app.spec.ts`: guru, murid, wali, admin di layar 360 px, dan kegagalan data peran. Mock `mockSchool` kini juga menjawab `guardian_attendance` dengan `[]`, dan mock ketat `audit-session.spec.ts` menjawab `teachers` dengan `[]`.
- Verifikasi: lint, typecheck, 193/193 tes unit, `build:isolated` EXIT 0. Suite browser penuh 487/492; 4 kegagalan mock `audit-session` sudah diperbaiki (diulang 26/26), 1 `school-documents` ponsel flaky.
- Referensi: PRD §4 (guru mengelola profil, murid melihat profil dan mengajukan perubahan, wali melihat profil anak), UI/UX Blueprint §4 dan §6, serta RBAC "profil sendiri". Pola eksternal: tampilan profil per peran dan hak lihat/ubah per kolom (Blackbaud, openSIS), serta kolom baca-saja disertai jalur permintaan perubahan.

## Notifikasi 7 Kebiasaan, lampiran materi/laporan wali, token CSS (Claude) - 29 November 2026

Branch `ai/claude-roadmap-2-7`, belum di-commit. Dua migration lokal baru, **belum diterapkan** ke produksi `rsvoodhdxyrrprqogwop`.

- `20261129100000_habit_notifications.sql`: kategori `habit`, tipe referensi `habit_record`. Wali mengisi/menyunting catatan (status `pending`) -> guru yang ditugaskan di kelas aktif murid. Guru memvalidasi -> murid berakun aktif dan wali terverifikasi. `event_key` memuat revisi; pelaku tidak menerima notifikasinya sendiri; isi tanpa nama anak atau catatan. Pusat notifikasi menampilkan kategori "7 Kebiasaan" dengan tautan ke `/kebiasaan`.
- `20261129110000_material_and_absence_attachments.sql`: bucket privat `class-material-files` (10 MB; PDF/JPEG/PNG/DOCX/PPTX/XLSX) dan `absence-report-files` (5 MB; PDF/JPEG/PNG). Nama objek `<id sumber>/<uuid>-<nama aman>`. Baca mengikuti RLS baris sumber. Tulis/hapus: guru penulis selama materi masih draf; wali pengirim selama laporan masih `submitted`.
- Komponen umum `src/components/ui/Attachments.tsx` (dibuka lewat tombol, maksimal 10 berkas) dipakai di kartu materi/tugas dan kartu laporan ketidakhadiran.
- Token desain disatukan di `src/styles/tokens.css` (dimuat pertama). Blok `:root` di `global.css`, `theme-playful.css`, dan `motion-modern.css` dihapus; nilai token sama dengan nilai akhir cascade lama.
- Tes: tes database notifikasi kebiasaan dan lampiran (storage), unit tes tautan notifikasi. `npm run check` EXIT 0 (51 migration, 187/187).
- Tes browser (app, audit-responsive, absence-reports, habits, notifications, assessment-notifications; desktop + ponsel): 427/428. Satu kegagalan `assessment-notifications` ponsel (lonceng admin) lulus 12/12 saat berkasnya diulang, jadi kemungkinan flaky. Suite penuh belum dijalankan.
- Google Drive/Sheets dan WhatsApp Business API **tidak dikerjakan**: perlu akun, kredensial, dan penyimpanan token di server (Edge Function) yang diputuskan pemilik.

## Persona ruang peran (Claude) - 26 November 2026

Branch `ai/claude-roadmap-2-7`, belum di-commit. Tanpa migration.

- Modul baru `src/app/dashboard/role-persona.ts` menjadi satu sumber karakter tiap ruang: nama karakter, lambang lucide, tiga sifat, sapaan, teks pembuka, kartu ruang, motto, dan teks panel pintasan. Ternary bertingkat di `Dashboard.tsx` dihapus.
- Murid *Si Penjelajah* (`Backpack`), Guru *Si Penggerak* (`NotebookPen`), Orang tua *Si Pendamping* (`HandHeart`), Kepala sekolah *Si Nakhoda* (`Compass`), Admin *Si Penjaga Sistem* (`ServerCog`). Kartu ruang menampilkan lambang dan sifat dengan aksen warna per peran (`school-theme.css`). Admin kini juga punya identitas visual.
- Nada bahasa diseragamkan: guru memakai *Anda* (sebelumnya campur *-mu*), orang tua *Bapak/Ibu* dan *ananda*, kepala sekolah *Bapak/Ibu*. Kicker huruf kapital semua diganti nama karakter.
- `personaFor` memakai `Object.hasOwn`, sehingga peran seperti `toString` tidak dianggap valid.
- Panduan: `docs/PANDUAN_PERSONA_RUANG.md`. Tes: `tests/role-persona.test.mjs` (4 tes) dan 5 tes browser "space shows its own character and voice".

## Verifikasi akun dua langkah dan lonceng pendaftar (Claude) - 26 November 2026

Branch `ai/claude-roadmap-2-7`, belum di-commit. Migration lokal baru, **belum diterapkan** ke produksi `rsvoodhdxyrrprqogwop`.

- Migration `20261126100000_account_two_step_verification.sql`:
  - `profiles.requested_role`: peran yang dipilih pendaftar di formulir daftar. Hanya keterangan untuk admin, tidak memberi akses. Nilai `administrator` atau nilai asing diabaikan.
  - Langkah 1 `verify_school_account_identity(akun, peran)`: admin mencatat bahwa identitas cocok dengan data sekolah untuk satu peran (tabel `account_identity_verifications`, baca khusus admin). `reset_school_account_verification` membatalkannya.
  - Langkah 2 `assign_school_role` kini menolak (SQLSTATE `55000`) bila langkah 1 belum dilakukan untuk peran yang sama. Catatan langkah 1 dihapus setelah aktivasi; jejak tetap di `profile_role_changes`.
  - Notifikasi kategori `account`: semua administrator diberi tahu sekali saat pendaftar memverifikasi email (trigger pada `auth.users`), dan pemilik akun diberi tahu saat akunnya aktif.
  - `list_pending_school_accounts` mengembalikan `requested_role`, `verified_role`, `verified_at`.
- Frontend: tombol lonceng administrator di header (`PendingAccountsBell`, jumlah pendaftar menunggu, daftar 5 teratas, muat ulang tiap 60 detik saat tab aktif). Halaman Akun sekolah memakai panel dua langkah dengan daftar periksa identitas per peran; tautan `?akun=<id>` membuka pendaftar tertentu. Formulir daftar mengirim `requested_role`. Pusat notifikasi menampilkan kategori Akun dengan tautan "Verifikasi pendaftar".
- Tes: tes database aktivasi diperbarui (langkah 2 ditolak sebelum langkah 1) dan tes baru dua langkah + notifikasi. Tes browser baru `tests/browser/school-accounts.spec.ts`. Mock `list_pending_school_accounts` ditambahkan ke tes admin yang ada.
- `npm run check` EXIT 0 (48 migration, 179/179 tes, build 1.819 modul). Suite browser penuh 459/460; satu timeout flaky di `audit-responsive` guru `/kebiasaan` ponsel, lulus 3× saat diulang.

## useOwnRole di empat halaman (Claude) - 26 November 2026

Branch `ai/claude-roadmap-2-7`, belum di-commit.

- Pengumuman, Jurnal, Jadwal, dan Dokumen sekolah memakai `useOwnRole` dan tidak lagi mengambil `profiles.role` sendiri. Peran kini diambil sekali per halaman, tidak diulang di setiap ganti halaman, filter, atau setelah simpan.
- Kalau pengambilan peran gagal, halaman menampilkan galat yang sama seperti sebelumnya, dan tombol "Coba lagi" juga mengulang pengambilan peran.
- `npm run check` EXIT 0, 178/178 tes. Tes browser keempat halaman 78/78, suite penuh 456/456.

## Notifikasi otomatis tahap 2 (Claude) - 26 November 2026

Branch `ai/claude-roadmap-2-7`, belum di-commit. Migration lokal baru, **belum diterapkan** ke produksi `rsvoodhdxyrrprqogwop`.

- Migration `20261126090000_notification_fanout_learning_attendance.sql` menambah pemicu notifikasi otomatis (trigger `school_private.notify_school_event_v2`):
  - materi/tugas kelas terbit → murid aktif di kelas dan wali terverifikasi (sekali saat terbit, tidak saat diarsipkan);
  - umpan balik tugas terbit → murid dan wali terverifikasi;
  - laporan ketidakhadiran dikonfirmasi/ditolak → wali pengirim;
  - pengajuan koreksi absensi guru → kepala sekolah; keputusannya → guru pengaju;
  - usulan perubahan jadwal → administrator; keputusannya → guru pengusul.
- Kategori baru `learning`, `teacher_attendance`, `schedule` dan `reference_type` baru. Judul/isi notifikasi tetap umum; isi sumber (umpan balik, catatan guru, alasan) tidak disalin. Event key unik mencegah notifikasi ganda saat RPC diulang.
- Frontend: tipe di `src/features/notifications/api` dan label kategori di Pusat notifikasi.
- Tes: assertion penerima dan judul ditambahkan di tes database jadwal, tugas, umpan balik, materi, laporan wali, dan absensi guru. `npm run check` EXIT 0 (47 migration, 178/178 tes, build 1.817 modul). Tes browser notifikasi 6/6 lulus. Suite browser penuh belum dijalankan ulang.

## Personalisasi ruang guru, kepala sekolah, orang tua, admin, dan murid (Claude) - 25 November 2026

Branch `ai/claude-roadmap-2-7`, belum di-commit. Tanpa migration, tanpa perubahan hosted.

- Panel **Pintasan saya** di ruang guru, kepala sekolah, orang tua, dan admin (`src/app/dashboard/PersonalizedShortcuts.tsx`). Isinya:
  - sapaan sesuai jam WIB dan tanggal hari ini;
  - hingga 6 layanan yang disematkan dan bisa diurutkan ulang;
  - pintasan awal per peran (guru: absensi/jurnal/materi/tugas; kepsek: supervisi/modul ajar/absensi guru/dokumen; orang tua: kehadiran anak/laporan izin/tugas/komunikasi; admin: akun sekolah/tautan akun/data sekolah/pengumuman);
  - daftar 3 layanan terakhir dibuka.
- Ruang murid memakai panel yang sama dengan bahasa "kamu" (judul **Pintasanku**, `tone="student"`), pintasan awal materi/tugas/jadwal/asesmen, dan aksen ungu-pink ruang murid.
- Preferensi disimpan di `localStorage` per akun dan per peran (`si-stir:ruang:<peran>:<userId>`, `personalization.ts`). Ini hanya preferensi tampilan. Isinya selalu disaring ulang terhadap layanan yang diizinkan peran, jadi jalur luar atau hasil rekayasa tidak pernah ditampilkan. Otorisasi tetap di RLS.
- Tes baru: `tests/dashboard-personalization.test.mjs` (8 tes) dan 6 tes browser × 2 viewport (atur, urutkan, simpan setelah muat ulang, riwayat, tolak isi rekayasa). `npm run check` EXIT 0 dengan 178/178 tes; tes browser terkait dashboard 34/34 lulus. Suite browser penuh belum dijalankan ulang.

## Migration ke produksi baru (pemilik) - 25 November 2026

- Pemilik menjalankan `npx supabase db push` ke project `rsvoodhdxyrrprqogwop`. Ke-46 migration (`20261110075255` sampai `20261125090200`) diterapkan ke database kosong tanpa error.
- Claude menjalankan `npx supabase migration list` (read-only) dan hasilnya Local = Remote untuk ke-46 migration. Keputusan dicatat sebagai D13. PROJECT_STATUS, AI_COORDINATION, dan AGENTS.md sudah diperbarui.
- Belum dijalankan: Security/Performance Advisor, leaked password protection, administrator pertama, redirect URL Auth, UAT, dan env Vercel untuk project baru.

## Roadmap perbaikan 2–7 (Claude) - 25 November 2026

Branch `ai/claude-roadmap-2-7`, belum di-commit. Tidak ada perubahan hosted, deploy, atau push.

- **Repo dan dokumen:** 10 branch lokal yang sudah di-merge dihapus dengan `git branch -d`; branch yang belum di-merge tetap ada. 21 dokumen bertanggal, `PROGRESS.md`, `files.zip`, `si-stir-hebat.mdc`, serta riwayat panjang PROJECT_STATUS dan AI_COORDINATION dipindah ke `docs/archive/` dan tautannya diperbarui. Log Kilo di root dipindah ke `.arsip-lokal/` (diabaikan Git). Ditambahkan `docs/README.md` (indeks), PROJECT_STATUS ringkas, papan koordinasi baru, dan `.nvmrc` (Node 24). Baseline angka di AGENTS.md diganti rujukan ke PROJECT_STATUS.
- **Database (lokal saja):**
  - `20261121085900_quarantine_hosted_config_drift` memindahkan enam tabel konfigurasi yang drift ke schema `drift_archive` tanpa menghapus data. Di database bersih, migration ini tidak melakukan apa-apa.
  - `20261125090000_foreign_key_indexes` menambah index untuk 20 FK.
  - `20261125090100_security_audit_and_sessions` menambah `security_audit_events`, RPC `record_auth_event`/`admin_revoke_sessions`/`audit_actor_names`, dan view `audit_log`.
  - `20261125090200_school_whatsapp_contact` menambah `school_settings.whatsapp_number`.
  - `scripts/check-supabase.mjs` kini juga memeriksa tabel konfigurasi.
- **Keamanan:** `vercel.json` memasang CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, HSTS, dan COOP. `vite preview` memakai header yang sama. Chromium terhadap preview build sintetis: tidak ada pelanggaran CSP di beranda/login. S-02 dinyatakan tertutup karena tes Storage sudah ada.
- **Fitur PRD:**
  - Logout otomatis setelah 30 menit tanpa aktivitas, dengan peringatan 1 menit sebelumnya.
  - Tombol "Keluar dari semua perangkat".
  - Pencatatan login/logout.
  - Halaman `/audit` untuk administrator/kepala sekolah, termasuk pencabutan sesi oleh administrator.
  - Antrean absensi offline dengan deteksi duplikat/konflik, plus service worker cangkang aplikasi. Muat ulang offline sudah terverifikasi di Chromium.
  - Tombol WhatsApp sekolah di ruang keluarga.
- **Refactor:** `Dashboard.tsx` (434 baris) dipecah menjadi `src/app/dashboard/*` dengan satu `ServiceCard`; HTML keluaran tetap sama. Hook `useOwnRole` dibuat untuk halaman baru. 37 aturan CSS mati dihapus memakai postcss.
- **Tes baru:** `hosted-drift-quarantine`, `schema-guards`, `security-audit`, `security-headers`, `offline-queue`, serta validasi WhatsApp di `master`. `npm run check` EXIT 0 dengan 170/170 tes; suite browser penuh 444/444. Ditemukan dan diperbaiki dua bug saat pengujian: pesan antrean offline tertinggal setelah dibuang, dan race antara transition `navigate()` React Router dan redirect `ProtectedRoute` yang menghapus pesan logout otomatis (kini alasan logout disimpan di sessionStorage).

## Tema ceria dan perbaikan tes - 25 November 2026

- Menambahkan `src/styles/theme-playful.css` (dimuat terakhir) dengan bingkai tebal, bayangan keras, tombol/tab pil, latar bertitik, header kapsul untuk halaman publik, pita miring beranda, chip label, lencana nomor, dan footer ungu. Font judul Poppins, navigasi/tombol Montserrat, isi tetap Inter. Rincian referensi di `docs/UI_REFERENSI_NOTES.md`.
- Memperbaiki sidebar desktop yang membungkus menu ke kolom kedua yang terpotong (`flex-wrap: nowrap`), label peran dashboard yang kontrasnya rendah, ilustrasi hero ponsel yang menimpa teks, dan ruang kosong di bawah footer bagi tamu.
- Sebelumnya hari ini: efek hover tombol dibatasi ke `@media (hover: hover)`, drawer navigasi memfokuskan tombol Tutup, dan 17 tes browser yang tertinggal diselaraskan.

## Pemeriksaan workspace - 22 November 2026

- Tidak ada konflik Git aktif atau penanda konflik sumber. Tes kebiasaan diperbaiki untuk menguji perubahan status terlarang dan hasil nol baris RLS; `npm run check` lulus 149 tes, lint, typecheck dan build terisolasi. Audit menyeluruh dan UAT hosted belum selesai.

## Gaya bersama Tailwind - 22 November 2026

- Mengaktifkan plugin Tailwind Vite dan menambahkan gaya bersama untuk permukaan fitur, formulir, tabel, status, fokus, dan konfirmasi. Build terisolasi lulus (1.795 modul), lint dan typecheck lulus. `npm run check` gagal pada tes database kebiasaan `tests/database.test.mjs:1257`; peninjauan visual semua fitur belum dilakukan.

## Daftar kebiasaan ruang murid - 22 November 2026

- Menambahkan daftar interaktif tujuh kebiasaan di dashboard murid beserta indikator kemajuan, tautan catatan, dan dukungan reduced motion. Centang bersifat sementara dan tidak mengubah catatan resmi wali.

## Formulir saat data kosong - 22 November 2026

- Membuka formulir asesmen, materi, tugas, modul ajar, jurnal, dan laporan ketidakhadiran saat data prasyarat kosong, dengan penjelasan langkah persiapan. Halaman lain masih memerlukan peninjauan.

## Rerun dependency dan check - 20 November 2026

- `npm ci` gagal pada Node default v26.13.0 karena binary esbuild terkunci (`EPERM`); retry via Node 24.22.3 gagal saat unlink binary Rollup terkunci. `npm install --ignore-scripts --prefer-offline --no-audit --no-fund` EXIT 0, dengan cleanup warnings untuk dua binary terkunci. `package-lock.json` tidak berubah.
- Rerun `npm run check` Node v24.22.3: migration/CI check, lint, typecheck, dan **140/140** tes lulus; build gagal saat Vite membersihkan `dist/assets` terkunci (`EPERM`). Log `docs/logs/check-2026-11-20-current-node24.log`. Tsconfig dipulihkan byte-identik setelah cache sementara diarahkan ke folder di root.
- Vite build terpisah ke `.tmp-dist-check` EXIT 0, 1.788 modul; audit manual 29 bundel JavaScript tidak menemukan identifier/email/password/nama fixture demo. Output sementara dibersihkan. `dist/` tetap belum diganti.

## Check dan suite browser penuh Codex (historis: 20 November 2026)

- `npm run check` Node v24.22.3 EXIT 0: 38 migration, CI check, lint, typecheck, **140/140 tes**, build 1.787 modul, audit **29 JavaScript tanpa akun demo**. Build memakai konfigurasi publishable sintetis proses-lokal; peringatan chunk PDF 790,69 kB. Log `docs/logs/check-2026-11-20-post-trace-node24.log`.
- Suite browser penuh Playwright di port 5472 EXIT 0: **402/402 lulus** dalam 10,4 menit dengan trace dimatikan; log `docs/logs/browser-full-2026-11-20-port5472-traceoff.log`. Seluruh API ditiru; bukan UAT.
- Hosted read-only 16:32 WIB: 23 migration, terbaru `20261113074045`, Advisor WARN `auth_leaked_password_protection`. Tidak ada hosted write, deploy, commit, atau merge. Gerbang hosted tetap tertahan oleh Advisor serta pemeriksaan backup/restore, `check:supabase`, dan Supabase lokal yang belum terpenuhi.

## Verifikasi backend Codex

- Menambah assertion database notifikasi untuk fan-out dari dokumen sekolah, modul ajar, supervisi terbit, laporan absen wali, dan pesan komunikasi. Tes memastikan penerima sesuai peran dan teks notifikasi tidak membocorkan penanda isi sensitif.
- Bukti: Node v24.22.3, `node --test tests/database.test.mjs` EXIT 0 (**73/73**); `npm run check` EXIT 0 (**137/137**, 39 migration, lint, typecheck, build 1.781 modul, audit 26 berkas JS tanpa akun demo). Build memakai konfigurasi publishable sintetis proses-lokal dan membangun ulang `dist/`; peringatan chunk PDF 790,69 kB.
- Browser rerun port 5398 selesai dengan **308/312 lulus, 4 gagal** (tiga ENOENT penutupan trace, satu `ERR_INSUFFICIENT_RESOURCES` pada navigasi `/jadwal` desktop); exit 1. Tidak dihitung sebagai hijau.
- Tidak ada perubahan hosted. X3 menunggu Security Advisor bersih dan preflight/check Supabase; X9 Supabase lokal belum tersedia karena Docker/Podman/WSL tidak ada; deploy dan merge belum dilakukan. D1/D2 kini sudah diputuskan sementara pemilik.

## Rekonsiliasi hosted read-only â€” 20 November 2026 (Codex)

- Supabase MCP: 23 migration hosted cocok dengan 23 lokal pertama; `SELECT count(*)::bigint FROM public.todos` menghasilkan 0; Security Advisor tetap 1 WARN `auth_leaked_password_protection`.
- Tidak ada operasi tulis hosted. X3 tetap tertahan sampai Security Advisor bersih; `check:supabase`, metadata RLS/Storage hosted, dan bukti backup/restore belum tersedia.
- Pemeriksaan X9: `Get-Command`/`where.exe` tidak menemukan Docker, Podman, atau nerdctl; `wsl.exe --status` menyatakan WSL belum terpasang. Binary Supabase CLI lokal terdeteksi, tetapi perintah `--version` gagal karena CLI mencoba menulis telemetry ke `%USERPROFILE%\\.supabase` di luar root yang ditetapkan; sandbox menolak tulis itu. Tidak menjalankan stack lokal atau meminta eskalasi di luar batas root.
- Pemeriksaan X11: daftar branch lokal memuat `ai/qoder-demo-gate` (`e59ed65`) dan `ai/qoder-copilot-fixes` (`0f0eaad`), selain branch aktif `ai/qoder-palette-d8`. Kandidat itu berbasis jalur alternatif dan belum diuji penuh terisolasi; `main` dan remote tidak tersedia, serta working tree bercampur. Tidak ada integrasi atau commit.

## X6 lanjutan - Pesan SQLSTATE `55000` pada konfirmasi laporan wali - 20 November 2026

- `AbsenceReports.tsx` membedakan `40001` (konflik revisi), `55000` (tidak ada satu sesi/roster absensi yang cocok untuk tanggal laporan), dan galat lain. Pesan `55000` menyatakan laporan belum dikonfirmasi dan status absensi tidak berubah; blok galat menyediakan tombol "Kembali ke daftar laporan" untuk memuat ulang, catatan pemeriksa tetap di layar, dan pesan sukses tidak ditampilkan.
- Tes baru `teacher sees an actionable error when no single attendance session matches` memakai `setupTeacher` dengan kode galat pertama yang dapat diatur; fokus 6/6 (desktop + ponsel) port 5376.
- Bukti: `npm run check` EXIT 0 (137/137, 39 migration, 26 bundel; `check-55000.log`); rincian `docs/archive/ABSENSI_55000_2026-11-20.md`. Tidak ada perubahan API, RPC, atau migration.

## Q3/Q4 lanjutan - Sinyal pemotongan daftar master - 20 November 2026

- Semua hard cap referensi kini memakai `limit(cap + 1)`: opsi penugasan di `Assessments.tsx`, `ClassMaterials.tsx`, `TeachingModules.tsx`, `Schedules.tsx` (penugasan + kelas), opsi guru `AcademicSupervision.tsx`, selector tahun ajaran `MasterData.tsx` (200), dan riwayat absensi `Attendance.tsx` (200). Sebelumnya cap terpenuhi melempar galat generik seluruh halaman; sekarang data sampai batas tetap tampil dengan `ReferenceNotice` atau status "Riwayat dipotong pada 200 perubahan terbaruâ€¦".
- Tes baru `truncated assignment options are announced instead of silently dropped` (mock 1.001 penugasan: notifikasi tampil, tombol tetap aktif, 1.000 opsi + placeholder).
- Bukti: `npm run check` Node v24.22.3 EXIT 0 (39 migration, 137/137, 26 bundel; `check-truncation.log`); `tests/browser/app.spec.ts` **214/214** desktop+ponsel port 5375 (`browser-truncation-5375.log`). Rincian: `docs/archive/PEMOTONGAN_DAFTAR_2026-11-20.md`.

## Q10 - Dashboard per peran memakai RPC `dashboard_overview` - 20 November 2026

- `src/app/Dashboard.tsx`: peran administrator/kepala sekolah kini memakai satu RPC `dashboard_overview()` lewat `getDashboardOverview(client)` (kontrak Codex, tidak diubah) untuk registri aktif, tahapan supervisi, status modul, dan pengumuman terbaru. `SchoolOverview.tsx`/`PrincipalOverview.tsx` (3 + 6 hitungan `head`) dihapus. Galat RPC tampil sebagai alert "Ringkasan dashboard belum dapat dimuat..." dan dipulihkan lewat tombol "Muat ulang"; guru/siswa/wali/pending tetap memakai jalur pengumuman lama.
- Tes: mock `/rpc/dashboard_overview`, +5 skenario (satu panggilan overview untuk kepala sekolah, tanpa pemanggilan guru, galat pulih, angka registri + tautan, empat peran tanpa RPC); 3 tes principal/overview lama diganti; audit responsif memakai mock overview berangka nol.
- Bukti: `npm run check` Node v24.22.3 EXIT 0 (39 migration, 137/137, 26 bundel; `check-q10.log`); suite penuh port 5372 300 tes, 299 lulus â€” satu timeout 30 dtk `[mobile] attendance administrator` yang lulus 2/2 saat diulang terpisah port 5373; run terfokus 56/56 port 5371. Rincian dan batas: `docs/archive/DASHBOARD_Q10_2026-11-20.md`.

## Q9 - 7 Kebiasaan ramah anak sesuai D6 - 20 November 2026

- `StudentHabits.tsx`: legend dan teks bantuan kini menyatakan status tanggal secara eksplisit ("belum diisi" vs "sudah diisi") dan membedakan tanggal tanpa catatan dari "tidak dilakukan". Menyimpan checklist tanpa satu pun kebiasaan ditandai ditolak dengan pesan agar tanggal dibiarkan belum diisi, sehingga rekap tidak berubah menjadi deretan "tidak dilakukan".
- Pesan simpan menambahkan apresiasi positif; rekap diberi keterangan "untuk melihat perkembangan anak, bukan peringkat atau perbandingan antarmurid"; empty state menjelaskan arti tanggal kosong. Tidak ada peringkat, hukuman, atau perbandingan antarmurid; daftar anak tetap berasal dari RPC `habit_students` (batas relasi ditegakkan RLS).
- `tests/browser/habits.spec.ts`: +2 skenario (status "belum diisi" dan penolakan simpan kosong; rekap per anak berlabel pertumbuhan, tanpa kata peringkat/juara/terbaik). Suite penuh 300/300 port 5369 (`browser-q9-5369.log`); `npm run check` Node v24.22.3 EXIT 0, 137/137, 39 migration, 26 berkas JS (`check-q9.log`).
- Batas: belum ada uji dengan akun nyata; target sentuh 56px tombol kebiasaan sudah tercakup audit responsif. Entri `AI_COORDINATION.md`/`PROJECT_STATUS.md` berada di worktree bersama dan belum di-commit terpisah.

## Q12 - Manual pengguna dan panduan pemeliharaan - 20 November 2026

- `docs/MANUAL_PENGGUNA.md` (baru): alur masuk/keluar, navigasi sidebar/bottom nav/drawer, halaman per peran (administrator, kepala sekolah, guru, siswa, wali), notifikasi/komunikasi, aturan D6 (tanpa peringkat) dan D7 (laporan wali tidak otomatis final), serta batas jujur (UI dokumen belum ada, UAT akun nyata belum).
- `docs/PEMELIHARAAN.md` (baru): Node 24, env publishable saja, perintah gate, aturan migration (baru/berurutan/begin-commit/review hosted/Advisor bersih), retensi D5, etika workspace bersama dan `git commit --only`, troubleshooting, syarat REVIEW.
- `docs/PANDUAN_UAT.md`: kalimat basi "komunikasi/dokumen/kebiasaan belum ada UI" diganti status 20 November (dokumen saja yang belum ada UI) + tautan manual.
- Verifikasi snapshot 20 November: `npm run check` EXIT 0 137/137 unit, 38 migration, 26 berkas bundel; suite penuh 296/296 port 5368. Tidak ada perubahan kode/API/migration pada tugas dokumentasi ini.

## Q3/Q4 - Audit responsif 390/1280, skip link, target sentuh, dan ukuran halaman - 20 November 2026

- Spec baru `tests/browser/audit-responsive.spec.ts`: luapan horizontal `scrollWidth - innerWidth <= 1` pada 32 kombinasi rute/peran (administrator, guru, wali) di 1280x900 dan 390x844; skip link Tab+Enter memfokuskan `main#main-content`; target sentuh nav >=44px (bottom nav 48px). **68/68 lulus** port 5367.
- Suite penuh dengan spec audit: **296/296 lulus** (6,2 menit, port 5368; log `C:\Users\axioo\AppData\Local\Temp\qoder-qa-2026-11-18\browser-audit-5368.log`). `npm run check` EXIT 0: 137/137 unit/database, 38 migration, bundel 26 berkas (log `...\check-audit.log`).
- Q3: berkas TSX terbesar 303 baris (AcademicSupervision); pemecahan dinilai belum sepadan risiko regresi. Lazy route, useAuth, dan indikator terpotong sudah ada.
- Batas: API tiruan, belum uji pembaca layar/zoom/perangkat fisik, peran siswa dan pending belum masuk matriks luapan. Rincian dan batas jujur: `docs/archive/Q4_AUDIT_2026-11-20.md`.

## Q2 (lanjutan) - Navigasi responsif: sidebar desktop, bottom nav + drawer ponsel - 20 November 2026

- `src/app/Header.tsx` tetap memakai helper RLS yang sama; desktop >=1000px memakai sidebar tetap 264px, ponsel <1000px memakai 4 tujuan cepat + tombol "Lainnya" yang membuka drawer aksesibel (role=dialog, aria-expanded/controls, Escape, klik latar, fokus kembali, tutup saat rute berubah). Target sentuh item bottom nav >=48px dan tautan drawer >=44px.
- `src/styles/global.css` menambah aturan `.guest-nav`, `.bottom-nav`, `.nav-drawer*`, dan media query 999px/1000px. Tidak ada perubahan API, kontrak, RLS, migration, atau hosted.
- `tests/browser/app.spec.ts` memakai helper `clickNavLink` sadar drawer dan asersi navigasi desktop/ponsel; suite penuh **228/228 lulus** (port 5364, 5,7 menit; log `C:\Users\axioo\AppData\Local\Temp\qoder-qa-2026-11-18\browser-nav-5364.log`).
- `npm run check` Node v24.22.3 EXIT 0: **137/137** tes unit/database, **38** berkas migration, lint/typecheck bersih, bundel 26 berkas tanpa akun demo. Tangkapan 1280/390 + drawer: `nav-1280.png`, `nav-390.png`, `nav-390-drawer.png`. Rincian: `docs/archive/NAV_Q2_2026-11-20.md`.
- Entri ini ditulis di working tree bersama; berkas log/koordinasi memuat perubahan agen lain yang belum di-commit, sehingga commit Qoder hanya memuat berkas miliknya dan dokumen bukti.

## Q2 (increment) - Migrasi palet D8 ke ungu/lilac/biru muda/pink - 20 November 2026

- `src/styles/global.css` dan `index.html`: token global dimigrasikan (Primary Purple #4c1d95,
  Secondary Purple #7c3aed, Light Lilac #ede9fe, Soft Blue #dbeafe, Pink #fce7f3, latar #f8fafc,
  teks #1e293b, sekunder #64748b, garis #e2e8f0). Warna status digelapkan agar lolos AA.
- Navigasi aktif, logo, skip-link, dan tombol primer memakai `--brand`. Tidak ada perubahan logika,
  rute, kontrak, atau migration.
- `npm run check` (Node v24.22.3, konfigurasi uji publishable) EXIT 0: unit/database 129/129,
  35 berkas migration, lint/typecheck bersih, bundel produksi 26 berkas tanpa akun demo.
  Log: `...\qoder-qa-2026-11-18\check-palette2.log`.
- Verifikasi visual 390x844 dan 1280x900 lewat dev server port 5391; tangkapan layar di
  `...\qoder-qa-2026-11-18\palette-390.png` dan `palette-1280.png`.
- Suite browser penuh pasca-palet: **228/228 lulus** port 5361 (6,3 menit); log
  `...\browser-palette-5361.log`.
- Rincian dan rasio kontras: `docs/archive/PALETTE_D8_2026-11-20.md`.
- Belum: sidebar desktop + navigasi bawah 5 tujuan (Q2 lanjutan), aksen siswa, verifikasi suite
  browser penuh setelah struktur navigasi berubah.

## Q0/Q11 - Sinkronisasi angka kanonik dan bukti suite - 20 November 2026

`npm run check` pada Node v24.22.3 lulus dengan 127/127 tes unit/database, lint, typecheck, dan build 32 berkas migration. Build tanpa konfigurasi Supabase valid sengaja gagal (D3); run hijau memakai URL dan kunci publishable uji, bukan rahasia. Log: `C:\Users\axioo\AppData\Local\Temp\qoder-qa-2026-11-18\check-2026-11-20-brief-env.log`.

Suite browser penuh lulus 228/228 dalam 6,4 menit pada port 5358, termasuk rekap 7 catatan terakhir yang sebelumnya belum terverifikasi. Harness memakai host `school-abc.supabase.co` dan kunci publishable uji yang lolos validasi config; tidak ada kode aplikasi, API, migration, atau konfigurasi hosted yang diubah. Log: `C:\Users\axioo\AppData\Local\Temp\qoder-qa-2026-11-18\browser-2026-11-20-brief-5358.log`.

Keputusan pemilik D1-D8 tanggal 20 November 2026 dicatat berstatus sementara di `docs/DECISIONS.md`; D4 menyatakan bagian 10 PRD superseded dan D1 lama tentang Next.js tidak lagi aktif. `docs/references/README.md` diperbarui, matriks V/C/U/D/A/E ditambahkan ke `docs/RBAC_RESMI_DRAFT.md`, dan angka kanonik diselaraskan di AGENTS, PROJECT_STATUS, QA_COVERAGE, UAT_CHECKLIST, serta Delivery Gate. Belum dikerjakan: UAT akun sekolah nyata, penerapan migration hosted, dan tugas UI Q1-Q13.

## 7 Kebiasaan harian - 20 November 2026

- Halaman /kebiasaan memakai src/features/student-habits/api dan RPC baca-saja habit_students; tombol kebiasaan 56px dengan aria-pressed, riwayat 25 baris per halaman, validasi guru wajib catatan, dan konflik revisi meminta muat ulang.
- Tes baru tests/browser/habits.spec.ts (2 tes x desktop/ponsel): 4/4 lulus; suite penuh 228/228 (port 5353) dan npm run check 125/125.
- Tidak ada perubahan API, migration, hosted, atau Auth. Pembeda "belum diisi" vs "tidak dilakukan" tetap PD-12.

## Laporan ketidakhadiran wali - 20 November 2026

Rute `/laporan-ketidakhadiran` ditambahkan (`src/features/parents/AbsenceReports.tsx`, tautan Header untuk wali dan guru) memakai API `src/features/parents/api/absence-reports` tanpa mengubah API, RLS, atau migration. Wali memilih anak tertaut, tanggal lampau, dan alasan; guru kelas meninjau dengan catatan wajib dan memutuskan konfirmasi/perbaikan; admin dan kepala sekolah baca-saja. Nama murid diambil dari RPC baca-saja `habit_students`; bila tidak tersedia, label "Murid terhubung" dipakai.

Kirim ulang memakai ID permintaan yang sama setelah respons hilang; kode `23505` ditampilkan sebagai laporan yang sudah ada; konflik revisi `40001` meminta muat ulang daftar tanpa menghapus catatan.

Verifikasi: `tests/browser/absence-reports.spec.ts` 4/4 lulus (desktop 1280x900 + ponsel 390x844); suite penuh **224/224** lulus dalam 6,2 menit (Node v24.22.3, port 5347, log `C:\Users\axioo\AppData\Local\Temp\qoder-qa-2026-11-18\browser-2026-11-20-laporan-5347.log`); `npm run check` lulus dengan **125/125** tes unit/database, lint, typecheck, build 26 berkas tanpa akun demo (log `...\check-2026-11-20-laporan.log`). Tidak ada UAT akun sekolah; migration `20261118000200_guardian_absence_reports` belum hosted.

## Pusat notifikasi dan sinkronisasi dokumen - 20 November 2026

Rute `/notifikasi` ditambahkan (`src/features/notifications/NotificationCenter.tsx`, tautan Header) memakai API `src/features/notifications/api` tanpa mengubah API, RLS, atau migration. Halaman menampilkan 25 baris per halaman dengan sentinel, label kategori/prioritas Indonesia, penanda belum dibaca, dan tombol "Tandai sudah dibaca"; galat tanda-baca mempertahankan notifikasi dan ID untuk percobaan ulang.

Verifikasi: `tests/browser/notifications.spec.ts` (2 tes x desktop 1280x900 + ponsel 390x844) lulus; suite penuh **220/220** lulus dalam 6,2 menit (Node v24.22.3, port 5346, log `C:\Users\axioo\AppData\Local\Temp\qoder-qa-2026-11-18\browser-2026-11-20-notifikasi-5346.log`); `npm run check` lulus dengan **125/125** tes unit/database, lint, typecheck, build 25 berkas tanpa akun demo (log `...\check-2026-11-20-notifikasi.log`). Tidak ada UAT akun sekolah.

Dokumen diselaraskan: AGENTS.md dan PROJECT_STATUS memakai angka 125/220; QA_COVERAGE menambah baris Pusat notifikasi; UAT_CHECKLIST dan PANDUAN_UAT menambah skenario notifikasi/kebiasaan/referensi dengan tanda belum dijalankan akun nyata; RBAC_RESMI_DRAFT menambah baris modul baru dan PD-09 sampai PD-12; Delivery Gate diberi lampiran Pusat notifikasi. Dashboard per peran belum diubah karena ringkasan guru/siswa/wali memerlukan kontrak data yang belum bertanda REVIEW dan mock tes dashboard menolak permintaan baru.


## Batas proyek Codex dan pencatatan migration â€” 13 November 2026

Pengguna menetapkan aplikasi React/Vite yang ada sebagai satu-satunya aplikasi utama SI STIR HEBAT. `AGENTS.md` dan README kini menetapkan folder ini sebagai root kerja Codex dan menandai demo Next.js di luar folder sebagai non-kanonis. Migration hosted `20261113074045_create_private_todos` dicatat di `supabase/migrations` dengan RLS pemilik; tabel contoh kosong dan tidak dipakai UI aplikasi. `scripts/check-supabase.mjs` memasukkan tabel itu dalam pemeriksaan penolakan akses anonim. Advisor keamanan tidak melaporkan lint; migration dan policy diverifikasi melalui metadata tanpa membaca data pengguna.

## Persiapan rilis operasional â€” 13 November 2026

Permintaan pengguna: kerjakan hingga web dapat digunakan, buat repo GitHub baru lalu deploy ke Vercel. Pengguna kemudian memilih membuat repo privat sendiri dan mengirim URL. Konektor GitHub belum menampilkan repository; Computer Use ke Chrome ditolak oleh alat. Belum ada push atau deployment publik. Akun admin belum tersedia; pengguna meminta panduan aktivasi, bukan pembuatan akun pribadi.

Perubahan: dashboard memperlihatkan layanan sesuai peran; gaya formulir workspace responsif ditambahkan; build produksi menolak konfigurasi Supabase kosong/tidak valid. Panduan docs/AKTIVASI_DAN_RILIS.md mencakup aktivasi admin pending melalui SQL dengan UUID tertentu, urutan data sekolah, variabel Vercel, redirect Auth, email, UAT dan operasi. Workflow aplikasi mandiri memakai Node 24 dan fixture CI. Paket source 108 berkas di release/si-stir-hebat dibuat menggunakan allowlist; tidak menyertakan .env.local, dokumen referensi pribadi, metadata hosted, node_modules, atau artefak tes. Repository lokal paket terpisah, branch codex/initial-release, commit fc1ddf8, belum memiliki remote. ZIP source tersedia di release/si-stir-hebat-source-20261113.zip. Workspace induk tidak di-commit.

Validasi sejauh ini: npm run check lulus 101 tes, lint, tipe dan build; build tanpa konfigurasi diuji dan ditolak. npm audit --omit=dev melaporkan nol kerentanan yang diketahui. Tes awal seluruh browser 155/156 lulus; satu kegagalan preview impor Excel tidak terulang dalam 18 tes pengulangan. Pemeriksaan desktop rilis terbaru lulus seluruh 82 skenario. Server tes berhenti saat bagian mobile (ERR_CONNECTION_REFUSED); mobile diulang terpisah. Screenshot dashboard mobile diperiksa, tidak meluber horizontal. Preview build lokal berjalan pada http://127.0.0.1:4173; lima URL SPA diuji HTTP 200. Semua uji browser memakai API tiruan, bukan kredensial/data pribadi sekolah.

Rilis publik tetap menunggu URL repo privat dan koneksi deployment. Belum dapat diklaim siap operasional hingga akun admin, login/pemulihan email nyata, konfigurasi hosting dan UAT sekolah selesai. Cakupan PRD lanjutan tetap terbuka; skema nilai sementara tidak berubah. Peringatan ukuran chunk PDF tetap ada.

## Filter kelas jadwal â€” 13 November 2026

Filter kelas `/jadwal` diterapkan di query server sebelum pagination, bersama filter tanggal/hari atau mode pengelolaan. Perubahan pilihan mereset halaman dan formulir agar hasil halaman sebelumnya tidak tertinggal. Opsi menggunakan ID kelas dan label tahun ajaran, termasuk kelas nonaktif untuk pemeriksaan historis. Data master kelas memang dapat dibaca semua peran sekolah menurut policy yang ada; isi jadwal tetap mengikuti RLS penugasan/enrollment/relasi wali. UI menjelaskan cakupan ini serta bahwa filter tidak mengubah daftar usulan. Opsi dibatasi kurang dari 1000; kegagalan atau batas tercapai menampilkan error, bukan daftar parsial.

Node 24 npm run check lulus: 101 tes, lint, tipe, build. Dua belas tes browser jadwal desktop/ponsel lulus, ditambah dua regresi supervisi. Skenario baru menguji filter server dari halaman kedua, reset halaman, kelas bernama sama berbeda tahun ajaran, serta tidak adanya kontrol audit pada wali. Tes browser menggunakan API tiruan. Tidak ada migrasi atau pembacaan data pribadi; UAT sekolah tetap terbuka. Peringatan ukuran chunk PDF yang sudah ada tetap muncul.

## Riwayat jadwal â€” 13 November 2026

Admin dan kepala sekolah dapat membuka riwayat per jadwal pada `/jadwal`: snapshot sebelum/sesudah, jam, periode, status aktif, revisi, waktu audit berlabel WIB dan alasan. Pembuatan awal dibedakan dari perubahan. Pagination 20 baris, retry dan pembatalan request menjaga tampilan ketika pindah halaman. Memakai tabel audit/RLS yang ada; tidak ada migrasi atau akses data pribadi.

Validasi: Node 24 npm run check lulus (101 tes, lint, tipe, build). Delapan tes browser jadwal sebelumnya lulus, dua skenario riwayat desktop/ponsel lulus setelah fixture kegagalan dibuat persisten agar tidak tertutupi retry otomatis klien. Tes regresi supervisi, absensi dan asesmen yang ikut filter juga lulus. Browser memakai API tiruan; UAT sekolah masih terbuka. Peringatan chunk PDF lama tetap ada. Riwayat menampilkan alasan dan waktu; nama pelaku belum ditampilkan.

## Usulan perubahan jadwal â€” 13 November 2026

Guru dapat mengusulkan perubahan hari, jam, dan periode jadwal aktif miliknya melalui `/jadwal`. Usulan menyimpan snapshot jadwal asal dan revisi, alasan wajib, serta satu usulan pending per jadwal. Admin melihat perbandingan semula/usulan lalu menyetujui dan menerapkan atau menolak dengan alasan. Kepala sekolah hanya membaca. Usulan dan keputusan tidak dibuka kepada siswa/wali. Penugasan aktif tetap diperlukan bagi guru untuk membaca usulannya.

Penerapan keputusan dan perubahan jadwal dilakukan dalam satu transaksi melalui pemeriksaan bentrok yang sama dengan penyuntingan admin. Revisi usang, jadwal nonaktif, atau penugasan pengusul yang dicabut menggagalkan persetujuan. Usulan usang masih dapat ditolak, lalu guru mengajukan ulang. Keputusan terminal tidak dapat diedit langsung. Kebijakan tahap ini: perubahan mengganti seluruh rentang jadwal, bukan memecahnya menjadi periode lama/baru; dijelaskan dalam UI. Penarikan usulan oleh guru belum tersedia.

Migration `20261113061010_schedule_proposals` diterapkan; total 22 migration. Metadata RLS, larangan INSERT/UPDATE langsung, serta larangan RPC anonim terverifikasi; Security Advisor kosong. Pemeriksaan tidak membaca data pribadi. `npm run check` Node 24 lulus dengan 101 tes, lint, tipe dan build. Tes database mencakup batas peran, duplikasi, konflik dengan rollback, revisi usang, pencabutan penugasan dan keputusan tunggal. Delapan tes browser jadwal desktop/ponsel lulus dengan API tiruan, ditambah dua regresi supervisi. Kegagalan awal pemilih label tes diperbaiki menggunakan combobox berdasarkan accessible name; tidak memerlukan perubahan UI. Peringatan ukuran chunk PDF tetap ada. UAT akun sekolah dan uji konkurensi multikoneksi belum dilakukan.
# Catatan implementasi

## 20 November 2026 - Polish halaman Akun

- Halaman `/akun` dibangun sebagai tata letak dua area: profil dan tindakan keamanan. Identitas akun tetap berasal dari sesi dan profil Supabase, sedangkan tautan pengumuman serta kata sandi memakai rute yang sudah ada.
- Tindakan keluar mempertahankan nama tombol `Keluar` agar pemilihan Playwright dan pengguna tetap konsisten.
- Desktop memakai dua kolom yang berimbang untuk profil dan akses cepat. Ponsel memakai satu kolom, kartu tidak meluber, dan seluruh tautan serta tombol tetap memenuhi target sentuh minimal 44px.
- Verifikasi: `npm run typecheck` lulus; lint terfokus `npx eslint src/app/Account.tsx src/app/Profile.tsx` lulus; 14 skenario Playwright terpilih desktop dan mobile lulus dengan API tiruan.
- Batas: belum ada UAT akun sekolah nyata dan belum ada run suite browser penuh pada perubahan ini.

## 10 November 2026 â€” Audit berdasarkan master prompt

Proyek yang sudah ada dipertahankan. Pemeriksaan mencakup source, routing, konfigurasi TypeScript/Vite/Supabase, migration, dependensi, Git, dan dokumen referensi. Tidak ditemukan dokumen PRD/blueprint/RBAC/API yang disebutkan. Git menunjukkan perubahan workspace belum di-commit.

Hasil sebelum perubahan fase ini: 20 tes unit/database, 18 tes browser, dan build lulus pada pekerjaan sebelumnya. Migrasi profil/pengumuman sudah diterapkan dengan persetujuan. Hak akun tidak diubah sesuai instruksi pengguna.

## Fondasi pemeriksaan

- `eslint.config.js`: pemeriksaan JavaScript, TypeScript, dan aturan inti React Hooks.
- `package.json` / lockfile: dependensi lint dipin; script lint/typecheck akan dimasukkan ke alur check.
- `docs/PROJECT_STATUS.md`: status terpisah untuk selesai, sebagian, belum dibuat, blocker, dan prioritas.
- `docs/DECISIONS.md`: asumsi sementara saat dokumen sumber belum tersedia.

Hasil fase berikutnya dicatat setelah pemeriksaan dijalankan; tidak menganggap instalasi atau penulisan source sebagai bukti fitur telah berfungsi.

## Fondasi â€” hasil

- `eslint.config.js`, script `lint`, `typecheck`, dan `check` terpasang. CI menambahkan lint dan typecheck sebelum tes/build.
- `src/components/ui/Feedback.tsx`: komponen loading, empty, dan pesan kesalahan dengan retry.
- `src/components/ui/ErrorBoundary.tsx`: fallback ketika render gagal; tidak mencetak props, data sesi, atau input pribadi.
- Dependensi lint menggunakan ESLint 10 dan plugin dengan peer dependency yang sesuai. Audit instalasi mengungkap advisori minimatch transitif. Override `minimatch: 11.0.1` ditambahkan sesuai [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), kemudian lint dan tes dijalankan. `npm audit` terakhir: 0 vulnerability. Tidak menjalankan `audit fix --force`.

## Data master administratif

- `src/features/school/master.ts`: registry kolom/form dan validator. Payload membatasi mutasi hanya ke kolom yang diizinkan; bilangan, checkbox, tanggal, NPSN, dan kode mata pelajaran divalidasi.
- `src/features/school/MasterData.tsx`: identitas sekolah, tahun ajaran, semester, mata pelajaran, kelas; tambah/ubah, pagination, kalender, konfirmasi aktivasi, status loading/empty/error, dan ekspor halaman.
- `src/app/App.tsx`, `src/styles/global.css`: rute `/sekolah/:kind?`, navigasi, tabel dengan scroll internal pada layar kecil, label dan nama tombol yang dapat dibaca pembaca layar.
- `src/utils/csv.ts`: CSV UTF-8/BOM dengan escaping serta mitigasi formula spreadsheet; hanya mengekspor baris halaman yang sedang terlihat.
- `tests/master.test.mjs`, `tests/csv.test.mjs`, `tests/database.test.mjs`, dan `tests/browser/app.spec.ts`: validasi, payload whitelist, CSV, RLS semua peran, kalender, periode aktif tunggal, edit, konfirmasi, unduhan, dan kondisi backend belum tersedia.

## Migration remote â€” disetujui dan diverifikasi

Pemeriksaan konflik menemukan hanya tabel profil/pengumuman dari riwayat sebelumnya. Pengguna menyetujui lima tabel master baru dan pencabutan izin eksekusi fungsi bawaan. Native MCP digunakan; tidak menggunakan secret key frontend atau mengubah peran akun.

| Versi remote | Nama | Hasil |
| --- | --- | --- |
| `20261110081258` | `school_master_data` | diterapkan |
| `20261110081303` | `restrict_auto_rls_execution` | diterapkan |

SQL lokal yang belum diterapkan sebelumnya diganti nama mengikuti versi aktual remote. Isi dua migration lama yang sudah ada tidak diubah. Data master tidak di-seed.

Verifikasi metadata: tujuh tabel, seluruhnya RLS aktif; 20 policy; dua trigger kalender; update kolom dibatasi; `anon` dan `authenticated` tidak dapat mengeksekusi `rls_auto_enable()`. Fungsi tersebut bertipe event-trigger, sehingga advisory tidak otomatis membuktikan dapat dipanggil sebagai RPC biasa; pembatasan grant dilakukan sebagai penguatan izin. Advisor sesudahnya: `lints: []`.

`scripts/check-supabase.mjs` diperluas untuk ketujuh tabel. Pemeriksaan live lulus: Auth email aktif dan akses anonim ditolak, tanpa mengambil baris data sekolah.

## Verifikasi terakhir

- `npm run check`: lint tanpa warning, TypeScript, 34 tes unit/database, production build lulus.
- Pengujian browser awal: 24/28 lulus; empat gagal karena selector nama sel juga cocok dengan nama tombol edit. Selector diperbaiki menggunakan `exact: true`, lalu empat skenario tersebut lulus pada rerun terarah.
- Setelah penambahan unduhan CSV, seluruh suite browser dijalankan ulang: **28/28 lulus**, desktop dan ponsel, dalam 59,9 detik.
- Pengujian remote menggunakan metadata dan akses anonim. Tidak mengklaim pengiriman email, login akun sekolah, atau alur akademik yang belum dibangun telah diuji langsung.

## Registri guru/siswa â€” 10 November 2026

- `src/features/school/master.ts`: definisi guru/siswa, validasi kode/nama, payload whitelist, dan fungsi izin yang memisahkan data orang dari master nonpribadi.
- `src/features/school/MasterData.tsx`: tab sesuai peran, tambah/ubah dan ekspor menggunakan komponen yang ada; akses langsung ke URL terlarang tetap ditolak. UI tidak menampilkan input UUID, penghubung akun, atau perubahan peran.
- `supabase/migrations/20261110082821_people_registry.sql`: diterapkan setelah persetujuan pengguna dan pemeriksaan konflik; nama lokal diselaraskan dengan versi remote. Menambahkan dua tabel dengan RLS, tiga policy per tabel, unique kode/profil, FK dan indeks penulis.
- `tests/database.test.mjs`: administrator mengelola tanpa hak penghubungan akun; kepala sekolah hanya membaca; guru/siswa hanya membaca baris terhubung; akses lintas registri, baris lain, orang tua/pending/anonim, penulisan metadata, duplikasi dan kode tidak valid diuji.
- `tests/master.test.mjs` dan `tests/browser/app.spec.ts`: izin tab/route, validasi/payload, tambah/edit siswa dan status aktif, daftar guru terhubung serta penolakan akses.
- `scripts/check-supabase.mjs`: mencakup sembilan tabel, tetap tanpa membaca baris data pribadi.

Hasil: `npm run check` lulus (lint, TypeScript, **43 tes unit/database**, build). Suite browser desktop/ponsel **36/36 lulus**. Advisor keamanan remote: `lints: []`. Grant metadata mengonfirmasi insert/update klien hanya pada kode/nama/status; semua kolom ID, profil, penulis dan tanggal pembuatan dilindungi. Data API menolak akses anonim di kesembilan tabel.

Tidak ada akun dibuat, peran diubah, penghubungan profil, atau data guru/siswa nyata dimasukkan. Penugasan, keanggotaan kelas dan verifikasi wali masih pekerjaan berikutnya.

## Keanggotaan dan penugasan â€” implementasi lokal berikutnya

- Migration `20261110084348_class_enrollments_assignments.sql`: relasi kelas per tahun dan penugasan kelas/mata pelajaran; FK komposit menjaga riwayat tahun kelas, indeks unik parsial membatasi kelas aktif siswa, dan trigger memeriksa kapasitas serta status aktif.
- `school_private.can_read_assigned_student(uuid)` memeriksa pengguna/peran di dalam fungsi privat dan menghindari siklus RLS antara siswa/keanggotaan. Akses guru mengikuti penugasan dan status aktif; guru tidak mendapat izin menulis data siswa atau relasi.
- `src/features/school/master.ts` / `MasterData.tsx`: jenis referensi, opsi nama/kode/tahun, pengambilan lookup mengikuti RLS, empty/error state, konfirmasi perubahan relasi, serta pemeliharaan identitas riwayat. Update relasi hanya mengirim status aktif; pemindahan menggunakan relasi baru.
- `tests/database.test.mjs`: kapasitas, kelas aktif ganda, perpindahan lintas tahun, perlindungan metadata/identitas, guru tanpa penugasan, akses terbatas pada kelas yang ditugaskan, pencabutan status, siswa sendiri, kepala sekolah, orang tua/pending/anonim, dan perubahan tahun kelas yang memiliki riwayat.
- `tests/browser/app.spec.ts`: keanggotaan dan penugasan menggunakan label manusia, konfirmasi/batal, prasyarat kosong, penguncian pilihan pada relasi tersimpan dan payload status saja.

Hasil: **50 tes unit/database lulus**, suite penuh **42 tes browser lulus**. Setelah penguncian identitas riwayat, **empat tes relasi terarah lulus**, termasuk pemeriksaan pilihan tidak dapat diubah serta payload update hanya status. Lint, TypeScript dan build terakhir lulus. PGlite menguji invariant secara sekuensial, bukan stress test multikoneksi.

Pengguna menyetujui melalui bubble. Pemeriksaan menemukan 9 tabel lama dan tidak ada konflik nama relasi. Native MCP menerapkan versi `20261110084348`, kemudian metadata mengonfirmasi RLS dan tiga policy pada setiap tabel baru, policy tambahan siswa untuk guru bertugas, serta grant update hanya `is_active`. Helper SECURITY DEFINER berada di schema `school_private` yang tidak diekspos Data API, memiliki pemeriksaan identitas/peran internal, dan tidak memberikan execute kepada anon. Advisor keamanan: `lints: []`. Tidak mengubah peran, membuat data, atau menghubungkan akun.

## Absensi manual â€” implementasi lokal

- `src/features/attendance/Attendance.tsx`: sesi per kelas, salinan peserta hari ini, editor status tanpa hadir otomatis, konfirmasi, alasan koreksi, rekap, CSV tersimpan, riwayat dan pesan konflik revisi.
- `src/features/attendance/attendance-model.ts`: tipe, label, ringkasan yang memisahkan belum diisi dari alpa, validasi koreksi dan tanggal aplikasi. Nama file model dibedakan dari komponen agar resolusi modul Windows tidak bertabrakan.
- `src/app/App.tsx` / CSS: rute `/absensi`, navigasi dan tampilan responsif.
- Migration `20261110091137_attendance_core.sql`: tiga tabel, snapshot peserta saat membuat sesi, RLS, helper privat, serta wrapper RPC SECURITY INVOKER ke penyimpan privat yang memvalidasi aktor, penugasan, status, alasan dan revisi. Update catatan dan audit berjalan dalam satu transaksi.
- Tes menemukan masalah SELECT-policy pada INSERT RETURNING: helper STABLE tidak melihat sesi yang baru disisipkan dalam snapshot statement yang sama. Policy guru diperbaiki untuk memeriksa `class_id` baris langsung, tanpa mengendurkan hak. Kolom juga dikualifikasi eksplisit untuk menghindari benturan nama `id` profil/sesi. Lihat [snapshot fungsi PostgreSQL](https://www.postgresql.org/docs/current/xfunc-volatility.html).
- `tests/database.test.mjs`: snapshot, larangan backdate/future date, kelas kosong, audit, rollback batch, revisi usang, alasan koreksi, pemalsuan ID, akses siswa sendiri, larangan catat bagi admin/kepala sekolah, akses lintas kelas, dan pencabutan penugasan.
- `tests/attendance.test.mjs` dan tes browser: status awal kosong, ringkasan, tanggal, konfirmasi, koreksi, ekspor, read-only peran, konflik yang mempertahankan draft sampai reload eksplisit, dan pembuatan sesi.

Verifikasi: **62 tes unit/database**, lint, TypeScript dan build lulus; **14 tes browser absensi** dan kemudian suite penuh **56/56 tes browser** lulus setelah perubahan navigasi/pemilihan sesi baru. Pengujian browser menggunakan API tiruan; tidak mengklaim login atau absensi akun sekolah sungguhan sudah diuji langsung.

Pengguna menyetujui migration melalui bubble. Pemeriksaan konflik menemukan 11 tabel lama dan tidak ada fungsi absensi dengan nama yang bentrok. Native MCP menerapkan versi `20261110091137`; file lokal diselaraskan dengan versi remote. Verifikasi metadata: RLS aktif pada tiga tabel baru, catatan/audit tidak memiliki grant tulis langsung bagi klien, insert sesi hanya untuk kolom kelas/tanggal, dan RPC publik SECURITY INVOKER tidak dapat dieksekusi anon. Advisor keamanan: `lints: []`. Pemeriksaan live Auth serta penolakan akses anonim ke 14 tabel lulus tanpa membaca baris data. Tidak mengisi absensi, menghubungkan akun atau mengubah peran.

## Impor XLSX â€” 10 November 2026

- Dependensi runtime dipin: `read-excel-file`, `write-excel-file`, dan `unzipit`. API aktual diperiksa dari tipe versi terpasang, termasuk `.toBuffer()`/`.toFile()` dan pembacaan workbook berisi sheet/data.
- `import-model.ts`: template dengan identitas sesi; validasi kode teks, duplikasi, cakupan peserta, status, alasan, jumlah baris; blank/omitted bukan alpa. Preview mengikat revisi status yang tersimpan.
- `read-attendance-xlsx.ts`, `xlsx.worker.ts`, `xlsx-client.ts`: preflight metadata ZIP, larangan formula/makro/external workbook, satu sheet, batas isi/file/baris, worker yang dapat dihentikan dan timeout. Parser membaca file lokal tanpa upload.
- `AttendanceImport.tsx`: unduh template, pilih file, preview, blokir seluruh file jika ada kesalahan, konfirmasi, retry memakai request ID yang sama, dan riwayat metadata. Integrasi Attendance mengunci operasi lain saat pemrosesan serta menolak impor saat draft manual belum disimpan.
- Migration `20261110093304_attendance_imports.sql` diterapkan setelah persetujuan bubble dan pemeriksaan konflik. Native MCP memverifikasi RLS, grant hanya baca pada log, RPC publik SECURITY INVOKER, penyimpan privat dengan pemeriksaan penugasan dan tanpa hak anonim. Advisor keamanan: `lints: []`. Tidak memasukkan data impor/absensi nyata.
- `tests/attendance-import.test.mjs`: XLSX nyata round-trip, preservasi kode `001`, rumus/multi-sheet/ZIP invalid, sesi/header salah, kode asing/ganda, alasan dan batas input.
- Tes database: sekali simpan meskipun retry identik, penolakan reuse request ID dengan isi berbeda, rollback tanpa log sukses pada revisi usang, metadata invalid, larangan manipulasi log, akses antarperan/kelas.
- Tes browser XLSX awal 5/6 lulus; satu tes mengisi file saat input masih dinonaktifkan selama unduhan template. Tes disinkronkan untuk menunggu input aktif. Rerun **6/6 lulus**, termasuk preview sebelum mutasi, file invalid dan respons tidak pasti setelah commit yang dicoba ulang dengan request ID sama.

`npm run check` lulus dengan **72 tes unit/database**, lint, TypeScript dan build. Suite browser penuh **62/62 lulus** pada desktop dan ponsel. Pemeriksaan live Auth dan penolakan akses anonim seluruh 15 tabel lulus; npm audit melaporkan 0 vulnerability. Perubahan mengatasi transisi pemilihan sesi agar tidak mendereferensikan sesi yang belum ada pada daftar ketika sesi baru baru saja dibuat.

## Rekap rentang tanggal - 10 November 2026

- Audit AGENTS.md, kode, migration dan Git: dokumen referensi resmi tetap tidak tersedia; perubahan lama dipertahankan. Tidak mengubah skema atau akun/peran.
- Changelog resmi Supabase dan dokumentasi filter/range diperiksa; query memakai klien sesi pengguna serta RLS yang sudah ada. Advisor keamanan hosted mengembalikan lints kosong. Tidak membaca baris data sekolah nyata.
- AttendanceReport.tsx: filter satu kelas, tanggal inklusif maksimal 31 hari; query sesi berurutan dengan batas sentinel dan roster terpisah per sesi, empat bersamaan, untuk menghindari pemotongan 1.000 baris. Kegagalan meniadakan hasil/ekspor; perubahan filter membersihkan hasil lama.
- report-model.ts: validasi tanggal kalender/rentang dan agregasi berdasarkan ID siswa dengan snapshot terbaru. Belum diisi tidak dihitung alpa. Tidak menghitung persentase tanpa kalender hari efektif.
- Ekspor CSV memakai hasil tersimpan dan sanitasi formula yang tersedia. UI menjelaskan batas akses serta konsistensi beberapa query. Komponen menghentikan request saat dilepas; filter mempunyai label, fieldset dan status/error.
- Dua tes unit baru memeriksa batas tanggal, tahun kabisat, identitas siswa, snapshot berubah dan status kosong. npm run check lulus 74 tes unit/database, lint, TypeScript dan build.
- Enam kasus browser baru (desktop/ponsel): 1.100 catatan dengan query terfilter dan ekspor total, rentang invalid, kegagalan salah satu roster tanpa hasil parsial, serta cakupan siswa sendiri. Ekspektasi CSV diperbaiki untuk kolom berkutip. Fixture kegagalan 503 awal memicu retry otomatis SDK melebihi timeout assertion; fixture diganti pencabutan izin 403 setelah satu roster berhasil. Regresi penuh dengan fixture final lulus 68/68 tes browser (1,7 menit). Lint dan build final juga lulus setelah penataan form responsif.

## Jurnal mengajar - 10 November 2026

- Audit kode dan instruksi proyek; PRD/RBAC belum tersedia. Memakai keputusan konservatif staff-only, append-only tanpa persetujuan akademik.
- Skill Supabase/Postgres, dokumentasi RLS resmi dan aturan privilege/index diperiksa. CLI migration new membuat draft `20261110095054_teaching_journals.sql`; belum diterapkan remote. CLI awal dibatasi sandbox pada file telemetri pengguna; dijalankan kembali dengan izin eskalasi untuk pembuatan berkas lokal.
- Tabel jurnal dengan FK penugasan/penulis, snapshot nama, tanggal/topik/kegiatan/refleksi dan indeks; RLS select/insert, helper privat SECURITY DEFINER dengan auth.uid internal, trigger SECURITY INVOKER. Grant kolom menolak pemalsuan penulis/waktu/snapshot. Tidak ada update/delete atau RPC publik baru.
- JournalWorkspace: profil sendiri, pilihan penugasan aktif, form/konfirmasi, UUID stabil, deteksi retry identik melalui pembacaan catatan ber-ID sama, plain text, pagination 20 dan CSV halaman. Route terlindungi, tautan navigasi dan akses cepat dashboard ditambahkan. Backend hilang memberi state persiapan.
- Tes database: penulis/snapshot, metadata forgery, immutable, tanggal/kalender/isi, lintas peran/guru, pencabutan penugasan/guru/kelas/mapel dan pencabutan peran. Tes awal memakai parameter date + unknown; cast integer eksplisit memperbaiki query tes. Migration tidak diubah untuk mengatasi kegagalan query tes tersebut.
- Dua tes model validasi/payload dan 18 tes browser jurnal lulus. npm run check lulus 80 tes unit/database, lint, TypeScript dan build. Regresi browser penuh final 86/86 lulus (1,8 menit).
- Pemeriksaan metadata hosted: nama tabel/helper/trigger belum ada. Advisor security mengembalikan lints kosong. Tidak membaca data orang nyata atau menerapkan migrasi tanpa persetujuan.

Regresi penuh pertama fase jurnal: 83/86 lulus. Dua assertion status jurnal terlalu luas saat pesan sukses dan indikator reload muncul bersamaan; locator diperjelas berdasarkan isi sukses. Satu tes XLSX lama tidak menghasilkan preview karena pemilihan file terjadi pada transisi kontrol; tes sekarang menunggu tombol template aktif dan menggunakan file chooser dengan pemeriksaan actionability. Tidak menambahkan sleep atau mengubah parser untuk mengatasi tes tersebut. Regresi final lulus 86/86 tes browser desktop/ponsel (1,8 menit). Lint final dan git diff --check lulus. Migration tetap belum diterapkan, menunggu persetujuan bubble.

## Pemulihan build dan persiapan migration jurnal - 11 November 2026

- Menyelaraskan tipe sesi demo dengan SDK dan mempertahankan pemeriksaan klien pada pemuatan profil, dashboard, dan pengumuman.
- Pengunjung demo tanpa sesi diarahkan ke halaman masuk oleh rute terlindungi. Penyimpanan sesi demo hanya dibaca saat konfigurasi Supabase tidak tersedia.
- npm run check lulus, termasuk 81 tes unit/database. Seluruh 86 tes browser desktop/ponsel lulus setelah menjalankan Playwright dengan akses ke server lokal dan Edge.
- Pembacaan riwayat hosted mengonfirmasi delapan migration. Pemeriksaan metadata mengonfirmasi tabel dan dua fungsi jurnal belum ada. Tidak ada perubahan remote.

## Penerapan migration jurnal - 11 November 2026

- Migration jurnal diterapkan ke Supabase setelah persetujuan pengguna. Versi hosted 20261111070725 diselaraskan dengan nama berkas lokal.
- Metadata mengonfirmasi RLS, policy baca dan insert, trigger validasi aktif, serta pembatasan izin kolom. Security Advisor tidak melaporkan temuan.
- npm test lulus 81 tes. npm run check:supabase mengonfirmasi Auth aktif dan Data API menolak akses anonim ke seluruh 16 tabel. Pengujian menggunakan akun sekolah masih tertunda.

## Rekonsiliasi dokumen dan navigasi peran

- Menelaah tujuh lampiran dan mencatat kesenjangan fitur pada status proyek.
- Navigasi memakai peran profil sendiri, menandai halaman aktif, dan menampilkan tautan untuk modul yang dapat dibuka oleh pengguna. Pemeriksaan di modul dan Supabase tetap berlaku.
- npm run check lulus dengan 81 tes unit/database. Enam tes navigasi Playwright untuk guru, siswa dan orang tua lulus pada desktop dan ponsel dengan API tiruan.

## Tautan akun dan verifikasi wali

- Migration 20261111074620_account_relationships membuat relasi wali dan audit perubahan. RPC memvalidasi peran administrator dan kecocokan peran target, mencegah penggantian akun tanpa pencabutan, serta mencatat perubahan dalam transaksi yang sama. Retry identik tidak menambah audit.
- UI admin meninjau registri berdasarkan kode dan mengonfirmasi ID akun serta alasan sebelum menyimpan. Tidak ada perubahan akun atau data sekolah nyata saat penerapan migration.
- 82 tes lokal, empat tes browser desktop/ponsel dan pemeriksaan Data API anonim pada 18 tabel lulus. Pemeriksaan Security Advisor tertunda karena refresh OAuth konektor gagal.

## Ruang Orang Tua dan kehadiran anak

- RPC guardian_attendance memakai profil wali dan relasi terverifikasi pada setiap permintaan. Hasil hanya memuat nama anak aktif serta tanggal dan status hingga 30 catatan per anak.
- Migration 20261111075356_guardian_attendance diterapkan dan versi lokal diselaraskan. Eksekusi anonim ditolak, panggilan tanpa identitas kosong, dan Security Advisor tidak melaporkan temuan.
- Lint, TypeScript, build, 83 tes lokal dan dua tes browser portal wali lulus. Tes database memverifikasi pembatasan anak dan pencabutan. Tes browser memakai API tiruan di desktop dan ponsel.

## Penyusunan dan pemeriksaan modul ajar

- Menambah alur draf, pengajuan, revisi, persetujuan, dan arsip. Akses guru mengikuti penugasan aktif. Kepala sekolah berwenang memeriksa, sementara administrator memiliki akses baca atas modul yang sudah diajukan.
- Database mengendalikan transisi dan mencatat audit status. UI menyertakan versi baris saat menyimpan untuk mendeteksi perubahan serentak.
- Migration 20261111080033_teaching_modules diterapkan dan berkas lokal diselaraskan. Build, 84 tes lokal dan dua tes browser desktop/ponsel lulus. Security Advisor tidak melaporkan temuan.

## Supervisi Akademik

- Mengimplementasikan empat tahap, validasi skor dan kelengkapan, versi baris untuk perubahan serentak, audit transisi, serta publikasi hasil ke guru terkait.
- Migration 20261111080735_academic_supervision diterapkan dan diselaraskan. RLS, dua trigger dan pembatasan akses anonim diperiksa. Security Advisor tidak melaporkan temuan.
- Build, 85 tes lokal dan dua tes browser penjadwalan lulus. Port Playwright dapat diatur dengan PLAYWRIGHT_PORT ketika port bawaan dipakai proses lain.

## Laporan Supervisi

- Menambahkan laporan khusus kepala sekolah dengan filter tanggal di server, status tahap, target tindak lanjut, status publikasi dan CSV. Perubahan filter menghapus hasil sebelumnya.
- npm run check lulus dengan 85 tes lokal. Empat tes browser desktop dan ponsel untuk laporan, unduhan dan penjadwalan lulus dengan API tiruan.

## Penyimpanan otomatis observasi

- Menyimpan skor dan catatan setelah jeda input. Simpan manual dan otomatis memakai satu pengunci permintaan serta filter revisi yang sama.
- Isian tetap di formulir bila penyimpanan tidak dikonfirmasi. Pengguna dapat mencoba lagi atau memuat versi terbaru setelah membuang isian.
- Lint, TypeScript, build, 85 tes lokal dan enam tes browser supervisi lulus. Tidak memerlukan migration.

## Bukti privat supervisi

- Menambah bucket privat dengan kebijakan baca sesuai RLS sesi supervisi dan pembatasan unggah serta hapus pada tindak lanjut yang belum dipublikasikan.
- Migration 20261111082822_supervision_evidence diterapkan dan diselaraskan. Metadata bucket, batas ukuran, tiga policy dan Security Advisor diperiksa.
- Build, 85 tes lokal termasuk pembatasan RLS bukti, serta dua tes unggah browser desktop dan ponsel lulus.

## Ekspor Excel rekap absensi

- CSV dan XLSX memakai hasil rekap tersimpan yang sama. Workbook menyimpan kode dan nama sebagai teks, serta jumlah kehadiran sebagai angka.
- Build, 85 tes lokal dan enam tes browser rekap lulus. Tes browser membuka kembali hasil unduhan dan memeriksa jumlah baris, nol di awal kode, teks mirip rumus dan total numerik. Tidak memerlukan migration.

## Publikasi materi kelas

- Menambah draf materi teks dengan snapshot kelas dan mapel, konfirmasi publikasi, arsip dan filter versi baris. RLS membaca keanggotaan kelas dan relasi wali saat permintaan.
- Migration 20261111092126_class_materials diterapkan. RLS dan Security Advisor diverifikasi. Build, 86 tes lokal dan dua tes browser desktop/ponsel lulus.

## Publikasi tugas kelas

- Menambah jenis tugas dan tenggat pada alur kelas yang sudah ada. Materi lama tetap tampil di /materi.
- Migration 20261111092744_class_tasks diterapkan. RLS, constraint, trigger dan Security Advisor diperiksa. Build, 87 tes lokal dan empat tes browser lulus.

## Pemeriksaan workspace â€” 12 November 2026

Antarmuka TaskSubmissions sudah tersedia dan terhubung dari halaman tugas. Siswa dapat mengirim jawaban teks, sedangkan guru dapat membaca jawaban dengan pagination. Penerapan migration task_submissions di remote dan pengujian browser alur pengumpulan belum diverifikasi pada pemeriksaan ini.

npm run check berhasil: lint, TypeScript, 87 tes lokal dan build produksi lulus. Hasil ini tidak membuktikan seluruh kebutuhan PRD telah selesai. Pekerjaan terbuka tetap meliputi verifikasi pengumpulan, umpan balik dan penilaian, jadwal, administrasi dokumen, kehadiran guru, serta UAT akun sekolah.

## Pengumpulan jawaban tugas

- Menambahkan jawaban teks melalui /tugas. Database memvalidasi publikasi, tenggat WIB, identitas dan keanggotaan kelas saat pengiriman serta mencegah pengiriman ganda.
- Migration 20261111232717_task_submissions diterapkan. Build dan 87 tes lokal lulus, termasuk pembatasan akses guru, siswa dan wali. Security Advisor tidak melaporkan temuan.

## Verifikasi pengumpulan tugas â€” 12 November 2026

Riwayat Supabase diperiksa langsung: migration task_submissions belum diterapkan. Seluruh 87 tes lokal lulus, termasuk pengumpulan, pengiriman ganda dan pembatasan akses. Tes browser baru memeriksa pengiriman jawaban serta pemuatan ulang halaman. Eksekusi browser belum berhasil diverifikasi karena server pengujian tidak mencapai kondisi siap. Penerapan remote dan verifikasi browser masih tertunda.
# Verifikasi pengumpulan dan pemulihan koneksi â€” 12 November 2026

- Mengonfirmasi migration `20261111232717_task_submissions` pada riwayat Supabase; metadata menunjukkan RLS aktif dan akses SELECT anonim ditolak. Tidak membaca data pengguna.
- Mengunci pengiriman ulang ketika hasil permintaan belum diketahui sampai pemeriksaan status berhasil. Isian jawaban dipertahankan ketika koneksi gagal.
- Menambahkan skenario browser untuk respons hilang dan konflik unik, termasuk pemeriksaan hanya satu permintaan pengiriman dan jawaban tetap tampil setelah halaman dimuat ulang.
- Validasi: `npm run check` lulus (87 tes, lint, TypeScript, build); enam tes browser terfokus lulus di Edge desktop dan ponsel pada port pengujian 5193.
- Mengoreksi catatan status migrasi yang bertentangan. UAT akun sekolah dan implementasi penilaian/umpan balik masih terbuka.

# Umpan balik tugas â€” 12 November 2026

- Rekonsiliasi PRD bagian 5.7/5.8, RBAC, API dan blueprint database: umpan balik tugas wajib; siswa/wali hanya membaca hasil terbit. Skema nilai resmi belum ditetapkan dalam PRD sehingga tahap ini tidak mengasumsikan skala angka.
- Menambahkan `TaskFeedback` pada jawaban siswa/guru dan panel baca wali. Draf memakai pemeriksaan revisi, publikasi memerlukan tinjauan draf tersimpan, kegagalan simpan meminta pemuatan ulang, hasil terbit dikunci.
- Menambahkan `task_feedback` dan `task_feedback_events`, pembatasan hak kolom, RLS, validasi guru penulis dengan penugasan aktif, pemeriksaan siswa/wali terverifikasi, serta riwayat draf yang hanya terbaca pihak berwenang.
- Migrasi diterapkan dan nama lokal diselaraskan ke `20261111233649_task_feedback`. Metadata menunjukkan RLS aktif/anon ditolak pada kedua tabel; Security Advisor kosong. Tidak mengakses data pribadi.
- Validasi: lint, TypeScript, 88 tes lokal dan build lulus. Delapan tes browser lulus pada eksekusi pertama; dua tes guru gagal karena selector mencocokkan paragraf dan textarea, diperbaiki lalu keduanya lulus. Total sepuluh skenario terfokus diverifikasi pada desktop/ponsel.
- Terbuka: UI riwayat/pengawasan, koreksi hasil terbit, asesmen numerik sesuai skema sekolah, laporan akademik dan UAT.

# Asesmen akademik â€” 12 November 2026

- Mengikuti keputusan eksplisit pengguna: nilai maksimum per asesmen dan publikasi manual guru sesuai penugasan, tanpa perhitungan rapor otomatis.
- Membuat halaman `/asesmen`: daftar berhalaman, pembuatan, metadata draf, daftar peserta, nilai/catatan per siswa, tinjauan publikasi, koreksi beralasan serta riwayat. Siswa/wali mendapat tampilan baca hasil terbit; admin/kepala sekolah hanya pengawasan.
- Menambahkan `assessments`, `assessment_results`, `assessment_result_events`, snapshot peserta aktif, validasi angka/tanggal, RLS dan hak kolom. Nilai kosong tidak dihitung sebagai nol. Publikasi memerlukan seluruh peserta dinilai. Perubahan nilai menaikkan revisi asesmen; koreksi dan publikasi memakai kunci baris asesmen. Setiap alasan koreksi dikonsumsi untuk satu mutasi dan tersimpan dalam audit.
- Menemukan dan memperbaiki policy SELECT yang semula tidak mengenali baris baru saat INSERT RETURNING; akses guru pada baris baru kini memakai atribut baris langsung, sementara pembacaan hasil keluarga tetap menggunakan pemeriksaan identitas/tautan terverifikasi.
- Migration diterapkan sebagai `20261111234856_academic_assessments`; nama lokal diselaraskan. Metadata RLS/izin dan Security Advisor diperiksa. Skrip pemeriksaan API diperluas untuk tabel tugas, umpan balik dan asesmen; seluruh pemeriksaan `limit=0` lulus tanpa membaca baris pengguna.
- Validasi: `npm run check` (93 tes, lint, TypeScript, build) lulus. Setelah memperkuat alasan koreksi, 60 tes database lulus ulang. Sepuluh tes browser desktop/ponsel diverifikasi melalui eksekusi awal dan pengulangan dua tes guru setelah perbaikan selector pengujian. Tes mencakup nilai nol, publikasi, koreksi, riwayat, konflik revisi, serta kontrol baca siswa/wali/kepala sekolah.
- Pekerjaan lanjutan: rekap/ekspor dan grafik akademik, hak wali kelas, perubahan peserta dan UAT. Tidak mengklaim seluruh PRD selesai.

# Rekap akademik dan skema sementara â€” 12 November 2026

- Menambahkan panel rekap di halaman asesmen: tanggal inklusif, kelas, mata pelajaran, publikasi untuk staf dan pilihan siswa berdasarkan ID. Ekspor CSV/Excel memakai hasil lengkap filter lintas halaman; grafik batang hanya nilai terbit untuk satu siswa dan pelajaran.
- Mempertahankan nilai nol, nilai belum diisi dan kode siswa berawalan nol. Persentase hanya skor/maksimum, tanpa perhitungan rapor atau bobot. Pengguna secara eksplisit menegaskan skema sementara menunggu aturan resmi; keputusan dan antarmuka diperbarui.
- Membatasi pemuatan 366 hari/500 baris, memeriksa exact count agar pemotongan API tidak menghasilkan laporan parsial, membatalkan permintaan lama saat filter berubah dan menghapus hasil/ekspor lama. Grafik menampilkan maksimal 30 asesmen terbit terbaru, tabel berhalaman 25.
- Migration `20261112051122_assessment_subject_identity` menambah FK subject_id dari penugasan, backfill transaksional, indeks dan trigger pengisian. Metadata hosted memastikan guard kembali aktif, RLS aktif, kolom wajib dan tidak dapat diubah klien. Security Advisor tidak melaporkan temuan.
- Menggunakan skill proyek SI STIR HEBAT dan akses data; membaca panduan rekap/berkas. Menyiapkan Node 24.22.3 dalam cache npm agar pemeriksaan sesuai runtime CI. Tidak mengubah Node sistem atau dependensi aplikasi.
- Validasi Node 24: `npm run check` lulus dengan 97 tes; 60 tes database dijalankan ulang setelah tambahan query join RLS dan lint final lulus. Dua belas tes Playwright desktop/ponsel lulus dengan API tiruan, termasuk membaca workbook yang diunduh. Mock awal perlu header CORS expose Content-Range dan skenario 403 untuk penolakan izin; setelah diperbaiki semua skenario lulus.
- Menyelaraskan README dengan fitur dan 20 migration aktual. Tidak membaca baris data pribadi, membuat akun nyata, atau melakukan deployment. PDF dan UAT tetap terbuka.

# PDF rekap akademik â€” 12 November 2026

- Menambahkan unduhan PDF lokal dari hasil rekap lengkap yang sudah dibatasi RLS dan filter. Semua bidang ekspor CSV/Excel dipertahankan dalam tujuh kolom gabungan, dengan periode/filter/waktu data dan penanda skema sementara. Tidak mengubah kontrak penilaian atau membuat migrasi.
- Memasang versi tetap pdfmake 0.3.14 dan @types/pdfmake 0.3.3 setelah memeriksa dokumentasi/release resmi. Audit npm saat instalasi tidak melaporkan kerentanan. Font dibundel, tanpa mengambil font atau mengirim data ke layanan PDF eksternal.
- Memisahkan mesin/font PDF di Vite agar dependensi besar tidak masuk vendor utama. Pemeriksaan statis build memastikan chunk non-PDF tidak mengimpor mesin/font PDF secara statis. Dua chunk PDF masih melewati ambang peringatan ukuran Vite; vendor utama sekitar 347 KB, keduanya hanya diperlukan saat ekspor.
- Memakai skill PDF untuk pemeriksaan artefak: fixture 80 baris dari `scripts/qa-academic-pdf.mjs`, ekstraksi pypdf/pdfplumber dan render Poppler. Menemukan header maksimum terbungkus dan baris terbelah, lalu memperbaiki label dan dontBreakRows. Semua 11 halaman final diperiksa, 80 baris serta margin dan header/footer tervalidasi.
- `npm run check` Node 24: 99 tes, lint, tipe dan build lulus. Dua belas tes browser rekap lulus; dua tes unduhan diulang setelah perbaikan tata letak dan lulus. PDF hasil browser diperiksa hanya memuat tiga hasil sesuai filter fixture, termasuk nol, kode berawalan nol dan belum dinilai. Hasil QA berada di test-results yang diabaikan Git.
- UAT akun sekolah, skema resmi, kewenangan wali kelas, perubahan peserta dan modul PRD lain tetap terbuka.


## Jadwal pelajaran â€” 13 November 2026

Fondasi `/jadwal` tersedia: admin membuat/mengubah/menonaktifkan jadwal mingguan dengan rentang tanggal dalam tahun ajaran, penugasan tetap, alasan wajib, audit database, dan revisi optimistis. Server menolak bentrok guru atau kelas, memeriksa kejadian hari dalam irisan periode, serta mengunci transaksi penulisan jadwal. Guru membaca sesuai penugasan aktif; siswa dan wali sesuai kelas dan hubungan terverifikasi. Kepala sekolah membaca; pending dan anonim ditolak. Daftar dipaginasi 25 item; admin/kepala sekolah dapat melihat jadwal nonaktif melalui mode pengelolaan.

Migration `20261113000504_lesson_schedules` diterapkan dan riwayat dicocokkan. Pemeriksaan metadata memastikan RLS aktif pada dua tabel dan INSERT langsung klien ditolak. Tidak membaca data pribadi. Node 24 `npm run check` lulus: 100 tes, lint, tipe, build. Empat tes browser khusus jadwal desktop/ponsel lulus dengan API tiruan (ditambah dua regresi supervisi yang ikut filter). Belum UAT sekolah; uji konkurensi beberapa koneksi belum dilakukan. Peringatan ukuran chunk PDF lama tetap ada.

Pekerjaan berikutnya: usulan perubahan jadwal oleh guru sesuai PRD, tampilan riwayat pengaturan, dan UAT. Skema nilai tetap sementara; tidak menghitung rapor otomatis.





Hasil final rilis 13 November: pengulangan mobile lulus 82/82. Total cakupan akhir browser 164 skenario lulus (82 desktop + 82 mobile pada run terpisah setelah server tes awal berhenti). URL repo GitHub masih menunggu pengguna.

## Audit kesesuaian workspace â€” 14 November 2026

Pemeriksaan langsung pada root aplikasi: npm run check lulus (lint, TypeScript, 101 tes, build). Build memberi peringatan chunk mesin PDF 790,69 KB dan font 855,16 KB. Browser dan UAT akun sekolah tidak diulang pada audit ini.

Fitur yang terkonfirmasi dalam kode mencakup asesmen, laporan akademik dan usulan jadwal. Pernyataan historis bahwa usulan jadwal masih pekerjaan berikutnya sudah tertinggal. Folder docs/references serta berkas PRD/RBAC tidak ditemukan dalam workspace starter, sehingga kesesuaian penuh terhadap dokumen asli belum dapat diverifikasi.

Git yang ditemukan masih repository induk D:/code, tanpa commit, dengan proyek my-app dan berkas induk lain ikut tercakup. Root aplikasi tetap D:/code/SI_STIR_HEBAT_Starter/si-stir-hebat sesuai AGENTS.md. Penataan repository perlu diselesaikan sebelum publikasi. Tabel contoh todos tercatat terpisah dan tidak memiliki alur UI sekolah.

Tanggal sekolah masih memakai Asia/Jakarta pada frontend dan migration. Konfirmasi zona waktu operasional sekolah diperlukan sebelum mengubah aturan tanggal/tenggat bersama-sama. Skema asesmen tetap sementara sesuai keputusan pengguna. Modul dokumen, kehadiran guru, fitur perkembangan siswa dan UAT masih perlu dituntaskan berdasarkan acuan resmi.
14 November 2026: Repo https://github.com/mariomagfii-sys/si-stir-hebat berhasil di-clone ke D:/code/SI_STIR_HEBAT_Starter/github-release. Paket rilis 108 berkas diunggah ke main, commit 86fe0e79224d4d607afdd30cfeb633a24b8a5fa9; git ls-remote cocok dengan HEAD lokal. Tidak menyertakan .env.local, .env, .vercel atau lampiran pribadi. CI GitHub belum diverifikasi (konektor memberi 404; Git CLI berhasil). Deployment Vercel dan aktivasi admin tetap belum selesai.
14 November 2026: Login Vercel berhasil melalui device authorization; proyek si-stir-hebat dibuat dan deployment CLI produksi READY (dpl_DHXi8ktz5chWQQji1wTJQdrLMjEk). URL publik https://si-stir-hebat-blue.vercel.app. Empat route HTTP 200; browser headless mobile memverifikasi login nyata (bukan demo), redirect /jadwal tanpa sesi, tidak meluber dan tidak ada pageerror. Hanya akses anonim, tidak membaca data pribadi. Node24 diselaraskan package/lock (push b07638d). Panduan produksi/aktivasi diunggah commit36f8c53. GitHub auto-deploy belum terhubung karena Vercel meminta GitHub Login Connection. Site URL/redirect Auth, aktivasi admin, login/email nyata dan UAT tetap belum terverifikasi. Tujuan PRD penuh belum selesai.

## Ringkasan sekolah dashboard ï¿½ 14 November 2026

PRD 5.1 ditindaklanjuti: admin/kepala sekolah melihat jumlah siswa, guru dan kelas berstatus aktif. Query HEAD dengan exact count, bukan mengunduh baris atau menghitung halaman; RLS tabel tetap berlaku. Label menjelaskan kelas mencakup seluruh tahun ajaran dan siswa berasal dari registri, bukan enrollment. Nol, belum dimuat dan gagal dibedakan. Partial failure mempertahankan jumlah yang berhasil; retry tersedia. Tidak ada query ringkasan pada guru/siswa/wali/pending. Tautan menuju data master terkait tersedia.

npm run check Node24 lulus 101 tes, lint, tipe dan build. Sepuluh tes browser khusus ringkasan desktop/ponsel lulus, meliputi jumlah1205, nol, missing count, retry dan pembatasan permintaan peran. Tidak ada perubahan database atau pembacaan data pribadi. Commit eb1d4f8 sudah dipush; deployment produksi baru sedang diverifikasi. Dashboard PRD masih perlu progres supervisi, administrasi, aktivitas/notifikasi dan ringkasan spesifik guru/keluarga; jangan menganggap bagian5.1 selesai penuh.
Deployment ringkasan dashboard terverifikasi READY; smoke produksi anonim lulus ulang. Tidak menguji akun admin nyata.


## Optimasi font PDF - 14 November 2026

Build hanya menyertakan Roboto normal dan tebal untuk rekap akademik, tetap dimuat saat ekspor. Chunk font 855,16 ke 419,57 KB (gzip 465,45 ke 225,08 KB); mesin PDF masih 790,69 KB. Node 24 `npm run check` lulus (104 tes, lint, typecheck, build); tes unduhan desktop dan ponsel lulus dengan API tiruan. Varian italic perlu ditambahkan jika kelak digunakan. UAT sekolah belum dilakukan.


## Fondasi komunikasi lokal - 14 November 2026

Migration 20261114083827 dan API pesan/penerima dibuat dengan RLS, penugasan dan relasi aktif, serta pesan append-only. Tes PGlite mencakup peran dan pencabutan; npm run check Node 24 lulus 108 tes, lint, tipe, build. Migration belum diterapkan: riwayat hosted belum mencatat student_habits yang lebih awal. UI, advisor dan UAT belum dilakukan.

## Stabilisasi suite browser dan checklist UAT - 14 November 2026 (Kilo/QA)

- Selector alert dipersempit ke `getByRole('alert').filter({ hasText })` di seluruh suite agar tidak ambigu ketika beberapa `alert` tampil bersamaan.
- Uji impor XLSX desktop memakai `setInputFiles` langsung (bukan dialog file natif) dan batas 15 detik untuk preview yang diproses di worker.
- `vite.config.ts` menonaktifkan watcher HMR hanya ketika `VITE_TEST_NO_WATCH=1` (disetel oleh `playwright.config.ts`); ini menghentikan crash `EBUSY` yang sebelumnya mematikan server tes dan memicu `ERR_CONNECTION_REFUSED` massal.
- Ditambahkan 7 skenario penolakan lintas peran: `/tautan-akun` untuk guru/siswa/wali/pending dan `/supervisi` untuk siswa/wali/pending; dipastikan pesan penolakan tampil dan tidak ada tombol aksi.
- `docs/UAT_CHECKLIST.md` dibuat sebagai daftar periksa siap isi per peran (langkah, hasil diharapkan, L/G, catatan), melengkapi `PANDUAN_UAT.md`.
- Verifikasi: tiga run browser penuh berturut-turut 194/194 lulus (desktop + ponsel) dengan API tiruan; `npm run check` Node 24 lulus 109 tes, lint, typecheck, build (peringatan chunk PDF tetap).
- Batas: belum diuji dengan akun sekolah nyata, email pemulihan, maupun UI komunikasi (belum ada). Tidak ada perubahan migration atau data hosted.

## Cakupan modul materi/tugas - 14 November 2026 (Kilo/QA)

- Menambah dua skenario browser: siswa membaca materi terbit tanpa kontrol penulisan, dan guru membuat draf tugas dengan penugasan, judul, instruksi, serta tenggat.
- Memastikan muatan POST memuat `kind: task`, `assignment_id`, `due_on`, dan pesan "Draf tugas tersimpan." setelah respons terkonfirmasi.
- Verifikasi: `npm run lint` bersih; suite penuh 198/198 lulus pada desktop dan ponsel (API tiruan). Belum diuji dengan akun sekolah nyata.

## Cakupan modul ajar - 14 November 2026 (Kilo/QA)

- Menambah skenario guru menyimpan draf modul ajar: pemilihan penugasan aktif, judul, tujuan, dan kegiatan; memastikan muatan POST serta pesan "Modul ajar tersimpan." dan modul tampil di daftar.
- Verifikasi: `npm run lint` bersih; suite penuh 200/200 lulus pada desktop dan ponsel (API tiruan). Belum diuji dengan akun sekolah nyata.

## Pengajuan modul ajar dan matriks cakupan - 14 November 2026 (Kilo/QA)

- Menambah skenario guru mengajukan draf modul: PATCH `status: submitted` dengan revisi, pesan "Status modul diperbarui." dan status daftar menjadi "Diajukan".
- Menambah `docs/QA_COVERAGE.md`: matriks modul terhadap skenario yang sudah ada dan yang belum tercakup.
- Verifikasi: skenario baru lulus terarah di desktop (1/1). Suite penuh **belum** diverifikasi ulang: run terakhir (log `test-results-kilo-8.log`) baru mencapai 36/202 saat sesi dijeda. `npm run lint` bersih. UAT akun sekolah tetap terbuka.

## CI, bundel, dan operasional - 15 November 2026 (Kilo/QA)

- `scripts/check-migrations.mjs` dan `scripts/check-ci.mjs` dirangkai ke depan `npm run check`; `.github/pull_request_template.md` dan `docs/CI_RUNBOOK.md` ditambahkan. Uji negatif menolak timestamp ganda, nama salah, dan urutan `komunikasi` sebelum `student_habits`.
- `scripts/smoke-production.mjs` memeriksa beranda, fallback SPA, akun demo di bundel, dan penolakan REST anonim. Terhadap build lokal: 3/4 lulus; pemeriksaan akun demo gagal sesuai temuan S-01. `docs/RUNBOOK_OPERASIONAL.md` memuat rollback, checklist Site URL/redirect, dan monitoring.
- `docs/archive/L11_BUNDEL_CACHE.md` mencatat muatan awal 758,72 kB (gzip 213,92 kB); chunk PDF dan XLSX tetap lazy. Usulan header cache belum diterapkan.
- Batas: `npm run check` penuh belum lulus karena `src/app/Password.tsx` sedang disunting agen lain (`TS6133`, `TS2304`). Run GitHub Actions, branch protection, smoke produksi, dan monitoring belum diverifikasi.

## L14 - suite penuh 202/202 - 15 November 2026 (Kilo/QA)

- `npm run test:browser` penuh (desktop + ponsel, API tiruan, port 5191) selesai 202/202 lulus dalam 7,2 menit. Log: `docs/qa-logs/test-browser-2026-11-15-202-lulus.log`.
- `docs/QA_COVERAGE.md` diperbarui: 202 skenario, rute `/komunikasi` dicatat belum ada tes.
- `npm run check` penuh **belum** lulus pada 15 November 2026 karena `src/features/komunikasi/Communication.tsx` (sedang disunting) gagal typecheck. Gerbang CI Kilo (`check-migrations`, `check-ci`) lulus.

## Pengamanan demo dan penyelesaian UI Komunikasi â€” 15 November 2026

- Mode demo digate ketat pada `import.meta.env.DEV === true` dan Supabase yang tidak terkonfigurasi. Untuk build, Vite mengganti modul demo dengan stub; `scripts/check-demo-bundle.mjs` memeriksa seluruh JS hasil build. Tidak ada perubahan akun, Auth hosted, atau data.
- Alur kirim Komunikasi mempertahankan ID dan isi pesan ketika respons belum diketahui, mencari ID sebelum retry, lalu memverifikasi hasil setelah galat. Daftar pesan memuat 25 baris per halaman dengan sentinel pagination agar tidak melewatkan baris batas.
- Tes ditambah untuk gate demo, pagination API, respons kirim hilang, dan halaman pesan UI. Tidak ada migration atau perubahan hosted.
- Verifikasi: `npm run check` lulus (116 tes unit/database, lint, typecheck, pemeriksaan migration/CI, build dan bundel tanpa akun demo). Tes Komunikasi browser lulus 2/2 per desktop dan ponsel.
- Suite browser penuh: 212/216 lulus; empat kegagalan terjadi saat `browserContext.close` karena berkas trace/zip tidak ditemukan (`ENOENT`). Keempat skenario lulus pada pengulangan terarah. Suite penuh belum berstatus lulus.
- Belum: migration `student_habits` dan `komunikasi` hosted, keputusan RBAC/retensi/pengawasan Komunikasi, smoke produksi, CI hosted, dan UAT akun sekolah. Jangan commit/push/deploy sebelum worktree bersama ditinjau dan perubahan agen lain dipisahkan.

# Backend security, dokumen, notifikasi, kebiasaan â€” 20 November 2026 (Codex)

- Memperketat konfigurasi Supabase produksi menjadi URL sah + publishable key `sb_publishable_...`; fixture akun demo dipindah ke `tests/fixtures/` dan production stub diuji tanpa storage session.
- Menambahkan migration lokal berurutan untuk drop `todos` dengan guard baris kosong, policy feedback author-only drafts, versi/review/event dokumen, rekap mingguan kebiasaan, fanout notifikasi generik, serta katalog kebiasaan dan pembersihan metadata validasi. Tidak menyunting 23 migration hosted.
- Migration dokumen menutup persetujuan oleh administrator; hanya kepala sekolah dapat menyetujui/menolak. Versi, review, dan event audit mengikuti RLS dokumen. API daftar, versi, tinjauan, dan status berbasis revision guard ditambahkan.
- Migration notifikasi menghasilkan judul/isi generik, referensi domain, dan event key dedupe untuk pengumuman terbit, dokumen/modul ajar, supervisi, laporan absen, serta pesan komunikasi. API menambah tipe/reference fields.
- Rekap kebiasaan mengeluarkan jumlah hari diharapkan, terisi, belum diisi, serta jumlah indikator true; tidak membuat ranking. Helper membatasi data ke siswa sendiri, anak tertaut, atau kelas tugas.
- Bukti lokal: Node v24.22.3, `npm test` 129/129; `node scripts/check-migrations.mjs` 35 migration OK; `node --test tests/database.test.mjs` 70/70. Build negatif Vite tanpa env berhenti (exit 1). Full `npm run check` belum hijau karena typecheck menunggu Qoder menambah label kategori UI.
- Hosted read-only: 23 versi hosted = 23 awal lokal, todos count 0; Security Advisor memiliki satu WARN perlindungan kata sandi bocor. Tidak ada migration atau setting hosted diubah.
- Belum: migration hosted, API upload dokumen end-to-end, RPC absensi guru, RPC dashboard/performance EXPLAIN, retensi diuji lokal, deploy, smoke production, merge. D7 dipertahankan; konflik X6 dicatat di `AI_COORDINATION.md`.
## Codex backend â€” 20 November 2026 (pembaruan)

- PGlite dan API backend: `todos` guard/drop, draft-feedback owner-only, tests Storage supervision evidence, dokumen sekolah kategori/versi/review/audit + pembersihan draft tanpa file, fanout notifikasi, teacher attendance dengan idempotensi dan koreksi disetujui kepala sekolah, katalog 7 kebiasaan + rekap mingguan. Retensi diuji dengan Auth sintetis.
- Tes penuh Node v24.22.3: 134/134 lulus, lint dan typecheck lulus. `npm run check` tidak mencapai status hijau karena Vite gagal menulis ke `dist/` di sandbox; eskalasi ditolak auto-review. Build output tidak dihapus manual. Probe di root lulus, probe di `dist/` gagal.
- Migration: 37 lokal, 23 hosted; checker lulus. Tidak ada hosted write. Advisor read-only masih melaporkan satu WARN leaked-password protection, sehingga penerapan ditahan.
- X6 guardian absence tetap review-only sesuai D7; operasi otomatis mengubah absensi siswa sengaja belum dibuat. X9 belum memverifikasi FK audit historis atau Supabase lokal.
- Tersisa: X8 indeks/EXPLAIN/dashboard RPC, X10 deploy, X11 review/merge. Tidak ada commit atau perubahan UI oleh Codex.
## X8 dashboard overview â€” 20 November 2026 (pembaruan)

- Menambahkan migration `20261120044500_dashboard_overview` dan API `getDashboardOverview(client: SupabaseClient): Promise<DashboardOverview>`.
- EXPLAIN ANALYZE PGlite atas dataset 50.000 modul sintetis mengukur submitted 8,46 ms â†’ 1,24 ms dan returned 7,08 ms â†’ 1,53 ms setelah partial index; stage=4 index lebih lambat (12,95 â†’ 17,98 ms) dan active students tetap seq scan. Migration hanya memuat dua partial index status modul. Ini bukti simulasi lokal, bukan benchmark hosted.
- RPC satu panggilan mengembalikan profil, hitungan registri aktif, supervisi tahap 1â€“4, modul submitted/returned, jumlah pengumuman dan tiga item terbit terbaru. Hanya administrator/kepala sekolah; PGlite menguji role tersebut dan penolakan guru/anon.
- `npm test` Node v24.22.3: 137/137 lulus; migration checker: 38 file berurutan; database+API terfokus 75/75; typecheck dan lint lulus.
- UI belum dialihkan ke RPC (permintaan lintas AI ke Qoder dicatat di `docs/AI_COORDINATION.md`). Indeks parsial tetap menunggu EXPLAIN ANALYZE atas dataset sintetis representatif. Tidak ada hosted write.

## X6 laporan wali menulis absensi setelah konfirmasi â€” 20 November 2026 (Codex)

- Migration lokal `20261120050000_guardian_absence_attendance` memperbarui RPC review laporan: keputusan `confirmed` dari guru kelas yang berwenang mencatat status `absent` dengan alasan laporan melalui `school_private.save_attendance()`. Perubahan absensi, revision/audit, dan konfirmasi laporan berada dalam transaksi yang sama.
- RPC mensyaratkan tepat satu sesi dan catatan roster untuk siswa/tanggal tersebut. Jika tidak ada atau ambigu, error SQLSTATE `55000` membatalkan transaksi dan laporan tetap pending; `needs_revision` tidak mengubah absensi. Pengiriman laporan wali sendiri tetap tidak mengubah absensi.
- PGlite database test lulus 73/73, mencakup konfirmasi dan audit, stale revision, invalid decision, roster historis yang tidak tersedia (rollback), serta pencabutan relasi wali. Check penuh terbaru ada pada entri X0 di bawah.
- Tidak ada migration hosted yang diterapkan. Qoder menambahkan UI penanganan SQLSTATE `55000`; tes alur ini lulus desktop/mobile dalam suite penuh.

## X0 dan X11 gerbang lokal â€” 20 November 2026 (Codex)

- Setelah integrasi Dashboard ke `dashboard_overview`, penanganan UI laporan wali `55000`, dan indikator pemotongan opsi 1000/200 dari Qoder, `npm run check` Node v24.22.3 kembali lulus EXIT 0: migration 39, check-ci, lint, typecheck, 137/137 tes, build 1.781 modul, audit 26 berkas JS tanpa akun demo.
- Build memakai URL/key Supabase sintetis proses-lokal; tsbuildinfo dialihkan sementara ke `%TEMP%`, lalu dua tsconfig dipulihkan byte-identik. `dist/` diperbarui dengan izin pemilik. Peringatan chunk PDF 790,69 kB masih ada.
- Suite browser penuh terkini lulus **304/304** pada desktop/mobile di port 5377 (12,7 menit); log persisten `%TEMP%\\qoder-qa-2026-11-18\\browser-full-55000-5377.log` berakhir EXIT 0. Tes mencakup dashboard RPC, UI error X6, dan opsi referensi terpotong.
- Branch `ai/qoder-palette-d8` tetap memuat perubahan bersama staged/unstaged; tidak commit, merge, push, deploy, atau mengubah hosted.

## Pemulihan commit UI â€” 20 November 2026 (Qoder)

- Commit Q15 `80e36e7` (pesan `55000` laporan wali), `6d1082e` (re-audit + `QA_COVERAGE` 304/304), lalu pemeriksaan konsistensi impor relatif atas HEAD.
- Ditemukan HEAD merujuk berkas yang belum pernah di-commit. Dipulihkan: `src/components/ui/ReferenceNotice.tsx` (`b0e3600`), `src/lib/auth-context.tsx` dan `src/lib/dashboard-overview.ts` (`2ce1ca2`).
- Sisa impor yang belum ada di HEAD: `src/features/student-habits/api/index.ts` dan `src/features/parents/api/absence-reports.ts` (milik Codex, untracked). Upaya menyertakannya tanpa mengubah isi ditolak auto-review, jadi menunggu Codex (tercatat di `AI_COORDINATION.md`).
- Wiring tertahan di working tree: `src/app/App.tsx` (rute lazy `/komunikasi`, `/kebiasaan`, `/notifikasi`, `/laporan-ketidakhadiran`), `Communication.tsx`, `NotificationCenter.tsx`, `tests/browser/communication.spec.ts`, `tests/browser/notifications.spec.ts`; menunggu `src/features/notifications/api/index.ts` (X5).
- Tidak ada perubahan migration, API, atau hosted. Tidak ada klaim branch hijau: working tree tetap sesuai bukti `archive/REAUDIT_HANDOFF_2026-11-20.md` (suite 304/304 port 5377; check EXIT 0 137/137).

## Suite 306/306 dan tes pemotongan Data sekolah â€” 20 November 2026 (Qoder)

- `tests/browser/app.spec.ts`: tes baru `master data announces a truncated reference list instead of hiding it` â€” 1001 referensi siswa memunculkan status `ReferenceNotice` dan tombol tambah relasi tetap aktif; sebelumnya hanya opsi asesmen yang teruji.
- Run port 5381 menemukan satu kegagalan: assertion `Peran sekolah Anda belum ditetapkan.` melihat fallback Suspense `Memuat halamanâ€¦` lebih dari 5 detik pada chunk rute lazy yang masih dingin. Assertion diberi batas 15 detik; uji tunggal lulus 2/2 pada port dingin 5382.
- Bukti akhir: suite penuh **306/306 lulus** port 5383 (7,3 menit, log `%TEMP%\qoder-qa-2026-11-18\browser-full-5383.log`); `npm run check` EXIT 0 (39 migration, CI, lint, typecheck, 137/137, build 1.781 modul, 26 JS; log `...\check-5383.log`).
- Tidak ada perubahan migration, API, hosted, atau klaim UAT.

## Suite 308/308 dan tes arsip materi â€” 20 November 2026 (Qoder)

- `tests/browser/app.spec.ts`: tes baru `teacher archives a published material after confirmation` â€” materi terbit diarsipkan lewat dialog konfirmasi; tidak ada PATCH sebelum "Ya, lanjutkan", badan PATCH `{status:'archived'}` dengan `revision=eq.2`, pesan "Materi diarsipkan.", baris berubah menjadi "Diarsipkan", dan tombol arsip hilang. Menutup kesenjangan "arsip oleh guru" di matriks QA.
- Bukti: suite penuh **308/308 lulus** port 5387 (7,0 menit, EXIT 0; log `%TEMP%\qoder-qa-2026-11-18\browser-full-5387.log`); `npm run check` Node v24.22.3 EXIT 0 (39 migration, CI, lint, typecheck, 137/137, build 1.781 modul, 26 JS tanpa akun demo; log `...\check-5387.log`).
- Tidak ada perubahan migration, API, hosted, atau klaim UAT. Angka kanonik browser kini 308/308; 306/306 port 5383 tetap tercatat sebagai riwayat.

## Suite 310/310 dan tes persetujuan/pengarsipan modul ajar â€” 20 November 2026 (Qoder)

- `tests/browser/app.spec.ts`: tes baru `principal approves then archives a submitted teaching module` â€” kepala sekolah menyetujui modul berstatus `submitted` dengan catatan pemeriksaan, lalu mengarsipkan modul yang sudah `approved`. PATCH disertai `revision=eq.3`; badan pertama `{status:'approved', review_note:'Lengkap dan sesuai.'}`, badan kedua `{status:'archived'}`; baris berubah menjadi "Disetujui" lalu "Diarsipkan". Menutup kesenjangan persetujuan/arsip modul ajar di matriks QA.
- Run port 5389 tidak valid: server Vite kehabisan heap (`FATAL ERROR: Committing semi space failed`) pada tes ke-43 sehingga sisa tes gagal `ERR_CONNECTION_REFUSED` (42/310). Run diulang dengan `NODE_OPTIONS=--max-old-space-size=4096 --max-semi-space-size=64` di port 5391 dan bersih.
- Bukti akhir: suite penuh **310/310 lulus** port 5391 (7,8 menit, EXIT 0; log `%TEMP%\qoder-qa-2026-11-18\browser-full-5391.log`); `npm run check` Node v24.22.3 EXIT 0 (39 migration, CI, lint, typecheck, 137/137, build 1.781 modul, audit bundel tanpa akun demo; log `...\check-5391.log`).
- Tidak ada perubahan migration, API, hosted, atau klaim UAT. Angka kanonik browser kini 310/310; 308/308 port 5387 dan 306/306 port 5383 tetap tercatat sebagai riwayat.

## Suite 312/312 dan pemilih anak untuk wali â€” 20 November 2026 (Qoder)

- `tests/browser/habits.spec.ts`: tes baru `parent with two linked children picks one child and saves for that child only` â€” wali dengan dua anak melihat pilihan "Pilih murid" berisi dua anak, berganti ke anak kedua (riwayat anak pertama hilang dari daftar), menandai satu kebiasaan, lalu menyimpan. Payload POST hanya berisi `student_id` anak yang dipilih; status berubah menjadi "sudah diisi" setelah muat ulang; tidak ada luapan horizontal di desktop maupun ponsel. Menutup kesenjangan "form wali dengan beberapa anak" di matriks QA dan menguatkan D6 (wali hanya mengisi untuk anak tertaut).
- `tests/browser/app.spec.ts`: tes impor XLSX dibuat tahan terhadap muat ulang Vite. Parser adalah chunk yang dimuat malas; pre-bundling Vite pada unggahan pertama dapat memuat ulang halaman dan menghapus berkas terpilih, sehingga pratinjau tidak pernah tampil (satu kegagalan di run port 5397). Pemilihan berkas kini diulang lewat `expect(...).toPass` sampai pratinjau benar-benar tampil; assertion isi tabel, larangan mutasi sebelum konfirmasi, dan hasil akhir tidak dilonggarkan.
- Insiden lingkungan (bukan kegagalan aplikasi): run port 5395 tidak valid karena `node_modules` dikosongkan proses instalasi agen lain di tengah run (galat `Cannot find package '@playwright/test'`, 189 tes tidak berjalan). Run diulang setelah dependensi pulih.
- Bukti akhir: suite penuh **312/312 lulus** port 5401 (8,8 menit, EXIT 0; log `%TEMP%\qoder-qa-2026-11-18\browser-full-5401.log`); `npm run check` Node v24.22.3 EXIT 0 (39 migration, CI, lint, typecheck, 137/137, build 1.781 modul, 26 JS tanpa akun demo; log `...\check-5401.log`).
- Tidak ada perubahan migration, API, hosted, atau klaim UAT. Angka kanonik browser kini 312/312; 310/310 port 5391, 308/308 port 5387, dan 306/306 port 5383 tetap tercatat sebagai riwayat.
- Koreksi angka usang (hanya dokumen): `AGENTS.md` bagian "Canonical counts" masih menyebut 127/127, 32 migration, dan 228/228 port 5358; kini menunjuk pasangan kanonik (137/137, 39 migration lokal dengan 16 belum hosted, 312/312 port 5401, log `check-5401.log`/`browser-full-5401.log`) dan menyebut angka lama sebagai riwayat. Daftar migration lokal di baris di atasnya juga diperbarui dari 32/sembilan belum hosted menjadi 39/16 belum hosted. `docs/AI_COORDINATION.md` mendapat catatan supersede di bagian Qoder karena catatan Codex masih menyebut 306/306 port 5383 sebagai angka terbaru, dan `docs/archive/DELIVERY_GATE_2026-11-20.md` mendapat catatan status bahwa angka eksekusinya berasal dari run saat dokumen dibuat. Tidak ada perubahan kode, tes, migration, atau hosted; tidak ada run ulang karena hanya teks dokumen.
- Tidak ada berkas yang di-commit pada langkah koreksi angka ini: `AGENTS.md`, `AI_COORDINATION.md`, `IMPLEMENTATION_LOG.md`, dan `archive/DELIVERY_GATE_2026-11-20.md` semuanya berada di aliran kerja bersama yang indeksnya berisi berkas staged milik agen lain (`.github/pull_request_template.md`, `package.json`, `playwright.config.ts`, `scripts/*.mjs`, `vite.config.ts`); commit terfokus tidak dapat diambil tanpa menyapu pekerjaan mereka. Dokumen akan ikut ter-commit saat Codex merge.
- Dua kesenjangan QA yang tidak bisa ditutup dari sisi UI dicatat sebagai "Permintaan Lintas AI" (Qoder â†’ Codex): badge jumlah notifikasi belum dibaca di navigasi (butuh sumber data lintas halaman; `NotificationCenter` hanya menghitung 25 baris halaman aktif) dan ringkasan dashboard guru/wali (`dashboard_overview()` hanya untuk administrator/kepala sekolah). Tidak ada RPC, migration, atau halaman baru ditambahkan.
- Verifikasi ulang fokus 20 November 2026: `tests/browser/habits.spec.ts` pada working tree bersama (sesudah perubahan backend Codex) 10/10 lulus desktop + ponsel dalam 43,6 detik, EXIT 0, port 5411 (log `%TEMP%\qoder-qa-2026-11-18\habits-5411.log`). Bukti fokus. Suite penuh terbaru sesudah perubahan berikutnya lulus 402/402; lihat entri paling atas dokumen.
- `AGENTS.md` belum di-commit oleh Qoder: berkas itu memuat bagian "Owner override terbaru â€” 20 November 2026" yang belum di-commit milik Codex dan menyebut 35 migration lokal/12 belum hosted; angka itu kini 39/16 sehingga perlu diperbarui Codex saat ia meng-commit bagiannya. Perubahan Qoder hanya pada dua baris "Current handoff baseline" (daftar migration dan canonical counts).
- Rekap minggu ini di 7 Kebiasaan (UI, 20 November 2026): `StudentHabits.tsx` memakai RPC Codex `habit_weekly_summary` yang sudah ada tetapi belum terpakai UI. Bagian "Rekap minggu ini" menampilkan `days_filled`/`days_expected`/`days_missing` dan hitungan per indikator untuk murid terpilih, dengan kalimat "belum diisi, bukan berarti tidak dilakukan" dan "bukan peringkat", tanpa angka lain antarmurid. Status loading, galat dengan tombol coba lagi, dan kosong tersedia. `weekStartOf` menghitung Senin dari `schoolToday()`. Tidak ada perubahan API, migration, atau RPC; kontrak tetap milik Codex.
- Tes rekap habits historical: `tests/browser/habits.spec.ts` menambah tiruan; suite penuh terbaru setelah skenario ini lulus 402/402 (lihat entri paling atas).
- `npm run check` Node v24.22.3 EXIT 0 pada working tree ini: `Migration OK: 39 berkas`, lint, typecheck, 137/137 tes unit/database, build 1.781 modul, `Bundel produksi OK: 26 berkas JavaScript tanpa akun demo` (log `%TEMP%\qoder-qa-2026-11-18\check-habits-weekly.log`). Run suite penuh ulang pada port 5415 dihentikan sebelum selesai karena laju ~3 dtk/tes (dugaan beban dari proses lain di worktree bersama); angka kanonik browser tetap 312/312 port 5401 dan tidak diklaim ulang.
- Commit Qoder `6d7563c` (branch `ai/qoder-palette-d8`) memuat `StudentHabits.tsx`, `habits.spec.ts`, `QA_COVERAGE.md`, `PROJECT_STATUS.md`, `IMPLEMENTATION_LOG.md`, dan `AI_COORDINATION.md` lewat `git commit --only`; indeks staged milik agen lain tidak disentuh. `docs/archive/DELIVERY_GATE_2026-11-20.md` masih untracked sehingga belum bisa ikut lewat `--only`.
- Kepatuhan R-02 diperbaiki (20 November 2026): legenda formulir di `StudentHabits.tsx` memakai em dash (`Catatan harian â€” ...`), satu-satunya karakter em dash di `src` dan bertentangan dengan klaim gate. Diganti titik dua (`Catatan harian: ...`); enam assertion `habits.spec.ts` disesuaikan. `grep` em dash pada `src` kini kosong. Verifikasi ulang: 10/10 desktop + ponsel, 1,3 menit, EXIT 0, port 5417 (log `%TEMP%\qoder-qa-2026-11-18\habits-5417.log`).

## Codex â€” Gerbang demo dan kontrak backend â€” 20 November 2026

- `docs/API_CONTRACT.md` merangkum tipe dan fungsi komunikasi, dokumen, notifikasi, laporan absensi wali, absensi guru, 7 Kebiasaan, serta `dashboard_overview()`.
- `src/lib/config.ts` mengekspor `isConfigured` dan `demoAllowed` sebagai sumber tunggal runtime. Build produksi mewajibkan URL Supabase dan key `sb_publishable_`; demo dimuat dinamis hanya saat `import.meta.env.DEV`. Fixture akun tinggal di `tests/fixtures/`.
- `prebuild` menjalankan `scripts/guard-env.mjs`; `CI_FIXTURE=1` hanya diterima di GitHub Actions dengan konfigurasi sintetis tetap. Audit bundel memeriksa asset produksi terhadap ID/email/password fixture.
- Bukti: `npm run check` Node v24.22.3 EXIT 0, **140/140 tes**, 38 migration, workflow CI/lint/typecheck, build 1.787 modul, audit 29 JavaScript tanpa akun demo. `dist/` dibangun ulang memakai konfigurasi sintetis proses-lokal. Peringatan chunk PDF 790,69 kB.
- Migration `20261114083828_security_foundation.sql` menggabungkan guard/drop `todos`, policy draft author-only, FK `profile_id ON DELETE SET NULL`, dan review RPC `habit_students()`. Tes PGlite penuh pada tree ini lulus melalui gate tersebut. Tidak ada migration hosted diterapkan.
- Browser run terakhir 308/312; empat kegagalan sebelumnya (tiga trace ENOENT, satu `ERR_INSUFFICIENT_RESOURCES`) perlu suite ulang sebelum integrasi. Hosted tertahan WARN `auth_leaked_password_protection`; tidak ada deploy atau merge.

## Codex phase 0 audit - 21 November 2026

- Branch ai/codex-foundation; S0 contract, demoAllowed/isConfigured exports, and seven reference documents are present. Dependencies already exist; npm ci was unnecessary.
- Node v24.22.3. npm run check EXIT 0: migration/CI guards, lint, typecheck, unit and database tests passed; isolated build transformed 1,789 modules and 30 JavaScript bundles had no demo accounts. See AGENTS.md for the canonical test count.
- check uses build:isolated and dist-check; release build still targets dist. Isolation avoids Vite EPERM while clearing dist/assets. PDF chunk warning remains at 790.69 kB.
- S1 passed locally. S2 still needs per-item audit; S3 awaits a clean Security Advisor. No hosted write, merge, or deploy.
- Browser suite full on Node 24, port 5191, one worker: every reported case returned `ok` on desktop and mobile, including the new module pagination cases. The runner hung during cleanup after the final case; CPU stayed unchanged for 20 seconds, then Ctrl+C ended the session with exit 1. This is not a clean suite exit. APIs were mocked; this is not school-account UAT.
- Hosted read-only recheck: 23 migrations remain through `20261113074045`; Security Advisor still reports one external WARN, `auth_leaked_password_protection`. No hosted changes were made; Fase 4 awaits the owner checklist step to enable leaked-password protection and a clean Advisor result.

## Audit Codex Fase 3 backend - 21 November 2026

- S0 API contract diperiksa terhadap API TypeScript komunikasi, dokumen, notifikasi, laporan wali, absensi guru, kebiasaan, dan dashboard; semua modul menyediakan pagination sentinel `hasMore` sesuai kontrak. Kontrak diperjelas dengan pembatasan role dokumen dan absensi guru dari keputusan fitur fondasi.
- Migration lokal menyediakan habits + rekap mingguan, komunikasi, dokumen/kategori/versi/review + bucket privat, notifikasi/event fanout, laporan wali + konfirmasi absensi, check-in/out guru dengan `request_id` idempoten, dan RPC dashboard. `dashboard_overview()` memiliki dua partial index untuk status modul submitted/returned; migration mencatat hasil EXPLAIN ANALYZE PGlite atas 50.000 baris sintetis.
- Bukti PGlite yang diperiksa: school-documents memeriksa bucket privat, limit 10 MiB/MIME dan akses pemilik/kepala/admin; supervision-evidence memeriksa principal, guru pemilik sebelum/sesudah publikasi, guru lain, siswa, wali, pending, anonim, dan path cacat; absensi guru memeriksa retry idempoten, privasi, serta hanya principal menyetujui koreksi. Ini simulasi lokal, bukan validasi Supabase hosted.
- Verifikasi browser penuh pada port 5191 melaporkan setiap case `ok`, termasuk pagination baru, namun runner macet saat cleanup; CPU tak berubah 20 detik dan dihentikan dengan Ctrl+C (exit 1). Tidak dihitung sebagai suite penuh bersih. API browser memakai mock.
- `git diff --check` pada `docs/DECISIONS.md` dan `docs/API_CONTRACT.md` bersih. Tidak menjalankan ulang `npm run check` karena perubahan sesi ini hanya dokumentasi; hasil Node 24 terdahulu dicatat di AGENTS.md.
- Fase 4 belum boleh berjalan: hosted masih 23 migration sampai `20261113074045`, dan Security Advisor memiliki WARN `auth_leaked_password_protection`. Backup/restore teruji, Supabase lokal, serta `check:supabase` juga belum tersedia/terbukti; tidak ada hosted write, merge, atau deploy.

## Verifikasi Codex lanjutan - 21 November 2026

- `npm run check` Node v24.22.3 dijalankan ulang berurutan: EXIT 0; 38 migration, workflow CI, lint, typecheck, dan 140/140 tes lulus; build isolated mentransformasi 1.789 modul dan audit menyatakan 30 JavaScript tanpa akun demo. Peringatan chunk PDF 790,69 kB.
- Browser full run bersih kemudian lulus **420/420**, EXIT 0 dalam 7,1 menit (port 5191, satu worker, trace off, desktop+mobile). Untuk menghindari Vite child yang tertinggal saat cleanup pada konfigurasi default, Vite dijalankan terpisah dan direuse oleh config sementara. Ringkasan terminal dicatat di `docs/logs/browser-full-2026-11-21-port5191-reuse.log`; API seluruhnya mock, bukan UAT sekolah. Ini supersedes percobaan pertama yang tidak clean.
- `AGENTS.md` diselaraskan dengan keputusan owner 20 November: Next.js dilarang; baseline hosted/lokal diperbarui ke 23/38 migration dan gerbang hosted aktif. `docs/PROJECT_STATUS.md` menandai 402/402 sebagai historis, bukan verifikasi tree terkini. Release build `dist/` kemudian berhasil pada 21 November (lihat pembaruan build release di atas).
- Git lokal berada pada `ai/codex-foundation` tanpa remote terkonfigurasi; 163 path memiliki perubahan staged/unstaged/untracked campuran lintas pekerjaan. GitHub read-only mengonfirmasi repo `mariomagfii-sys/si-stir-hebat` dengan default branch `main`, tanpa branch remote `ai/codex-foundation` atau PR terbuka. Tidak aman menyapu perubahan campuran ke commit/merge.
- Tidak ada perubahan migration hosted, merge, push, atau deploy. Fase 4 tertahan oleh Advisor WARN `auth_leaked_password_protection`, DNS `ENOTFOUND` pada `check:supabase`, serta belum adanya bukti Supabase lokal dan backup/restore teruji. Konektor Supabase yang tersedia tidak menyediakan penulis Auth settings; checklist owner meminta pengaktifan perlindungan kata sandi bocor.
## Verifikasi fase fondasi - 21 November 2026

- `npm run check` Node v24.22.3 EXIT 0: 38 migration, workflow CI, lint, typecheck, **140/140** tes unit/database, build terisolasi 1.789 modul, audit **30 JavaScript tanpa akun demo**. Log `docs/logs/check-2026-11-21-node24.log`; peringatan chunk PDF 790,69 kB. Output `dist-check`; release `dist` tidak diubah.
- `npm run check:supabase` read-only tidak mencapai endpoint: config valid dan hostname cocok dengan project tersambung, DNS lookup gagal `ENOTFOUND`. Tidak ada nilai URL/key ditampilkan dan tidak ada baris data dibaca. Log `docs/logs/check-supabase-2026-11-20.log` merekam percobaan sebelumnya dengan pesan generik; diagnosis kode DNS dilakukan 21 Nov.
- Supabase MCP read-only 21 Nov 08:52 WIB: 23 migration hosted sampai `20261113074045`; Security Advisor satu WARN `auth_leaked_password_protection`. Tidak ada hosted write.
- Browser run pada konfigurasi default sebelumnya mencapai case terakhir tetapi runner cleanup berhenti tanpa summary; hasil tersebut digantikan oleh run bersih 420/420 yang dicatat di entri Codex berikutnya. Saat entri ini ditulis build release, merge, deploy, dan UAT tetap tertunda; build release berhasil pada pembaruan 21 November di bawah.
## Build release dan sinkronisasi bukti — 21 November 2026

- `npm run build` Node v24.22.3 EXIT 0: `prebuild` guard valid, Vite membangun 1.789 modul dan mengganti `dist/`; audit produksi memeriksa 30 bundel JavaScript tanpa akun demo. Peringatan chunk PDF 790,69 kB. Konfigurasi publishable sintetis hanya ada di environment proses dan dibersihkan sesudah perintah.
- `npm run check` tetap menjadi bukti kanonik di `docs/logs/check-2026-11-21-node24.log`: 140/140 tes unit/database, lint/typecheck dan isolated build lulus. Suite browser terbaru 420/420 EXIT 0 menggunakan Vite eksternal; rinciannya di `docs/logs/browser-full-2026-11-21-port5191-reuse.log`.
- Catatan koordinasi diselaraskan dari percobaan browser 402/420 sebelumnya ke bukti 420/420. `check:supabase` tetap tertahan sebelum HTTP Auth oleh DNS `ENOTFOUND`; ringkasan tanpa nilai konfigurasi di `docs/logs/check-supabase-diagnostic-2026-11-21.log`.
- Tidak ada migration hosted, deploy, commit, merge, atau push. Hosted tetap tertahan oleh Security Advisor WARN, `check:supabase`/DNS, Supabase lokal dan bukti backup/restore.
# Konfigurasi sekolah - migration lokal - 21 November 2026

- Ditambahkan `20261121090000_school_configuration.sql`: KKM, kebijakan retensi, katalog status absensi guru, jenis dokumen guru, kalender sekolah, dan permintaan penghapusan. Semua tabel publik ber-RLS, akses anon ditolak, grants dibatasi, dan operasi keputusan/pencatatan permintaan penghapusan memakai RPC dengan pemisahan kepala sekolah dan administrator.
- Nilai retensi mengikuti D5: bukti supervisi 2 tahun ajaran; `action='delete'` hanya nilai kebijakan untuk proses manual dan tidak memicu penghapusan otomatis. RPC `execute_deletion_request` hanya mencatat pelaksanaan; ia tidak menghapus data.
- Test PGlite dari lampiran disalin ke `tests/school-configuration.test.mjs` dengan koreksi retensi D5 dan fixture izin baca profil. Fokus 9/9 lulus. `npm run check` Node v24.22.3 EXIT 0, 149/149 tes, 39 migration, lint/typecheck, build terisolasi 1.789 modul, 30 bundel JavaScript tanpa akun demo. Peringatan chunk PDF 790,69 kB.
- Hosted tidak berubah: read-only terakhir mencatat 23 migration; kini 16 migration lokal belum hosted. Advisor masih WARN `auth_leaked_password_protection`; migration ini tidak boleh diterapkan sebelum seluruh gerbang hosted lulus.


## Revisi retensi bukti supervisi - 21 November 2026

- Pemilik menetapkan retensi bukti supervisi 1 tahun ajaran, menggantikan nilai D5 sebelumnya (2 tahun). Seed migration `20261121090000_school_configuration.sql`, assertion test PGlite, `docs/DECISIONS.md`, dan `docs/PROSEDUR_RETENSI_OPERATOR.md` telah diselaraskan.
- Hosted belum berubah; migration konfigurasi sekolah masih lokal. Tidak ada penghapusan otomatis.
## Styling bersama - 21 November 2026

- Menambahkan Tailwind CSS serta tema bersama untuk navigasi, judul, tabel, formulir, dialog, status, dan responsivitas. Rute dan otorisasi tidak diubah.
- Lint, typecheck, dan build terisolasi lulus (1.791 modul dan 30 bundel JavaScript tanpa akun demo); peringatan chunk PDF tetap ada. Peninjauan visual setiap fitur dan UAT belum dilakukan.

## Ruang peran pada dashboard - 21 November 2026

- Menambahkan pengantar ruang guru, murid, orang tua, dan kepala sekolah pada dashboard serta tautan laporan ketidakhadiran, 7 Kebiasaan, dan notifikasi sesuai izin UI yang ada. Tidak mengubah akun, peran, atau policy database.
- Lint, typecheck dan build terisolasi lulus. Pengujian visual/browser dan UAT akun nyata belum dilakukan.

## Tampilan login sesuai peran - 21 November 2026

- Halaman login menyediakan pilihan tampilan bagi Murid, Orang tua, Guru, Kepala Sekolah, dan Administrator. Sapaan, ikon, dan warna panel menyesuaikan pilihan; ruang Murid memakai ornamen ceria berbasis ikon. Pilihan ini tidak memberikan atau mengganti peran. Sesi Supabase, profil, dan pemeriksaan izin yang ada tetap menjadi sumber akses.
- Layout pemilih menyesuaikan layar kecil, mendukung fokus keyboard, status pilihan terpilih, dan pengurangan gerak. Verifikasi tes atau browser belum dijalankan untuk perubahan ini.


## Beranda interaktif dan ruang peran - 21 November 2026

- Beranda memakai hero ilustratif CSS dan ikon, pita kategori layanan bergerak, kartu masuk lima peran, dan ringkasan layanan sekolah. Struktur konten berjenjang mengikuti pendekatan portal informasi publik; aksen ilustrasi dan gerak mengikuti referensi INI LHO ITS. Palet ungu/lilac/biru/pink proyek dipertahankan.
- Kartu peran membuka /login?ruang=...; pilihan login menyesuaikan sapaan serta ilustrasi. Akses tetap ditentukan profil akun. Layout beradaptasi untuk ponsel dan animasi pita berhenti saat prefers-reduced-motion aktif.
- Pratinjau desktop Vite lokal port 5173 sudah ditinjau; tes responsif otomatis dan UAT belum dijalankan.


## Pemulihan konfigurasi Vite - 21 November 2026

- vite.config.ts ditemukan kosong dan memicu pesan config must export or return an object. Tidak ditemukan salinan lokal di proyek; berkas dipulihkan dari versi Git yang terlacak.
- Konfigurasi berhasil dimuat oleh Vite. Permintaan halaman lokal membalas HTTP 200 pada port 5173 (server yang sudah berjalan) dan 5174 (server konfirmasi sementara, kemudian dihentikan).
- git diff --check lulus untuk berkas yang diperbaiki. Tes aplikasi tidak dijalankan.

## Restyling UI dan ruang peran - 22 November 2026

- Commit `e9478f2` menyatukan token warna/typografi dan mencatat pola umum dari referensi Kemendikdasmen serta INI LHO ITS. Commit `d8817f9` menambahkan presentasi lima ruang peran pada dashboard. Commit `db2e940` menyelaraskan kontrol bersama dan menambahkan scroll reveal dashboard yang menghormati `prefers-reduced-motion`.
- Lint dan `npx tsc --noEmit` lulus di Node v24.22.3. `npm run check` standar gagal sebelum build karena proses tes Node berhenti dengan fatal out-of-memory `Zone`; 140 tes lain lulus tanpa assertion gagal. Tes konfigurasi sekolah terisolasi serial lulus 9/9. Percobaan full suite serial juga menemui OOM pada `tests/database.test.mjs`; perubahan sementara concurrency di `package.json` telah dipulihkan dan tidak masuk commit.
- Suite browser tidak dijalankan karena gate kritis belum bersih. Belum ada audit visual ukuran 390×844 dan 1280×900. Fase restyling seluruh halaman fitur belum selesai. Tidak ada perubahan database, akses, atau Supabase hosted.

## Restyling halaman fitur - 22 November 2026

- Commit lanjutan: `c1e7744`, `87f7076`, `170b186`, `bcc9679`, `e534f9d`, `5a20cd9`, `181e2de`, `9700a48`, `2344f05`, `68511a6`, `4083216`, dan `f558750`. Perubahan menata token pada warna lama, data master/tautan akun, absensi dan laporan, jurnal, pembelajaran, asesmen, jadwal, supervisi, portal wali, laporan ketidakhadiran, dan notifikasi. CSS berpusat di `src/styles/features.css`; tidak ada perubahan data, izin, atau logika bisnis.
- `npm run check` pada Node v24.22.3 lulus: 39 migration, lint, TypeScript, 149/149 tes lokal, build terisolasi 1.792 modul dan 30 berkas JavaScript tanpa akun demo. Peringatan chunk PDF 790,69 kB tetap ada.
- `PLAYWRIGHT_PORT=5191 npm run test:browser`: awalnya 412/420 lulus dalam 9,3 menit. Empat kegagalan pada label login/beranda diperbaiki agar mempertahankan navigasi serta salinan fitur yang sudah digunakan; 4 tes fokus login dan beranda desktop/ponsel kemudian lulus. Empat tes tersisa mengharapkan tautan belajar/asesmen tersembunyi bagi administrator dan kepala sekolah, sedangkan fungsi `canReadLearning`/`canReadAssessments` saat ini menampilkannya; aturan akses tidak diubah. Semua pemeriksaan `audit-responsive` yang berjalan lulus, termasuk rute ruang wali dan notifikasi pada 390×844. Hasil browser memakai API tiruan, bukan UAT akun nyata.
- Pemeriksaan screenshot visual manual pada 1280×900 belum diselesaikan. Beranda dan proyek saat ini hanya diperiksa lewat tes otomatis responsif; status ini bukan klaim audit visual penuh.

## Infrastruktur, cache, dan kapasitas - 22 November 2026

- Commit `6081839 perf(infra): atur cache aset statis` menambahkan header Cache-Control satu tahun/immutable untuk aset Vite yang ber-hash dan runbook `docs/INFRA_SCALING_CACHE_DB.md`. HTML SPA dan respons Data API per pengguna tidak dicache publik.
- Vercel sudah memberi CDN global untuk SPA statis. Supabase terhubung ada di paket Free, region Seoul, PostgreSQL 17.11; statistik 22 November menunjukkan tabel operasional hampir kosong, serta 7 log PostgREST, 34 PostgreSQL, dan 81 PgBouncer dalam 24 jam. Tidak ada peningkatan compute atau replica yang dilakukan.
- Performance Advisor menandai 15 FK tanpa indeks penutup dan 63 indeks belum terpakai. DDL ditahan karena riwayat hosted 23 migration berbeda dari 39 migration lokal dan definisi konfigurasi sekolah hosted tidak sesuai berkas lokal. Tidak ada migration atau perubahan Supabase hosted yang dijalankan.
- Validasi: JSON cache config, lint, `npx tsc --noEmit`, `npm run build:isolated` (1.792 modul; 30 berkas JS tanpa akun demo) dan `git diff --check` lulus. Peringatan ukuran chunk PDF 790,69 kB tetap ada. Deployment Vercel belum dilakukan.
## Restyling dan audit UI - 22 November 2026

- Token warna/typografi, lima ruang peran, dashboard dan halaman fitur diselaraskan; animasi ringan menghormati `prefers-reduced-motion`. Audit kontras menggelapkan angka penanda bagian dan kartu.
- Bukti akhir Node 24.22.3: `npm run check` EXIT 0 (39 migration, lint, typecheck, 149/149 tes, build 1.792 modul, 30 bundle JS tanpa akun demo). Suite Playwright penuh 420/420 lulus pada desktop dan mobile di port 5191. Beranda/login ditinjau pada 1280×900 dan 390×844 tanpa overflow horizontal; seluruh API browser ditiru, bukan UAT.
- Fokus keyboard dan reduced motion tercakup dalam suite. Belum ada UAT akun sekolah nyata atau pemeriksaan hosted sebagai bagian dari restyling ini.

## Restyling dan audit UI - 22 November 2026

- Token warna/typografi, lima ruang peran, dashboard dan halaman fitur diselaraskan; animasi ringan menghormati `prefers-reduced-motion`. Audit kontras menggelapkan angka penanda bagian dan kartu.
- Bukti akhir Node 24.22.3: `npm run check` EXIT 0 (39 migration, lint, typecheck, 149/149 tes, build 1.792 modul, 30 bundle JS tanpa akun demo). Suite Playwright penuh 420/420 lulus pada desktop dan mobile di port 5191. Beranda/login ditinjau pada 1280×900 dan 390×844 tanpa overflow horizontal; seluruh API browser ditiru, bukan UAT.
- Fokus keyboard dan reduced motion tercakup dalam suite. Belum ada UAT akun sekolah nyata atau pemeriksaan hosted sebagai bagian dari restyling ini.

## Pencocokan migrasi Supabase hosted - 22 November 2026

- Metadata read-only dari proyek yang cocok dengan `supabase/config.toml`: riwayat 23/39 migrasi. Inventaris objek untuk 16 migrasi tertinggal mencakup tabel, kolom, constraint, policy, fungsi, index, trigger, dan bucket Storage.
- Ditemukan tabel fitur yang belum ada (kebiasaan, komunikasi, laporan wali, notifikasi, dokumen, absensi guru) serta tabel konfigurasi/deletion requests yang sudah ada dengan constraint, policy, kategori retensi, dan perilaku berbeda dari migration lokal. Ini memerlukan migrasi rekonsiliasi forward-only setelah pilihan kanonis ditetapkan.
- `npm run check:supabase` lulus pada Auth dan tabel lama sampai gagal `habit_records` HTTP 404. Security Advisor masih WARN; backup/restore dan Supabase lokal belum diverifikasi. Tidak ada DDL atau status migration hosted yang ditulis. Laporan: `docs/HOSTED_MIGRATION_RECONCILIATION_2026-11-22.md`.

## Kebiasaan, dokumen, dan verifikasi enam fitur - 22 November 2026

- Selaras dengan D6, submit kebiasaan menjadi khusus wali pada fungsi izin UI dan policy migration lokal; siswa tetap dapat membaca catatan/re kapnya. Tes database menolak INSERT siswa dan browser menguji siswa baca-saja serta wali submit.
- Dokumen sekolah mendapat tindakan unduh berkas aktif/versi melalui bucket privat; API memeriksa bahwa path milik ID dokumen sebelum memanggil Storage. Tes unggah versi lokal tersedia; verifikasi unduh browser masih belum tuntas karena harness belum menangkap request Storage SDK.
- Browser desktop kebiasaan: 6/6 lulus; lint dan typecheck lulus. Database tes terfokus menemukan dua assertion lama/baru yang salah; ditinjau dan dibersihkan, perlu rerun untuk angka final. Tes unduh dokumen terfokus masih perlu dibetulkan.
- Komunikasi, pusat notifikasi, laporan wali, dan absensi guru dipertahankan pada implementasi UI/API/migration lokal yang sudah ada. Tidak ada migration hosted dijalankan: Advisor WARN, fitur belum ada hosted, skema konfigurasi drift, Supabase lokal dan backup/restore belum terbukti.

## Pendaftaran akun mandiri - 22 November 2026

- Halaman `/daftar` ditambahkan dan ditautkan dari beranda/login; formulir memakai Supabase Auth, meminta email verifikasi, menyimpan nama tampilan, serta mensyaratkan kata sandi minimal 8 karakter.
- Migration lokal `20261122000100_signup_profile_name.sql` memperbarui trigger pembuatan profil agar mengambil nama dari metadata Auth dan selalu menetapkan `pending`. Hak akses tidak pernah berasal dari pilihan/metadata pendaftar. Administrator masih perlu memverifikasi/mengaitkan identitas sekolah.
- `npm run lint`, `npm run typecheck`, migration name/order check, dan `git diff --check` lulus. Browser/Auth email UAT belum dijalankan; migration tidak diterapkan ke hosted.

## Pilihan peran login dan pendaftaran - 22 November 2026

- Login menampilkan "Masuk sebagai" dan meneruskan pilihan peran ke tautan pendaftaran. Pendaftaran menampilkan "Daftar sebagai" dan kembali ke login dengan pilihan yang sama.
- Pemilihan peran hanya membantu pengguna memilih ruang yang dimaksud; akses tetap mengikuti peran yang ditetapkan dan diverifikasi sekolah. Tidak ada role yang ditambahkan ke metadata Auth.
- `npm run typecheck`, `npm run lint -- --no-warn-ignored`, dan `git diff --check` lulus. Pemeriksaan browser belum dijalankan.

## Diagnostik kegagalan pendaftaran - 22 November 2026

- Pesan generik pendaftaran diganti dengan panduan aman untuk signup nonaktif, email sudah terdaftar, rate limit, kata sandi, dan email tidak valid.
- Signup Supabase lokal diaktifkan (`auth.enable_signup = true`); ini tidak mengubah pengaturan proyek hosted. Kegagalan hosted masih perlu diperiksa dari kode respons Auth dan konfigurasi Auth/redirect/SMTP proyek.
- Typecheck, lint, dan `git diff --check` lulus. Tidak ada perubahan hosted atau pengujian email nyata.

## Visi dan misi pada beranda - 22 November 2026

- Slogan "Ruang untuk tumbuh bersama" diganti dengan identitas ekosistem digital sekolah terintegrasi. Bagian layanan beranda kini menampilkan visi resmi PRD dan tiga misi ringkas tentang supervisi, pembelajaran, perkembangan karakter, serta kolaborasi sekolah-keluarga.
- `npm run typecheck`, `npm run lint`, dan `git diff --check` lulus.

## Personalisasi dashboard administrator - 22 November 2026

- Dashboard admin mendapat pusat kendali layanan dengan pencarian langsung, filter kategori Kelola sekolah/Pantau layanan/Akun, hitung hasil, tombol hapus pencarian, dan keadaan tanpa hasil.
- Kartu responsif merangkum data sekolah, tautan akun, pengumuman, dokumen, absensi, jurnal, jadwal, modul ajar, kebiasaan, laporan, notifikasi, profil, serta keamanan. Ringkasan menggunakan tautan yang telah tersedia dan peran admin yang sudah ditentukan; tidak ada hak baru yang ditambahkan.
- Gaya kartu, fokus, dan hover memakai warna desain sekolah, animasi reveal yang sudah ada, dan dukungan `prefers-reduced-motion`. `npm run typecheck`, `npm run lint`, dan `git diff --check` lulus; tes browser tidak dijalankan.

## Ganti akun dari login dan daftar - 22 November 2026

- Jika sesi masih aktif, halaman login/daftar kini menjelaskan email yang sedang masuk dan menyediakan tombol keluar lokal agar pengguna dapat beralih akun di browser yang sama.
- Pilihan tampilan role tidak memberi atau mengganti role. Akun pendaftaran mandiri tetap `pending`; role fitur dibaca dari `profiles.role` dan harus ditetapkan lewat alur tepercaya.
- `npm run typecheck`, `npm run lint`, dan `git diff --check` lulus. Pengujian akun hosted tidak dilakukan.

## Personalisasi ruang murid - 22 November 2026

- Dashboard murid memakai sapaan nama, panel sambutan belajar, dan tombol utama ke materi/tugas. Akses dibagi ke Belajar, Keseharianku, Info untukmu, dan Akun dengan keterangan singkat untuk setiap layanan.
- Kartu memakai ilustrasi ringan dan animasi kecil; tata letak menumpuk pada layar sempit dan gerakan mengikuti `prefers-reduced-motion`. Link dan isi tetap mengikuti izin peran murid yang sudah ada.
- `npm run typecheck`, `npm run lint`, dan `git diff --check` lulus. Browser/UAT tidak dijalankan.

## Ruang guru - 22 November 2026

- Dashboard guru mendapat sapaan dan panel kerja dengan pintasan utama ke absensi kelas dan jurnal mengajar. Layanan dikelompokkan menjadi Pembelajaran, Kegiatan kelas, Kegiatan profesional, dan Akun.
- Kartu menjelaskan tindakan pada materi/tugas/asesmen, modul ajar, dokumen, komunikasi keluarga, laporan wali, supervisi, absensi guru, serta layanan baca lain. Seluruh tautan mengikuti permission role guru yang sudah ada; tidak ada akses baru.
- Tampilan memakai palet ungu/lilac/biru, susunan responsif, interaksi kartu, dan animasi yang menghormati `prefers-reduced-motion`. Typecheck, lint, dan pemeriksaan diff lulus; browser/UAT tidak dijalankan.

## Ruang kepala sekolah dan orang tua - 22 November 2026

- Ruang kepala sekolah menonjolkan ringkasan supervisi dan akses ke supervisi, peninjauan modul ajar/dokumen, pemantauan absensi dan jadwal, laporan wali, pengumuman, serta akun. Keputusan laporan ketidakhadiran tetap milik guru kelas.
- Ruang orang tua menonjolkan portal kehadiran anak tertaut, laporan izin, kebiasaan anak, materi/tugas/jadwal/asesmen, komunikasi, kabar sekolah, notifikasi, dan akun. Keterangan menyebut akses anak bergantung pada tautan terverifikasi.
- Kedua ruang memakai layanan terkelompok, kartu responsif, tombol tindakan utama, dan gerakan yang menghormati `prefers-reduced-motion`; izin role tetap mengendalikan tautan. Typecheck, lint, dan pemeriksaan diff lulus; browser/UAT tidak dijalankan.

## Penetapan peran dari aplikasi - 22 November 2026

- Penyederhanaan untuk operator: pencarian nama/email, muat ulang daftar, petunjuk verifikasi email, dan konfirmasi pencocokan identitas.

- Menambahkan halaman `/akun-sekolah` untuk administrator melihat akun pending terverifikasi dan menetapkan guru, kepala sekolah, murid, atau wali dengan konfirmasi.
- RPC database memeriksa role administrator saat dipanggil, memvalidasi email terverifikasi dan status pending, menolak role administrator dari UI, serta menyimpan audit perubahan. Akun administrator pertama masih memerlukan bootstrap operator.
- Migration lokal belum hosted; gate hosted proyek tetap berlaku. Lint dan typecheck lulus; tes otomatis/browser dan build belum dijalankan.
## Audit arsitektur dan verifikasi - 24 November 2026

- Menambahkan PRD operasional yang memetakan lima peran, alur, kriteria penerimaan, pilot, metrik, dan keputusan produk terbuka.
- Menambahkan peta arsitektur aplikasi, boundary server Supabase, pola UI/UX, dependensi modul, serta gerbang CI/CD.
- Menyatukan layanan dashboard dengan helper izin domain. Login Supabase mengarahkan sesi berhasil ke dashboard. Regresi browser memeriksa layanan dashboard untuk enam status peran pada desktop dan ponsel.
- Menambahkan validasi unduhan dokumen aktif dan historis pada harness browser. Verifikasi lokal lulus 152/152 unit/database/smoke test, lint, typecheck, build terisolasi, dan tes browser fokus 14/14.
