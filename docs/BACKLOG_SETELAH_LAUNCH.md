# Pekerjaan setelah launch

Disusun 24 Desember 2026 dari keputusan D16-D35 di [DECISIONS.md](DECISIONS.md). Kerjakan dari atas. Satu baris menjadi satu branch dan satu PR. Angka dalam kurung adalah nomor pertanyaan pemilik.

Aturan untuk semua baris:

- Setelah data nyata pertama masuk, migration wajib lolos staging, didahului backup, dan mendapat verdict Antigravity (D14, D20).
- Beri migration nomor sesudah migration terbaru. Migration yang sudah diterapkan tidak diubah.
- Setiap perubahan hak akses diuji untuk peran yang berhak dan yang ditolak.

Ukuran: **S** satu migration atau satu layar. **M** migration, layar, dan tes lintas peran. **L** menyentuh beberapa modul.

## Sebelum 16 Januari

| Urutan | Pekerjaan | Yang berubah | Ukuran |
| --- | --- | --- | --- |
| 1 | **Project staging** | Pemilik membuat project Supabase kedua. Agen menerapkan semua migration dan data contoh sesuai [RUNBOOK_STAGING_DAN_MIGRASI.md](RUNBOOK_STAGING_DAN_MIGRASI.md) bagian 3-4. Baris lain di bawah menunggu ini. | M |
| 2 | **Dokumen pelindungan data (13)** | Draf penilaian dampak dan catatan kegiatan pemrosesan untuk ditinjau sekolah dan petugas PDP. Tanpa kode. | S |
| 3 | **Huruf dilayani sendiri** | Berkas huruf dipindah ke `public/`, lalu Google Fonts dihapus dari `index.html`, `public/_headers`, `vercel.json`, `public/sw.js`, dan Kebijakan Privasi. IP pengunjung tidak lagi dikirim ke Google. | S |
| 4 | **Draf asesmen tertutup bagi admin dan kepala sekolah (22)** | Policy `assessments_read`, `assessment_results_read`, dan `assessment_result_events_read` mensyaratkan `status = 'published'` untuk kedua peran itu. | S |
| 5 | **Catatan wajib saat menolak koreksi absensi guru (31)** | `review_teacher_attendance_correction` menolak catatan kosong saat `decision = 'rejected'`; form kepala sekolah mewajibkannya. | S |

## Setelah fase guru stabil

| Urutan | Pekerjaan | Yang berubah | Ukuran |
| --- | --- | --- | --- |
| 5a | **Kalender sekolah dan Pengaturan sekolah (D38)** | Sudah selesai di `ai/claude-pengaturan-sekolah`, CI hijau 30 Desember. Terapkan migration `20261228090000` setelah migration PR 2. Beri nomor baru bila saat itu sudah ada migration yang lebih besar di produksi. | M |
| 6 | **Ganti peran akun yang salah (15)** | Sudah ditulis di worktree `si-stir-ganti-peran`, belum di-commit. Beri nomor migration baru dan jalankan ulang tesnya. | M |
| 7 | **Pengingat terjadwal 07.00, 09.00, 16.00, 19.00 WITA (16)** | Sudah teruji di `ai/claude-pengingat-terjadwal`. Beri nomor migration baru dan aktifkan `pg_cron` di produksi. | M |
| 8 | **2FA dipaksa untuk admin dan kepala sekolah (10)** | Akun kedua peran itu yang belum mendaftar faktor hanya bisa membuka halaman pendaftaran 2FA. Aktifkan setelah semuanya punya 2FA, supaya tidak ada yang terkunci. | M |
| 9 | **Izin sampai 7 hari ke depan (30)** | Trigger laporan wali (versi terbaru di `20261224100000`) menerima tanggal sampai H+7. Status absensi diisi saat sesi tanggal itu dibuat. | M |
| 10 | **Wali diberi tahu saat Alpa (30)** | Notifikasi aplikasi lewat `school_private.emit_notification` ketika status akhir Alpa. | S |
| 11 | **Rekap absensi bulanan (30)** | Pilihan bulan di atas rekap rentang yang sudah ada (maksimal 31 hari). | S |
| 12 | **Penanda pengajuan lebih dari 7 hari (31)** | Label "lama" di daftar tugas kepala sekolah dan administrator. | S |

## Setelah wali aktif

| Urutan | Pekerjaan | Yang berubah | Ukuran |
| --- | --- | --- | --- |
| 13 | **Kirim ulang dan terlambat untuk tugas (28)** | `task_submissions` sekarang unik per tugas dan murid. Tambah nomor versi dan tanda terlambat; umpan balik tetap menunjuk versi yang dinilai. | L |
| 14 | **Wali kelas (25)** | Satu guru penanggung jawab per kelas. Laporan wali dan 7 Kebiasaan diarahkan ke guru itu; guru lain di kelas tetap bisa membaca. | M |
| 15 | **7 Kebiasaan: validasi mingguan, isi mundur 7 hari (29)** | `guard_habits` menolak tanggal lebih dari 7 hari lalu. Satu tombol memvalidasi seminggu untuk satu kelas. | M |
| 16 | **Supervisi terbit dua tahap (21)** | Guru membaca hasil observasi setelah tahap pertama terbit. Kolom tindak lanjut disaring di server sampai tahap kedua terbit, bukan disembunyikan di layar. | M |
| 17 | **Jam layanan chat (32)** | Jam layanan di Data sekolah dan pemberitahuan di luar jam itu. Pesan tetap bisa dikirim. | S |
| 18 | **Tanggal berakhir penugasan (24)** | Penugasan guru pengganti berhenti sendiri. Sampai selesai, administrator menonaktifkannya manual. | M |
| 19 | **Serah terima draf guru yang berhenti (27)** | Administrator memindahkan draf modul, materi, dan asesmen ke pengganti, tercatat di audit. | M |
| 20 | **Satu akun untuk guru yang juga wali (26)** | Hak wali dihitung dari relasi anak, bukan dari `profiles.role = 'parent'`. Menyentuh komunikasi, laporan wali, tugas, materi, nilai, dan 7 Kebiasaan. | L |

## Menunggu pemilik

| Pekerjaan | Yang ditunggu |
| --- | --- |
| Skema nilai resmi (19) | Dokumen bobot, predikat, dan bentuk rapor sekolah |
| Instrumen supervisi dan dokumen wajib per periode (20) | Dokumen resminya |
| Logo sekolah di ikon tab dan ikon pemasangan aplikasi (18) | Berkas logo resmi |
| Pengecualian arsip dari penghapusan (33) | Konfirmasi: buku induk, rapor, ijazah |

## Perbaikan kecil yang sudah siap (Codex)

Ditulis Codex tetapi belum pernah digabung. Tidak ada yang menahan launch. Salinannya ada di cadangan 24 Desember.

| Pekerjaan | Letak |
| --- | --- |
| Pesan galat rekap absensi hilang begitu saringan diganti | Commit `1933451`, branch `ai/codex-rekap-absensi` |
| Dua tes pencabutan akses: relasi wali dan penugasan guru yang dicabut langsung menutup laporan ketidakhadiran | Worktree `si-stir-rls-revocation`, belum di-commit |
| Fokus tetap di dialog konfirmasi selama prosesnya berjalan | Worktree `si-stir-dialog-focus`, belum di-commit |

## Rilis dan pemeliharaan

- `release.yml` dipindah dari Vercel ke Cloudflare (rancangan: [ARSITEKTUR_INFRA_DEPLOYMENT.md](ARSITEKTUR_INFRA_DEPLOYMENT.md) bagian 6.2), lalu Vercel dilepas (D15).
- Uji restore diulang tiap semester (D33).
- WhatsApp Business dan Google Drive tidak dikerjakan (D31, nomor 32).
