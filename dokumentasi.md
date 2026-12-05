# Dokumentasi pengembangan SI STIR HEBAT

## Proyek dan struktur

SI STIR HEBAT adalah aplikasi sekolah untuk administrator, kepala sekolah, guru, siswa, dan orang tua/wali. Root kerja kanonis di Windows adalah `D:\code\SI_STIR_HEBAT_Starter\si-stir-hebat`. Aplikasi memakai React, Vite, TypeScript, React Router, serta Supabase untuk Auth, PostgreSQL, dan Storage.

| Lokasi | Isi |
| --- | --- |
| [`src/app/`](src/app/) | Rute, sesi, navigasi, dan dasbor. Mulai di [`App.tsx`](src/app/App.tsx) untuk menelusuri sebuah halaman. |
| [`src/features/`](src/features/) | Fitur sekolah per domain, termasuk absensi, asesmen, supervisi, dokumen, dan komunikasi. |
| [`src/components/`](src/components/) dan [`src/styles/`](src/styles/) | Komponen bersama, aksesibilitas, dan tema. |
| [`supabase/migrations/`](supabase/migrations/) | Skema, aturan akses, serta RPC PostgreSQL. Buat migrasi baru untuk perubahan skema. |
| [`tests/`](tests/) dan [`tests/browser/`](tests/browser/) | Tes unit, replay migrasi dan aturan akses, serta skenario Playwright desktop dan ponsel. |
| [`tools/agent-office/`](tools/agent-office/) | Panel lokal dan perintah pelaporan aktivitas subagen. |

Gunakan [AGENTS.md](AGENTS.md) sebagai aturan kerja, [keputusan proyek](docs/DECISIONS.md) untuk keputusan produk, serta [status proyek](docs/PROJECT_STATUS.md) dan [log implementasi](docs/IMPLEMENTATION_LOG.md) untuk bukti terbaru.

## Tim pengembangan dan jadwal

| Profil | Tanggung jawab |
| --- | --- |
| [`si_stir_aplikasi`](.codex/agents/si_stir_aplikasi.toml) | React, navigasi lima peran, aksesibilitas, alur sekolah, dan tes browser fitur. |
| [`si_stir_data_akses`](.codex/agents/si_stir_data_akses.toml) | Supabase Auth, izin per peran, migrasi, RPC, Storage, dan tes database lokal. |
| [`si_stir_absensi`](.codex/agents/si_stir_absensi.toml) | Absensi murid/guru, impor Excel, penyimpanan offline, koreksi, rekap, dan QA/UAT. |

Automation **Pengembangan SI STIR HEBAT · Tiga Agen** berstatus aktif di menu **Scheduled** Codex. Jadwalnya setiap jam sepanjang hari. Setiap putaran memilih satu perubahan terbatas dan berhenti setelah verifikasi atau saat menemukan penghalang konkret. Eksekusi bergantung pada ketersediaan Codex pada perangkat ini.

Koordinator menyepakati kontrak sebelum pekerjaan lintas area, membagi area dan branch, serta meninjau hasil dan tes sebelum menerima perubahan lokal. Putaran terjadwal menjaga perubahan pengguna dan klaim agen lain. Akses dan perubahan produksi, kredensial, migrasi hosted, push, merge remote, serta deploy memerlukan keputusan pemilik untuk tindakan yang spesifik. [Papan koordinasi](docs/AI_COORDINATION.md)

## Memantau kantor agen

Buka [Kantor Agen lokal](http://127.0.0.1:4768/). Jika panel berhenti, jalankan perintah berikut dari root aplikasi.

```powershell
node tools/agent-office/office.mjs serve
```

Klik meja untuk memfilter riwayat. Status muncul saat agen mengirim pembaruan `working`, `checking`, `done`, atau `blocked`. Profil tugas terpantau mengirim pembaruan saat mulai, berpindah tahap, dan selesai. Riwayat lokal disimpan di `tools/agent-office/runtime.local/`, yang diabaikan Git. Gunakan ringkasan aktivitas tanpa data pribadi atau kredensial.

## Pemeriksaan dan perawatan

Gunakan Node 24 sesuai `.nvmrc` dan CI. Dari root aplikasi, jalankan langkah yang sesuai dengan perubahan.

```powershell
npm ci
npm run check
npm run test:browser
```

`npm run check` memeriksa migrasi dan CI, lint, tipe, tes unit/database, serta build. Jalankan `npm ci` ketika perlu memulihkan dependensi. Untuk perubahan sempit, jalankan skenario Playwright yang terkait dan catat layar serta lingkungan yang dipakai. Untuk perubahan data, uji peran yang berwenang dan yang harus ditolak. Cocokkan revisi aplikasi dan versi migrasi kandidat sebelum mengikuti [panduan UAT](docs/PANDUAN_UAT.md) dan [runbook rilis](docs/RUNBOOK_STAGING_DAN_MIGRASI.md).

## Pekerjaan yang sudah dilakukan

- Menyiapkan dan memanggil tiga profil Codex dari sesi CLI. Menambahkan panel kantor animasi lokal, laporan status aktual per agen, dan filter riwayat.
- Meninjau kesiapan UAT lima peran dengan tiga agen. Menyelaraskan panduan dan checklist untuk dokumen sekolah, ekspor CSV/XLSX, sinkronisasi offline, dan lampiran laporan wali.
- Memverifikasi versi lokal sebelumnya dengan **203/203** tes unit, database, dan smoke serta **32/32** tes browser API tiruan. Rincian lingkungan dan hasil terkini ada di [status proyek](docs/PROJECT_STATUS.md).
- Mengaktifkan jadwal pengembangan setiap jam. Pada putaran awal, tiga agen meninjau pengurangan duplikasi cek peran di halaman Tautan akun, kontrak data dan catatan rilis, serta regresi ekspor rekap parsial.
- Mendokumentasikan kontrak RPC `find_school_account`, memperbarui referensi baseline migrasi di papan koordinasi, dan mencocokkan catatan penautan akun dengan revisi deploy yang tercatat.
- Menerapkan `useOwnRole` di halaman Tautan akun pada branch lokal `codex/si-stir-hebat-putaran-awal`. Pemeriksaan izin administrator, penanganan gagal muat, dan reset formulir saat akun berganti dipertahankan. `npm run check` dan 14 tes browser terkait lulus pada worktree tersebut. Checkout utama masih menyimpan pekerjaan yang sedang berlangsung.

## Prioritas berikutnya

Regresi rekap parsial kini memeriksa CSV dan XLSX pada worktree `codex/si-stir-rekap-xlsx`. Tes rekap pada worktree `codex/si-stir-rekap-unmarked` memeriksa hitungan Belum diisi, Alpa, dan Catatan terlihat secara terpisah. Pemeriksaan penuh dan tes browser terkait sudah lulus. Konflik revisi tetap menjadi bagian dari pemeriksaan absensi.

1. UAT lima peran pada kandidat staging yang tervalidasi dengan akun dan data sintetis. Isi tabel **Kandidat pengujian** untuk merekam revisi, target, migrasi, dan kesiapan akun. Skenario A-14 memakai pendaftar sintetis terpisah untuk menguji aktivasi. Catat hasil setiap skenario di [checklist UAT](docs/UAT_CHECKLIST.md).
2. Sederhanakan pembacaan peran secara bertahap dengan `useOwnRole`. Gunakan [pasangan rute SEC-01](docs/PANDUAN_UAT.md#pasangan-rute-sec-01) untuk memeriksa halaman yang terbuka dan yang dibatasi dalam sesi yang sama.
3. Jaga regresi absensi melalui kasus yang sudah diketahui, termasuk data rekap parsial, konflik revisi, dan status belum diisi. Gunakan GR-06 dan G-06 untuk pemeriksaan batas 31/32 hari serta kecocokan ekspor pada data sintetis.

Perbaikan pada worktree `codex/si-stir-rekap-filter` membersihkan galat lama saat kelas atau tanggal diubah. Pemeriksaan penuh dan tes browser terkait telah lulus.

Perbarui halaman ini ketika alur kerja atau cara merawat proyek berubah. Catat hasil tiap putaran di [log implementasi](docs/IMPLEMENTATION_LOG.md) dan angka verifikasi terbaru di [status proyek](docs/PROJECT_STATUS.md).
