# Keputusan implementasi dan keputusan pemilik

## Keputusan pemilik — 30 Desember 2026

- **D37 — Fase guru tetap mulai 5 Januari 2027.** Kutipan pemilik: *"tetap 5 Januari, kalender dan pengaturan sekolah menyusul"*. Urutan di [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md) tidak berubah.
- **D38 — Kalender sekolah dan Pengaturan sekolah menyusul sesudah launch.** Branch `ai/claude-pengaturan-sekolah` tidak digabung ke PR 1 atau PR 2, dan migration `20261228090000` belum diterapkan ke produksi.
- **D39 — Dua administrator: operator sekolah dan kepala sekolah** (melengkapi D22). Satu akun hanya memegang satu peran, jadi kepala sekolah memakai dua akun dengan email berbeda: akun kepala sekolah untuk persetujuan (D23) dan akun administrator sebagai cadangan. Keduanya memakai 2FA (D24).
- **D40 — UAT dikerjakan langsung oleh pengguna sekolah.** Akun yang dipakai tetap akun uji berlabel Data Contoh, bukan data nyata. Peran murid dan orang tua dimainkan staf, karena wali dan murid baru masuk pada fase 2.
- **D41 — Penugasan kelas 1-6 mengikuti Data Guru Awal di PRD bagian 4.2.** Mapel tiap guru kelas masih usulan agen. *Menunggu pemilik: guru PABP, PJOK, dan Bahasa Inggris.*

## Keputusan pemilik — 26 Desember 2026 (semua perangkat)

- **D36 — Aplikasi bisa dipakai di laptop, PC, HP, tablet, Android, dan iOS, dengan load balancing dan cache.** Kutipan pemilik: *"buat load balancing, cache dan semua lainya, kemudian buat agar web app ini bisa di operasikan di semua devicce, laptop, pc, handphone, tablet, android dan ios"*. Dikerjakan di branch `ai/claude-semua-perangkat`. Pilihan teknis di bawah diambil agen (D14) dan bisa direvisi pemilik:
  - Tetap satu aplikasi web yang bisa dipasang dari browser. Tidak ada aplikasi terpisah di Play Store atau App Store.
  - Browser paling rendah Safari 15.4 dan Chrome 105.
  - Load balancing di produksi ditangani Cloudflare (D15). `npm run server` hanya untuk menguji build atau melayani aplikasi dari komputer sekolah.
  - Data murid tidak masuk cache mana pun. Peran akun dan rujukan sekolah disimpan 5 menit, hanya di memori.
  - Rilis baru ditawarkan lewat pemberitahuan. Halaman tidak dimuat ulang tanpa pilihan pengguna, supaya isian tidak hilang.
  - Foto lampiran dan bukti supervisi dikecilkan sebelum diunggah. Dokumen sekolah resmi dikirim apa adanya.
  - Ukuran teks dan animasi diatur per perangkat, bukan per akun.

## Keputusan launch — 24 Desember 2026 (didelegasikan pemilik)

Pemilik menyerahkan 36 pertanyaan launch kepada agen. Kutipan pemilik: *"berikan jawaban dengan rekomendasi dan solusi terbaik, analisis lah masalah nya dengan detail dan sesuaikan dengan kebutuhan project, kemudian kerjakan semuanya untuk saya"*. Butir di bawah berlaku sekarang dan dapat direvisi pemilik kapan saja. Angka dalam kurung adalah nomor pertanyaannya. **Menunggu pemilik** berarti butir itu butuh fakta yang hanya diketahui sekolah. Nama orang, nomor telepon, dan alamat tidak ditulis di sini karena repo ini publik. Langkah pelaksanaannya ada di [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md).

### Rilis dan infrastruktur

- **D16 (1) — Aplikasi memakai domain sekolah sendiri.** Pakai domain sekolah yang sudah ada; bila belum ada, beli satu. `*.workers.dev` hanya untuk fase guru dan tidak dibagikan ke wali: alamat itu tidak bisa menjadi pengirim email, dan mengganti alamat setelah sosialisasi membingungkan wali. Zone domain harus aktif di Cloudflare agar bisa dipasang ke Worker. *Menunggu pemilik: nama domain.*
- **D17 (2) — Supabase tetap memakai paket Free, dengan backup buatan sendiri.** Direvisi pemilik 28 Desember 2026. Backup dibuat dengan `pg_dump` 17 portabel (tanpa Docker) dan diuji pulih di komputer pemilik; caranya di [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md) langkah 1 dan 6. Risiko yang diterima: tidak ada backup bila komputer mati, dan project bisa dijeda saat sepi. *Keputusan semula: naik ke Pro sebelum data sekolah masuk.* Paket Free dijeda otomatis saat sepi (sudah terjadi sekitar 23 Desember) dan tidak punya backup otomatis. Backup manual lewat `supabase db dump` butuh Docker, yang tidak ada di mesin pemilik. Pro menyimpan backup harian selama 7 hari.
- **D18 (3) — SMTP memakai penyedia luar dengan domain D16**, pengirim `noreply@DOMAIN`. Usulan pertama Brevo karena kuota gratis hariannya lebih besar, cadangannya Resend. *Menunggu pemilik: akun penyedia, setelah domain ada.*
- **D19 (4) — Launch bertahap.** Administrator, kepala sekolah, dan guru mulai 5 Januari 2027. Akun guru dan kepala sekolah dibuat dengan `scripts/buat-akun.mjs` dan langsung aktif, jadi fase ini tidak bergantung pada email. Selama fase guru, pendaftaran mandiri (D9) ditutup di Supabase, karena email, CAPTCHA, dan persetujuan privasi belum siap untuk wali; halaman Daftar sudah punya pesan untuk keadaan ini. Wali dan murid menyusul setelah semua syarat fase 2 di GO_LIVE terpenuhi.
- **D20 (5) — Staging dan verdict Antigravity dilonggarkan sementara** (mengubah syarat merge dan migration pada D14). Kelonggaran berakhir sendiri begitu baris murid, guru, atau wali nyata pertama masuk ke produksi; sejak saat itu syarat D14 berlaku penuh lagi tanpa keputusan baru. CI `verify` dan Security hijau, backup sebelum migration, dan smoke sesudah rilis tetap wajib sepanjang waktu.
- **D21 (6) — Rilis Cloudflare lewat gerbang.** Workers Builds hanya mengunggah versi (`npx wrangler versions upload`); versi itu tayang setelah dinaikkan lewat **Deployments → Promote deployment**. Urutan setiap rilis: merge, CI hijau, backup, migration, promote, smoke. Tanpa gerbang ini, merge langsung menayangkan frontend sebelum database siap. Pengecualian hanya deploy pertama, karena Worker yang belum pernah di-deploy menolak `versions upload` dan alamatnya belum dibagikan.

### Orang, akun, dan data pribadi

- **D22 (7, 8, 17, 18) — Penanggung jawab.** Administrator minimal dua orang, supaya satu HP hilang tidak mengunci sekolah. Aplikasi sengaja tidak bisa menetapkan peran administrator, jadi keduanya diaktifkan lewat prosedur SQL di [AKTIVASI_DAN_RILIS.md](AKTIVASI_DAN_RILIS.md). Operator darurat adalah pemilik, sejalan dengan O4. *Menunggu pemilik: nama administrator utama dan cadangan, persetujuan menjadi operator darurat, penguji UAT tiap peran (usulan 31 Desember-2 Januari), identitas resmi sekolah (nama, NPSN, alamat, nomor WhatsApp, logo), dan penyusun data kelas, guru, serta murid.* Agen tidak mengisi perkiraan.
- **D23 (9) — Satu akun kepala sekolah.** Wakil dengan hak yang sama tidak dibuat; keputusan supervisi, dokumen, dan penghapusan data harus jelas pemiliknya.
- **D24 (10) — 2FA wajib untuk administrator dan kepala sekolah.** Untuk launch cukup lewat checklist: keduanya mengaktifkan 2FA sebelum data sekolah diisi. Migration `20261224090000` baru memaksa akun yang sudah mendaftarkan faktor, jadi penolakan otomatis bagi akun yang belum mendaftar masuk daftar sesudah launch.
- **D25 (11) — Wali tanpa email memakai email keluarga.** Bila belum punya, administrator membantu membuat email keluarga lalu membuatkan akunnya. Nomor HP tidak dipakai untuk login karena butuh layanan SMS berbayar dan mengubah D10.
- **D26 (12) — Dasar menautkan wali dan anak: Kartu Keluarga atau akta kelahiran.** Dokumen cukup diperlihatkan kepada administrator; salinannya tidak disimpan di aplikasi. Pencabutan memakai putusan hak asuh atau permintaan tertulis wali yang bersangkutan.
- **D27 (13) — Kebijakan Privasi dan persetujuan tayang sebelum wali mendaftar**, setelah pemilik membaca teksnya (branch `ai/claude-privasi-galat`, PR terpisah). Sebaiknya PR itu digabung bersama rilis launch, sebelum data nyata masuk; sesudahnya migration-nya wajib lewat staging (D20). Data murid baru dimasukkan setelah ada persetujuan tertulis orang tua atau wali: UU 27/2022 Pasal 25 ayat (2) mewajibkannya, dan data anak termasuk data spesifik (Pasal 4). Formulirnya ada di [TEMPLAT_PERSETUJUAN_ORANG_TUA.md](TEMPLAT_PERSETUJUAN_ORANG_TUA.md). PP 33/2026 berlaku 16 Januari 2027, sehingga sebelum tanggal itu sekolah perlu menunjuk petugas pelindungan data (Pasal 53 UU PDP, layanan publik) dan menyusun penilaian dampak (Pasal 34). Ini bukan nasihat hukum; konfirmasikan ke Dinas Pendidikan.
- **D28 (14) — Galat aplikasi dicatat di database sendiri**, tanpa pihak ketiga, terbaca 30 hari, dan hanya oleh administrator. Teksnya disamarkan sebelum dikirim.
- **D29 (15, 16) — Ganti peran akun dan pengingat terjadwal menyusul sesudah launch.** Keduanya menambah migration dan tidak dibutuhkan pada hari pertama. Pengingat sudah teruji di branch `ai/claude-pengingat-terjadwal`.

### Kebijakan sekolah (dikerjakan sesudah launch)

Sampai dikerjakan, perilaku yang berjalan sekarang tetap berlaku. Urutan dan lingkupnya ada di [BACKLOG_SETELAH_LAUNCH.md](BACKLOG_SETELAH_LAUNCH.md).

- **D30 (19, 20) — Skema nilai dan instrumen supervisi mengikuti dokumen resmi sekolah.** *Menunggu pemilik: kedua dokumen itu.* Sampai diterima, KKM 75 dan format supervisi sekarang tetap dipakai; tidak ada bobot, predikat, atau rapor otomatis.
- **D31 (21-32) — Kebijakan per modul:**

| No. | Keputusan | Alasan |
| --- | --- | --- |
| 21 | Hasil supervisi terbit dua tahap: hasil observasi lebih dulu, tindak lanjut menyusul. | Guru butuh hasil observasi untuk memperbaiki pembelajaran, bukan setelah tindak lanjut ditutup. |
| 22 | Administrator dan kepala sekolah hanya membaca asesmen yang sudah terbit. | Sama dengan aturan draf umpan balik (D2), dan mengurangi pembaca data nilai anak. |
| 23 | Batas akses lain tetap seperti di [RBAC_MATRIX.md](RBAC_MATRIX.md). | Belum ada kebutuhan yang membenarkan akses lebih luas. |
| 24 | Guru pengganti memakai penugasan sementara dari administrator. | Sudah bisa sekarang: tambah penugasan, lalu nonaktifkan. Jejaknya jelas. |
| 25 | Satu penanda wali kelas per kelas. | Laporan wali dan 7 Kebiasaan perlu satu penanggung jawab. |
| 26 | Guru yang juga wali memakai satu akun dengan relasi anak. | Sampai selesai dikerjakan, pakai dua akun dengan email berbeda. |
| 27 | Draf guru yang berhenti diserahkan ke pengganti lewat administrator, dengan jejak audit. | Draf modul ajar hanya terbaca penulisnya selama penugasannya aktif, jadi hilang dari pandangan bila dibiarkan. |
| 28 | Tugas boleh dikirim ulang sebelum tenggat dan boleh terlambat dengan tanda. Versi lama disimpan. | Sekarang hanya sekali kirim; salah unggah tidak bisa diperbaiki. |
| 29 | 7 Kebiasaan divalidasi mingguan, isi mundur paling lama 7 hari, murid belum mengisi draf. | Beban guru lebih ringan, dan D6 tetap menempatkan pengisian pada wali. |
| 30 | Izin boleh sampai 7 hari ke depan, wali diberi tahu di aplikasi saat Alpa, dan ada rekap bulanan. | Izin terencana sekarang ditolak; kabar Alpa penting untuk keselamatan anak. |
| 31 | Pengajuan ditandai lama setelah 7 hari. Penolakan koreksi absensi wajib bercatatan. | Guru perlu tahu alasan penolakan; sekarang catatan boleh kosong. |
| 32 | Hanya jam layanan chat. WhatsApp Business dan Google Drive tidak dikerjakan. | Keduanya butuh akun berbayar, token, dan pemrosesan data anak di pihak lain. |

- **D32 (33) — Masa simpan D5 disahkan.** Penghapusan disetujui kepala sekolah; alur di aplikasi sudah begitu. Arsip yang dikecualikan: buku induk, rapor, dan ijazah beserta daftar kelulusan. *Menunggu pemilik: konfirmasi daftar arsip itu.*
- **D33 (34) — Target pemulihan: kehilangan data paling banyak 24 jam, pulih dalam 4 jam.** Uji restore pertama dilakukan setelah UAT dan sebelum data asli masuk: backup harian yang dibuat sebelum UAT dipulihkan, sehingga data uji ikut bersih. Setelah itu diulang tiap semester.

### Repo dan bersih-bersih

- **D34 (35) — Repo tetap publik; PR #3 ditutup; project Supabase lama diperiksa pemilik sebelum diarsipkan.** Pada GitHub Free, repo privat kehilangan branch protection, reviewer wajib, dan CodeQL. PR #4 tidak perlu ditutup manual karena isinya sudah termuat di PR launch. Agen tidak membuka project lama (pengecualian D14).
- **D35 (36) — Worktree dan branch lama dihapus hanya setelah pemilik menyetujui daftarnya.** Cadangan semua branch dan perubahan yang belum di-commit dari 39 worktree sudah dibuat pada 24 Desember di luar repo.

## Keputusan pemilik — 24 Desember 2026 (batas hari WITA)

- **Semua batas "hari ini" memakai WITA (`Asia/Makassar`, UTC+8)**, termasuk trigger dan RPC database (absensi, jurnal, 7 Kebiasaan, laporan wali, tugas, penilaian, check-in dan koreksi jam guru) dan `schoolToday()` di frontend. Kutipan pemilik: *"zona nya tetapkan WITA"*. Menggantikan "tanggal operasional mengikuti zona `Asia/Jakarta`" (20 November 2026) dan rujukan "hari ini menurut Asia/Jakarta" pada keputusan absensi dan jurnal di bawah. Diterapkan oleh migration `20261224100000_school_day_wita`.

## Keputusan pemilik — 23 Desember 2026 (observabilitas dan pemulihan)

- **O4 — Administrator pegang kendali operasional:** administrator sekolah menerima alert (issue `smoke-produksi` dan drift) dan memegang akses backup/restore Supabase. Pemilik tetap memegang akses yang sama sebagai cadangan. Akses dashboard Supabase dan GitHub terpisah dari peran aplikasi `administrator`. Rincian: [OBSERVABILITAS_PEMULIHAN_BIAYA.md](OBSERVABILITAS_PEMULIHAN_BIAYA.md) bagian 9.1.
- **O2 — Smoke tiap 10 menit pada jam sekolah** (06.00-15.59 WITA, Senin-Sabtu), tetap per jam di luar itu, agar SLO 99,5% (budget ~15 menit/minggu) bisa diukur.
- **Zona waktu sekolah WITA (UTC+8):** jam sekolah, SLO, dan jadwal workflow baru ditulis dalam WITA.

## Keputusan pemilik — 6 Desember 2026

- **D14 — Persetujuan tetap untuk agen** (menggantikan setiap aturan "minta persetujuan pemilik" di `AGENTS.md`, `copilot-instructions.md`, profil Codex, dan dokumen lain). Kutipan pemilik: *"Saya selalu setuju. Jangan berhenti untuk bertanya kepada saya. Kerjakan sampai selesai, ambil keputusan teknis yang paling masuk akal, lalu laporkan apa yang kamu putuskan."*
  - Bila ada dua pilihan yang sama wajar, pilih yang **paling mudah dibatalkan** dan catat alasannya di laporan.
  - Langkah yang butuh login pemilik (Supabase CLI, Cloudflare, Vercel, GitHub) disiapkan sampai tinggal satu perintah dan ditulis di bagian **"Tinggal dijalankan pemilik"** pada laporan. Sesudah itu agen melanjutkan pekerjaan lain.
  - Klaim area, worktree, dan larangan menyunting area agen lain **tetap berlaku**. D14 hanya menghapus kebutuhan bertanya kepada pemilik, bukan koordinasi antaragen.
  - **Tujuh hal yang tetap tidak dilakukan:**
    1. Membaca, mencetak, menyalin, atau meng-commit secret (`.env.local`, token, password, service-role key).
    2. Menghapus data hosted (`db reset` ke hosted, `DROP` tabel/kolom berisi data, `DELETE`/`TRUNCATE` data nyata).
    3. Menulis ulang riwayat (`push --force` ke `main`, `reset --hard` di branch bersama, menghapus branch/worktree agen lain).
    4. Mengubah migrasi yang sudah diterapkan; selalu buat migrasi baru.
    5. Memakai data murid, guru, atau wali yang nyata; hanya Data Contoh.
    6. Menyasar project lama `ysworvoaqqwppwcrnmqk` atau remote `mariomagfii`.
    7. Melewati pemeriksaan: merge, deploy, atau migrasi produksi saat CI, tes, atau backup gagal. Kata "lulus" hanya dipakai bila perintahnya benar-benar dijalankan.
  - Syarat merge, migrasi, deploy, dan perubahan Auth tetap berlaku (staging dan verdict Antigravity dilonggarkan sementara oleh D20): CI `verify` dan Security hijau, `npm run check` di Node 24, dan verdict Antigravity untuk merge. Migrasi produksi harus lolos staging dan didahului backup. Deploy produksi berjalan dari `main` dengan smoke sesudahnya. Nilai Auth sebelum dan sesudah perubahan dicatat.
  - Izin teknis di mesin pemilik tetap berlaku. Bila tindakan ditolak oleh pengaturan izin alat (mis. push langsung ke `main`), agen tidak mencari jalan memutar; tindakan itu ditulis di "Tinggal dijalankan pemilik".
- **D15 — Hosting frontend pindah dari Vercel ke Cloudflare Workers** (menggantikan "Deploy sebagai SPA di Vercel" pada ADR-001 dan butir Vercel di AGENTS.md). Aset statis `dist/` dilayani Workers Static Assets lewat Workers Builds yang terhubung ke repo; konfigurasinya di `wrangler.jsonc`, header di `public/_headers`, dan `worker/index.js` meniru rewrite SPA Vercel. Selama transisi Vercel tetap berjalan dan `vercel.json` dijaga sama oleh tes. Vercel dilepas setelah situs Cloudflare lulus smoke dan URL Auth Supabase dipindahkan.

## Keputusan pemilik — 25 November 2026 (menggantikan bagian acuan yang bertentangan)

- **D9 — Pendaftaran mandiri diizinkan (menggantikan PRD 6.2):** pengguna boleh mendaftar sendiri di `/daftar`. Akun baru berstatus `pending` tanpa akses layanan. Pengguna wajib memverifikasi email, lalu **administrator** memeriksa identitas dan menetapkan peran di halaman Akun sekolah (RPC `assign_school_role` menolak email yang belum terverifikasi). Metadata peran dari pendaftar tetap diabaikan. Pembuatan akun oleh admin tetap boleh dilakukan.
- **D10 — Login memakai email (menggantikan PRD 6.1):** identitas login adalah email dan kata sandi untuk semua peran. NISN/NIP tetap menjadi data registri, bukan identitas login.
- **D11 — Remote Git resmi `origin`** (`nutrantaraelvi-cmyk/si-stir-hebat`, CI `verify`). Push hanya ke remote ini (`git config remote.pushDefault origin`). Nama remote diubah 25 November 2026 (sebelumnya `nutrantaraelvi`). Remote `mariomagfii` (`mariomagfii-sys/si-stir-hebat`) (rilis Vercel 14 November) tidak menerima push baru dan hanya menjadi arsip.
- **D12 — Data drift hosted di `drift_archive`:**
  - Retensi mengikuti definisi lokal D5 dengan masa **1 tahun ajaran** untuk komunikasi dan bukti supervisi (`retention_policies` lokal). Baris retensi hosted dengan kategori lama (`assessment`, `learning`, `habits`, `teacher_documents`, aksi `anonymize`) tidak dipindahkan.
  - Permintaan penghapusan dari `drift_archive.deletion_requests` dipindahkan dengan `subject_type` `guardian` diganti menjadi **`parent`**.
  - Prosedur operator ada di [RUNBOOK_STAGING_DAN_MIGRASI.md](RUNBOOK_STAGING_DAN_MIGRASI.md).
- **D13 — Produksi baru `rsvoodhdxyrrprqogwop`** (menggantikan `ysworvoaqqwppwcrnmqk` sebagai target): pemilik menerapkan ke-46 migration dari database kosong pada 25 November 2026. Gate backup, uji restore, dan staging dilewati karena database-nya masih kosong. Advisor, UAT, dan deploy Vercel dengan kredensial project baru tetap wajib. Belum diputuskan apa yang terjadi pada data dan project lama. D12 hanya berlaku kalau data lama dipindahkan.

## Keputusan pemilik terbaru — 20 November 2026 (menggantikan keputusan yang bertentangan)

Keputusan berikut disampaikan kembali langsung oleh pemilik untuk tugas backend SI STIR HEBAT. Jika isi lama di bawah berbeda, bagian ini yang berlaku. Catatan lama dipertahankan sebagai riwayat.

- **D1 — `todos`:** tidak dipakai UI. Migration baru mencabut hak lalu menghapus tabel setelah count=0 diverifikasi; migration memeriksa guard itu sendiri.
- **D2 — Draf umpan balik:** hanya penulis dapat membaca draf dan event draf; admin/kepala sekolah hanya membaca umpan balik terbit.
- **D3 — Mode demo:** hanya aktif saat `import.meta.env.DEV`; build produksi harus gagal tanpa konfigurasi valid, dan akun demo tidak boleh masuk bundel produksi.
- **D4 — PRD bagian 10 superseded:** Next.js/Tailwind/Zod/monorepo pada PRD digantikan stack aktual React 19 + Vite + TypeScript + React Router + Supabase sesuai SAD. Jangan memulai migrasi stack.
- **D5 — Retensi sementara, dapat direvisi pemilik:** registri, absensi, nilai, dan jurnal disimpan selama siswa terdaftar ditambah 5 tahun ajaran; audit 5 tahun; komunikasi 1 tahun ajaran; bukti supervisi **1 tahun ajaran** (revisi pemilik 21 November 2026; sebelumnya 2 tahun). Saat siswa keluar, nonaktifkan, lepaskan tautan akun, dan pertahankan snapshot. Tidak ada penghapusan otomatis; operator mengikuti prosedur yang didokumentasikan.
- **D6 — 7 Kebiasaan:** checklist harian diisi wali (siswa kelas rendah melalui wali); guru memantau rekap kelas tugasnya. Sel kosong berarti “belum diisi”, false berarti “tidak dilakukan”. Tanpa peringkat, hukuman, atau perbandingan antarsiswa; apresiasi positif saja; wali hanya melihat anak tertaut.
- **D7 — Ketidakhadiran wali:** wali mengirim laporan, guru kelas memverifikasi atau menolak, baru kemudian status absensi diisi. Laporan tidak otomatis menjadi status final. Notifikasi hanya di aplikasi.
- **D8 — Palet:** migrasikan token warna global bertahap ke ungu tua/lilac/biru muda/pink sesuai UI/UX Blueprint, tanpa merombak logika halaman.

Keputusan ini berstatus sementara dan dapat direvisi pemilik. Izin pemilik mencakup migration baru dan verifikasi hosted sesuai gerbang hard rules. Tidak ada izin menghapus data yang masih ada, mengubah akun/peran, mereset database, atau memakai ulang migration hosted. Migration `todos` memeriksa count=0 saat berjalan dan hosted read-only telah menghasilkan count=0 pada 20 November 2026. Draf migration tetap harus diuji lokal sebelum hosted.

- **Konflik stack (20 November 2026):** brief fondasi dua agen menyatakan stack terkunci React 19 + Vite + TypeScript + Supabase dan **Next.js dilarang**. D4 di atas sudah menyatakan bagian 10 PRD (Next.js/Tailwind/Zod/monorepo) superseded; D1 lama (migrasi bertahap ke Next.js) ditangguhkan sampai pemilik menegaskan ulang. Tailwind, Zod, dan monorepo tidak dipakai; tidak ada izin menambah dependency untuk ketiganya.

Dokumen ini mencatat keputusan pemilik dan asumsi teknis konservatif. Tujuh dokumen acuan telah disalin ke `docs/references/` pada 15 November 2026; lihat indeks dan hierarki otoritasnya di `docs/references/README.md`. Keputusan pemilik di bawah mengikat dan menggantikan bagian acuan yang bertentangan.

## Keputusan pemilik — 20 November 2026 (status: sementara)

Nomor D1 sampai D8 di bawah adalah penomoran terbaru dari pemilik. "Sementara" berarti boleh direvisi pemilik, tetapi mengikat sampai ada keputusan pengganti. Bila bertentangan, bagian ini menggantikan keputusan 15 November 2026. Izin penerapan migration hosted tanggal 15 November 2026 beserta syaratnya tetap berlaku.

### D1 — Hapus tabel public.todos

Tabel `public.todos` tidak dipakai UI dan akan dihapus lewat migration baru: `revoke all` lalu `drop table`. Syarat: verifikasi jumlah baris 0 dicatat lebih dulu. Pemilik migration: Codex. Belum ada drop yang dijalankan.

### D2 — Draf umpan balik tugas hanya untuk penulis

Draf umpan balik tugas dan event draf hanya dapat dibaca penulisnya. Administrator dan kepala sekolah membaca hanya umpan balik yang sudah terbit. Perubahan lewat migration policy baru beserta tes penolakan lintas peran. Pemilik migration: Codex.

### D3 — Mode demo hanya saat pengembangan

Mode demo hanya aktif saat `import.meta.env.DEV`. Build produksi tanpa konfigurasi Supabase yang valid harus gagal, dan akun demo tidak boleh masuk bundel produksi. Ini menegaskan D5 tanggal 15 November 2026.

### D4 — PRD bagian 10 superseded

Bagian 10 PRD (Next.js, Tailwind, Zod, monorepo) dinyatakan superseded oleh SAD dan stack berjalan: React 19 + Vite + TypeScript + React Router + Supabase. Keputusan D1 tanggal 15 November 2026 tentang migrasi bertahap ke Next.js tidak lagi menjadi arahan aktif. Tujuh dokumen acuan berada di `docs/references/` dengan versi ditandai di `docs/references/README.md`.

### D5 — Retensi data sementara

Registri, absensi, nilai, dan jurnal disimpan selama siswa terdaftar ditambah 5 tahun ajaran. Audit disimpan 5 tahun. Pesan komunikasi 1 tahun ajaran. Bukti supervisi **1 tahun ajaran** (revisi pemilik 21 November 2026; sebelumnya 2 tahun). Siswa keluar: nonaktifkan, lepas tautan akun, snapshot tetap disimpan. Tidak ada penghapusan otomatis; prosedur operator didokumentasikan, bukan dijalankan otomatis. Dapat direvisi pemilik.

### D6 — 7 Kebiasaan

Checklist harian diisi wali, termasuk siswa kelas rendah melalui wali. Guru memantau rekap kelasnya. Sel kosong berarti "belum diisi" dan berbeda dari "tidak dilakukan". Tanpa peringkat antarsiswa, tanpa hukuman atau perbandingan, apresiasi positif saja. Wali hanya melihat anak yang tertaut.

### D7 — Laporan ketidakhadiran wali

Wali mengirim laporan, guru kelas memverifikasi atau menolak, baru setelah itu status absensi diisi. Laporan tidak boleh otomatis menjadi absensi final. Notifikasi hanya di dalam aplikasi.

### D8 — Migrasi palet bertahap

Token warna global dimigrasikan bertahap ke ungu tua, lilac, biru muda, dan pink sesuai UI/UX Blueprint, tanpa merombak logika halaman.

### Keputusan fitur fondasi — 21 November 2026

- **Absensi guru:** guru aktif melakukan check-in/out; request ID membuat retry idempoten. Koreksi diajukan guru dan hanya kepala sekolah yang menyetujui/menolak. Administrator, siswa, wali, akun pending, dan anonim tidak mencatat atau meninjau koreksi.
- **Dokumen sekolah:** kepala sekolah meninjau dan menyetujui dokumen; administrator teknis dapat mengelola metadata/kategori tanpa hak persetujuan; guru mengelola dokumen miliknya pada status yang diizinkan; siswa dan wali tidak memiliki akses.
- **Notifikasi:** hanya dalam aplikasi. Judul/isi umum dan tautan berotorisasi; tidak menyalin nama lengkap, nilai, alasan, atau isi komunikasi.
- **Waktu:** tanggal operasional mengikuti zona `Asia/Jakarta`. *(Digantikan 24 Desember 2026: WITA, `Asia/Makassar`.)*

### Status penerapan keputusan 20 November 2026

- D1 dan D2: perubahan digabung dengan FK profil dan review habit ke `20261114083828_security_foundation.sql`; PGlite penuh setelah konsolidasi lulus dalam `npm run check` (140/140 tes), dan hosted belum berubah karena preflight X3 belum bersih.
- D3 dan D4: gerbang demo sudah diterapkan lokal; PRD bagian 10 ditandai superseded dalam dokumen acuan.
- D5: prosedur retensi operator didokumentasikan; uji Auth sintetis belum mencakup seluruh FK audit historis atau Supabase lokal.
- D6 sampai D8: acuan kerja UI; penerapannya bertahap dan dicatat di `docs/IMPLEMENTATION_LOG.md`.

## Keputusan pemilik — 15 November 2026 (sebagian digantikan 20 November 2026)

### D1 — Migrasi bertahap ke Next.js

Next.js disetujui eksplisit oleh pemilik untuk SI STIR HEBAT, dimigrasi bertahap setelah Codex/Cursor aktif. Sampai itu, kode tetap Vite. Supabase + RLS tetap menjadi otoritas akses; tidak ada service-role key di klien.

- Persetujuan ini menggantikan larangan migrasi pada `AGENTS.md` dan pilihan stack pada PRD bagian 10.
- Tidak ada migrasi kode, dependency, atau deployment yang dilakukan dalam tugas dokumentasi ini.
- Rencana tahapan, kriteria selesai, dan pengalihan route harus disusun sebelum perubahan stack dimulai.
- Aturan keras lain tetap berlaku: tidak ada service-role key atau secret di klien, repo, atau log; otorisasi tetap ditegakkan di PostgreSQL/RLS, bukan hanya UI.

### D2 — Indikator ketuntasan tampilan

KKM = 75. Persen = skor/maksimum x 100. >=75 Tuntas, <75 Belum tuntas. Hanya indikator tampilan. Tidak ada rapor otomatis/bobot/predikat. Nilai kosong bukan Belum tuntas. Ini menggantikan larangan ketuntasan pada keputusan skema sementara.

- Nilai mentah, maksimum asesmen, publikasi manual, dan riwayat koreksi tetap seperti keputusan skema sementara.
- Indikator tidak boleh mengubah nilai tersimpan, membuat peringkat, atau menjadi dasar keputusan akademik otomatis.
- Nilai kosong, belum diisi, atau tidak dapat dihitung tidak boleh ditampilkan sebagai "Belum tuntas".
- Penerapan UI dan tesnya belum dikerjakan dan memerlukan tugas terpisah.

### D3 — PRD bagian 10 diperbarui

Bagian 10 PRD (Next.js/Tailwind/Zod/monorepo) diperbarui oleh D1; Tailwind, Zod, dan monorepo tidak diwajibkan.

- Ketentuan PRD lain tetap berlaku sejauh tidak bertentangan dengan aturan keras atau keputusan pemilik yang lebih baru.
- Pemilihan pustaka tambahan tetap memerlukan keputusan tersendiri; D3 tidak memberi izin menambah dependency.

### D4 — Retensi data anak

Retensi data anak: **BELUM DIPUTUSKAN**.

- Tidak ada penghapusan, anonymisasi, atau pembatasan retensi data yang boleh dibuat berdasarkan dokumen ini sampai pemilik mengisi keputusan.
- Usulan dan batasan teknis tersedia di `docs/DRAFT_RETENSI_DATA_ANAK.md`; usulan tersebut bukan keputusan.
- Perubahan schema, migration, job pembersihan, atau alur penghapusan akun harus menunggu keputusan pemilik dan persetujuan terpisah.

### D5 — Mode demo hanya untuk pengembangan

Mode demo hanya boleh aktif saat `import.meta.env.DEV` dan tidak ada konfigurasi Supabase yang valid.

- Kredensial akun demo tidak boleh muncul di bundel produksi. Build produksi tanpa konfigurasi Supabase yang valid tetap harus gagal.
- Implementasi acuan: `src/lib/demo-auth.ts` memakai `isDemoModeEnabled()`; data akun demo dipisah dan diganti modul kosong saat `vite build`.
- Mencari akun demo di localStorage atau mengaktifkan demo karena `DEV` tidak terdefinisi tidak diizinkan.

### D6 — Izin penerapan migration hosted

Pemilik mengizinkan penerapan seluruh migration lokal, dengan syarat:

- Backup dan verifikasi prasyarat dilakukan lebih dulu, serta konfirmasi akhir diminta tepat sebelum menerapkan.
- Urutan wajib: `20261114000139_student_habits`, lalu `20261114083827_komunikasi`; jangan melewati migration yang lebih awal.
- Jangan reset database hosted, jangan membaca atau mengubah data pribadi, dan laporkan bukti hasil setelah penerapan.
- Izin ini tidak berlaku untuk deployment, push, atau perubahan Auth/redirect.

## Opsi terbuka — draf umpan balik (K3), menunggu pemilik

Temuan K3: administrator dan kepala sekolah dapat membaca draf umpan balik. Policy saat ini secara efektif menerapkan opsi (b). Dua opsi berikut belum diputuskan; **tidak ada perubahan policy, migration, atau kode dalam tugas ini**.

### Opsi (a) — draf hanya terbaca penulis

- Guru penulis dapat membaca dan mengubah drafnya sampai publikasi.
- Administrator, kepala sekolah, siswa, dan wali tidak dapat membaca draf; mereka hanya dapat membaca umpan balik yang sudah terbit.
- Konsekuensi: memerlukan perubahan policy SELECT dan tes peran; pengawasan staf atas draf tidak tersedia.
- Pertanyaan pemilik: apakah kepala sekolah memerlukan akses draf untuk pembinaan sebelum publikasi?

### Opsi (b) — admin/kepala sekolah boleh membaca draf

- Guru penulis tetap pemilik draf; administrator dan kepala sekolah dapat membaca draf, tetapi tidak otomatis dapat mengubah atau menerbitkannya.
- Siswa dan wali tetap hanya membaca umpan balik terbit.
- Konsekuensi: sesuai perilaku saat ini; privasi draf lebih rendah dan harus dijelaskan dalam panduan peran.
- Pertanyaan pemilik: apakah akses baca draf perlu dibatasi (misalnya hanya kepala sekolah, atau hanya setelah draf final)?

Sampai pemilik memilih, jangan mengubah policy dan jangan menyatakan salah satu opsi sebagai kebijakan resmi.

## Keputusan teknis sementara

- Tetap menggunakan stack serta struktur source yang sudah ada sampai D1 dijalankan. Folder fitur dibuat saat ada implementasi nyata; tidak membuat halaman kosong untuk modul yang belum dibangun.
- Data master awal berisi identitas sekolah, tahun ajaran, semester, mata pelajaran, dan kelas. Nama sekolah, alamat, NPSN, kalender, dan kelas tidak diisi otomatis sebagai data nyata.
- Administrator mengelola data master administratif; peran sekolah yang sudah ditetapkan dapat membacanya. Kepala sekolah tidak diberi mutasi otomatis pada master data, dan administrator tidak memperoleh kewenangan persetujuan akademik.
- Pengguna pending/anonim tidak memperoleh akses data master. Semua keputusan akses juga ditegakkan di PostgreSQL.
- Data siswa, kontak wali, nilai, dan dokumen pribadi tidak dimasukkan ke tabel master yang dapat dibaca semua peran sekolah.
- Tidak menyediakan hapus permanen untuk master data. Perubahan yang mengaktifkan tahun ajaran meminta konfirmasi; hanya satu tahun aktif dan satu semester aktif per tahun yang diizinkan.
- Identitas sekolah tidak memiliki nilai default seolah-olah data resmi. Operator harus mengisi nilai yang telah diverifikasi.
- Penerapan migration baru, perubahan akun, izin eksternal, push dan deployment publik memerlukan persetujuan sesuai master prompt. Persetujuan migration sebelumnya tidak digunakan untuk migration baru.

## Registri guru dan siswa

- Registri awal menyimpan kode internal sekolah, nama dan status aktif; tidak meminta NIK, tanggal lahir, kontak pribadi, password, atau NIP/NISN yang belum ditetapkan dalam blueprint.
- Administrator mengelola catatan; kepala sekolah membaca. Guru dan siswa membaca baris profil sendiri sesuai peran saat ini. Akses guru ke siswa lain hanya diperbolehkan melalui penugasan dan keanggotaan kelas aktif, sebagaimana fase berikutnya di bawah.
- Orang tua tidak membaca registri sampai relasi wali-anak dan proses verifikasinya tersedia. Pending/anonim ditolak.
- Mencatat guru/siswa tidak membuat akun Authentication. Kolom penghubung akun dan metadata pembuatan tidak dapat diisi/diubah melalui klien, termasuk oleh administrator aplikasi.
- Penghubungan profil memerlukan verifikasi operator dan persetujuan tersendiri; alur penghubungan belum tersedia di UI. Tidak ada penghubungan maupun perubahan peran akun dilakukan pada fase ini.
- Registri tidak menentukan kelas siswa secara permanen. Keanggotaan kelas per tahun ajaran dan penugasan guru menggunakan tabel relasi terpisah.

## Keanggotaan kelas dan penugasan

- Administrator menambah relasi dan mengubah status aktif; kepala sekolah membaca. Ini bukan persetujuan akademik. Identitas siswa/guru/kelas/mata pelajaran pada relasi tersimpan tidak dapat ditulis ulang oleh klien; perpindahan dilakukan dengan menonaktifkan relasi lama lalu membuat relasi baru.
- Tahun ajaran berasal dari kelas, bukan input bebas. Satu siswa hanya memiliki satu kelas aktif pada tahun ajaran yang sama; riwayat nonaktif dan keanggotaan tahun berbeda dapat dipertahankan.
- Kapasitas kelas diperiksa di database dengan penguncian baris kelas; penurunan kapasitas di bawah jumlah anggota aktif ditolak. Tes PGlite memeriksa invariant secara sekuensial, bukan stress-test konkurensi multikoneksi.
- Penugasan aktif membutuhkan guru, kelas, dan mata pelajaran aktif. Guru yang terhubung ke akun dengan peran teacher dapat membaca siswa aktif di kelas penugasannya. Tidak ada penulisan nilai/absensi atau data siswa diberikan oleh tahap ini.
- Keanggotaan, kelas, siswa, guru, dan penugasan harus memenuhi status aktif untuk akses guru. Pencabutan status langsung memengaruhi pembacaan database berikutnya; salinan data yang sudah diunduh tidak dapat ditarik kembali.
- Fungsi lookup izin berada di schema privat yang tidak diekspos Data API, memeriksa identitas pemanggil dan peran di dalam fungsi, serta tidak menerima parameter identitas pemanggil dari klien. Ini menghindari rekursi RLS tanpa membuka pembacaan umum.
- Siswa hanya membaca riwayat keanggotaannya sendiri. Orang tua/pending/anonim tidak membaca relasi. Penghubungan akun dan verifikasi wali masih di luar tahap ini.
- Pilihan relasi menampilkan nama/kode serta tahun kelas, tanpa meminta UUID pengguna. Lookup saat ini dibatasi di bawah 1.000 baris per jenis; bila batas tercapai, pemuatan gagal secara eksplisit. Pencarian referensi berskala lebih besar adalah pekerjaan lanjutan.

## Absensi manual — tahap awal

- Absensi harian per kelas, bukan per mata pelajaran. Guru dengan penugasan kelas/mata pelajaran aktif dapat mencatat kelas tersebut. Administrator/kepala sekolah membaca laporan; tidak mendapat hak mencatat kehadiran atau menyetujui akademik secara otomatis.
- Sesi baru hanya untuk hari ini menurut Asia/Jakarta dan harus berada dalam kalender kelas. Ini konsisten dengan konteks waktu aplikasi saat ini. Backdate diblokir karena keanggotaan aktif belum memiliki interval tanggal berlaku yang dapat merekonstruksi peserta lampau dengan benar.
- Saat sesi dibuat, database menyalin peserta aktif berikut kode/nama ke catatan sesi. Status awal NULL berarti belum diisi; tidak disamakan dengan hadir atau alpa. Nama/kode snapshot tetap konsisten walau registri diperbaiki kemudian.
- Status: hadir, sakit, izin, alpa. Koreksi status yang sudah terisi memerlukan alasan 5–300 karakter. Setiap perubahan mencatat status lama/baru, pelaku, alasan dan waktu; klien tidak dapat menulis langsung ke tabel catatan/audit.
- Penyimpanan melalui RPC tervalidasi, maksimal 100 catatan (sesuai batas kapasitas kelas), atomik per batch. Nomor revisi mencegah perubahan terakhir menimpa pembaruan orang lain secara diam-diam. Jika ada kegagalan, semua perubahan batch dibatalkan.
- Guru hanya mengakses kelas dengan penugasan yang masih berlaku. Siswa membaca catatan sendiri dan tidak melihat alasan koreksi staf. Orang tua/pending/anonim ditolak sampai relasi wali terverifikasi tersedia.
- Rekap UI dan ekspor CSV mencakup catatan sesi yang diizinkan RLS. Export menggunakan status tersimpan, bukan draft. Riwayat UI dibatasi 200 perubahan terbaru; daftar sesi dipaginasi 20 per halaman.
- Sesi lampau, workflow persetujuan koreksi, dan laporan resmi belum diimplementasikan. Impor XLSX dan rekap rentang tanggal ditambahkan pada fase berikutnya di bawah.

## Impor Excel absensi

- Template `.xlsx` berisi identitas sesi yang dapat dibaca manusia serta kolom Kode siswa, Status, Alasan koreksi. Kode diperlakukan sebagai teks untuk menjaga angka nol di depan. Identitas sesi dan seluruh kode harus cocok dengan peserta yang boleh diakses pengguna.
- Preview wajib sebelum konfirmasi. Kesalahan header, kode asing/ganda, tipe sel, status, koreksi tanpa alasan, atau lebih dari 100 peserta memblokir seluruh impor. Status kosong dan baris yang tidak dimasukkan tidak diubah; tidak otomatis menjadi alpa.
- File maksimal 2 MB, satu worksheet, maksimal 100 entri ZIP, maksimal 4 MB per entri dan 10 MB total ukuran isi terdeklarasi. Makro, tautan workbook eksternal, serta formula worksheet ditolak. Parser berjalan dalam worker dengan timeout 10 detik; pemeriksaan ini membatasi input, bukan jaminan umum terhadap semua berkas ZIP berbahaya.
- File asli tidak diunggah/disimpan. Riwayat menyimpan nama file sederhana, hash file dari klien, jumlah baris/perubahan, aktor dan waktu. Hash file bukan bukti bahwa server memeriksa file asli; server hanya menerima perubahan tervalidasi dan tetap memeriksa seluruh izin/status/revisi.
- RPC mengikat perubahan dan riwayat dalam satu transaksi. ID permintaan, aktor, sesi, metadata, dan fingerprint perubahan dihitung/diperiksa untuk idempotensi. Retry identik mengembalikan hasil sebelumnya; penggunaan ulang ID dengan muatan berbeda ditolak. Fingerprint perubahan dihitung server; aktor tidak berasal dari file atau klien.
- Guru yang ditugaskan mengimpor. Administrator/kepala sekolah membaca riwayat, tanpa hak mengimpor; siswa/orang tua/pending/anonim tidak membaca riwayat impor.
- Perubahan manual yang belum disimpan menghalangi impor. Konflik revisi mengharuskan preview dibaca ulang setelah refresh. UI menampilkan 20 impor terakhir per sesi; riwayat bukan penyimpanan file atau mekanisme persetujuan akademik.

## Rekap rentang tanggal

- Rekap baca saja pada `/absensi`, satu kelas dan maksimal 31 hari inklusif. Semua query memakai klien pengguna dan RLS absensi yang sudah ada; tidak menambah izin, tabel, atau migration. Administrator/kepala sekolah membaca, guru sesuai penugasan, siswa hanya catatan sendiri. Parent/pending tetap ditolak.
- Filter tanggal diterapkan pada sesi di server. Maksimal 32 sesi dibaca sebagai sentinel (invariant satu kelas/satu hari); lebih dari 31 ditolak. Catatan diambil per sesi dengan sentinel 101 (batas roster 100), empat permintaan bersamaan, agar hasil 3.100 catatan tidak terpotong batas default Data API 1.000 baris. Kegagalan salah satu query membuang seluruh hasil dan menonaktifkan ekspor.
- Agregasi berdasarkan `student_id`, bukan kode/nama yang bisa berubah. Nama/kode mengikuti snapshot sesi terakhir dalam rentang; semua lima kategori termasuk belum diisi ditampilkan. Sesi/anggota yang tidak ada atau tidak diizinkan tidak disimpulkan menjadi alpa. Tidak menghitung persentase atau hari efektif sekolah.
- Filter yang diubah membersihkan hasil/ekspor sebelumnya. CSV mengikuti hasil tersimpan yang selesai dimuat, bukan draft manual. Tidak membaca audit, alasan koreksi, atau profil lain. Ekspor memakai perlindungan formula CSV yang tersedia.
- Pembacaan beberapa query bukan snapshot transaksi tunggal. Waktu pemuatan dan batas cakupan terlihat di UI; pencabutan akses/perubahan di tengah pemuatan bisa mengubah himpunan terlihat. Laporan resmi dengan konsistensi snapshot memerlukan rancangan server tersendiri.

## Jurnal mengajar - tahap awal

- Catatan guru berupa topik (1-160 karakter), kegiatan (1-4.000), dan refleksi opsional (maksimal 2.000). Tahap ini bukan modul ajar, bukti persetujuan akademik, atau penilaian siswa. Dokumen PRD/RBAC resmi tetap belum tersedia; kewenangan ini keputusan sementara.
- Satu catatan mengacu tepat pada penugasan guru/kelas/mapel aktif. Guru harus aktif dan profilnya berperan teacher. Tanggal pencatatan hanya hari ini (Asia/Jakarta) dalam kalender tahun ajaran kelas. Tidak mendukung backdate. Beberapa kegiatan pada penugasan/hari yang sama diizinkan.
- Penulis/waktu serta nama guru, kelas, mapel dan tahun disalin server saat insert. Klien tidak mendapat izin mengirim metadata tersebut. Snapshot tetap terbaca oleh staf ketika referensi berganti nama.
- Guru membaca catatan buatannya sendiri selama penugasan/guru/kelas/mapel masih aktif. Guru lain tidak membaca jurnal tersebut meskipun mengajar kelas yang sama. Administrator dan kepala sekolah hanya membaca. Siswa, parent, pending dan anonim ditolak. Tidak membuka profil pengguna lain untuk membuat daftar jurnal.
- Catatan tersimpan tidak dapat diedit atau dihapus oleh klien. Koreksi berjejak dan alur persetujuan belum dirancang; tidak menambahkan status approved/draft yang menyiratkan kewenangan belum disepakati.
- Form memerlukan konfirmasi sebelum insert. UUID catatan dibuat saat form dibuka dan dipertahankan saat retry. Jika insert ulang mendapat 23505, UI hanya menerima catatan yang dapat dibaca dengan ID dan seluruh isi sama. Isi berbeda tidak dianggap sukses. Ini mencegah duplikasi retry; bukan deduplikasi dua catatan baru dengan isi sama.
- Teks dirender sebagai teks biasa, tanpa HTML/berkas lampiran. Daftar 20 catatan per halaman; ekspor CSV hanya halaman terlihat dan memakai sanitasi formula yang sudah ada. Pilihan referensi dibatasi dengan deteksi cap, bukan pemotongan diam-diam.
- Migration lokal teaching_journals menambahkan satu tabel, indeks, dua policy, helper privat pengecek penugasan dan trigger invoker. Tidak menulis jurnal contoh, akun atau peran saat diterapkan. Penerapan hosted memerlukan persetujuan tersendiri.
## Skema asesmen sementara — keputusan pengguna, 12 November 2026

- Pengguna menegaskan bahwa nilai maksimum per asesmen dan publikasi manual oleh guru sesuai penugasan adalah **skema sementara**. Pengguna akan memberikan skema resmi kemudian.
- Tidak menghitung rapor otomatis, bobot antarasesmen, atau predikat dari aturan yang belum diberikan. Persentase dalam rekap/grafik hanya nilai dibagi maksimum asesmen, bukan nilai rapor.
- **Digantikan sebagian oleh D2 (15 November 2026):** indikator tampilan boleh memakai KKM 75 dan label Tuntas/Belum tuntas. Larangan rapor otomatis, bobot, dan predikat tetap berlaku; nilai kosong tidak boleh dianggap Belum tuntas.
- Simpan nilai mentah, maksimum tiap asesmen, jenis, publikasi dan riwayat koreksi. Ketika skema resmi diterima, rekonsiliasi aturan dan kebutuhan versi sebelum mengubah interpretasi hasil yang sudah terbit.


13 November 2026: Pengelolaan usulan jadwal mengikuti PRD (admin mengatur jadwal utama; guru mengusulkan). Implementasi awal memakai perubahan seluruh rentang, satu pending per jadwal, keputusan admin dengan alasan, tanpa pemecahan periode otomatis atau penarikan oleh guru. Snapshot/revisi melindungi perubahan admin yang lebih baru. Skema penilaian sementara tetap tidak berubah, kecuali indikator ketuntasan tampilan menurut D2.

## Komunikasi guru dan wali - rancangan sementara

Sampai PRD dan RBAC asli tersedia, usulan paling terbatas adalah pesan teks antar guru yang memiliki penugasan aktif dan wali yang memiliki hubungan terverifikasi dengan siswa aktif pada kelas tersebut. Akses hilang ketika penugasan, keanggotaan, relasi, atau peran tidak lagi berlaku; siswa, pending, anonim, admin dan kepala sekolah tidak mendapat akses otomatis. Pesan bersifat append-only dengan penulis dan waktu server sebagai riwayat; tidak ada lampiran atau notifikasi eksternal. Ini bukan keputusan kebijakan resmi. Pertanyaan terbuka: retensi, kebutuhan akses pengawasan, penarikan pesan, pemberitahuan, dan masa berlaku komunikasi setelah hubungan berakhir.

## ADR-001 — Stack terkunci (usulan, 15 November 2026)

Status: **digantikan sebagian oleh D1–D3 (15 November 2026)**. Butir yang menyatakan Vite sebagai stack tetap dan menolak Next.js tidak lagi berlaku sebagai larangan; Vite tetap dipakai sampai migrasi bertahap D1 dimulai. Butir lain menjadi catatan keadaan saat ini, bukan larangan permanen. ADR ini tidak mengubah kode, dependency, atau hosted.

Konteks: master prompt menetapkan stack terkunci React 19 + Vite + TypeScript + React Router + Supabase (Auth, Postgres, RLS, Storage) dengan deploy Vercel. PRD v1.0 bagian 10 menyebut Next.js, Tailwind, Zod, dan monorepo. D1 menyetujui Next.js secara bertahap; D3 menyatakan Tailwind, Zod, dan monorepo tidak diwajibkan.

Keputusan yang diusulkan:

1. Frontend React 19.1, Vite 6.3, TypeScript 5.8, dan React Router 7.8; CSS global tanpa Tailwind.
2. Backend Supabase: Auth, Postgres, RLS, dan Storage; klien mengakses data langsung dengan otorisasi RLS. Saat ini tidak memakai Next.js atau Express; D1 mengizinkan migrasi bertahap ke Next.js.
3. Satu aplikasi Vite di `SI_STIR_HEBAT_Starter/si-stir-hebat` sampai migrasi D1 dimulai; bukan monorepo.
4. Deploy sebagai SPA di Vercel.
5. Validasi di constraint database, grant kolom, trigger, dan RPC. Zod tidak ditambahkan tanpa keputusan pemilik.
6. Runtime Node 24.x sesuai `package.json` `engines`.
7. Bagian 10 PRD diperbarui oleh D1/D3; bagian PRD lain tetap berlaku sejauh tidak bertentangan dengan aturan keras.

Konsekuensi:

- Dokumen acuan harus direkonsiliasi dengan keputusan ini; migrasi stack bukan wewenang agen.
- Perubahan arsitektur, dependency, atau struktur repo memerlukan ADR baru dan persetujuan pemilik.
- ADR ini belum memutuskan identitas login (email atau NISN/NIP), pemulihan sandi, peran operator teknis, retensi data, atau kebijakan backup.

Bukti: `package.json`, `vite.config.ts`, `vercel.json`, `docs/archive/AUDIT_KESESUAIAN_ACUAN.md` bagian 4, dan master prompt bagian 1.
