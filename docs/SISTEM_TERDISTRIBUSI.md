# Fundamental Sistem Terdistribusi: SI STIR HEBAT

Dibuat 23 Desember 2026. Dokumen ini menerapkan kerangka "Distributed Systems Fundamentals" (partisi jaringan, CAP, konsistensi, replikasi, quorum, konsensus, kunci dan lease, jam dan urutan kejadian, pembuatan ID) pada SI STIR HEBAT. Pertanyaan yang dijawab: **di mana aplikasi ini benar-benar berjalan di lebih dari satu mesin, dan apa yang terjadi saat mesin-mesin itu tidak sepakat?**

Lanjutan dari [SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md) (beban, biaya, stateful/stateless) dan [KOMUNIKASI_LAYANAN.md](KOMUNIKASI_LAYANAN.md). Dokumen ini tidak mengubah keputusan pemilik di [DECISIONS.md](DECISIONS.md).

## 1. Peta mesin yang terlibat

SI STIR HEBAT tidak punya klaster sendiri. Sifat terdistribusinya datang dari **perangkat pengguna yang berjauhan dari satu database**:

```
Ponsel guru (antrean offline, jam perangkat)  ──┐
Ponsel wali / murid                            ├──  internet / Wi-Fi sekolah  ──  CDN (cangkang aplikasi)
Laptop admin / kepala sekolah                 ──┘                              └─  Supabase: Auth + PostgREST + 1 PostgreSQL primer + Storage
```

- **Satu penulis kebenaran:** satu instance PostgreSQL primer. Tidak ada replika baca, tidak ada sharding.
- **Banyak salinan sementara:** state di browser (antrean absensi, token sesi, daftar yang sudah dimuat) dan cangkang aplikasi di service worker.
- Konsekuensinya, masalah terdistribusi yang nyata ada di **tepi** (perangkat dan jaringan sekolah), bukan di pusat data.

## 2. Pemetaan topik

Status: **Ada** (sudah diterapkan dan diuji), **Sebagian** (ada, dengan celah), **Didelegasikan** (ditangani penyedia), **Tidak relevan** (sengaja tidak dipakai).

| Topik slide | Status | Wujud di SI STIR HEBAT | Bukti |
| --- | --- | --- | --- |
| Partisi jaringan dan kegagalan parsial | Ada | Antrean absensi offline; retry hanya untuk galat yang aman diulang | [offline-queue.ts](../src/features/attendance/offline-queue.ts), [retry.ts](../src/lib/api/retry.ts) |
| CAP theorem | Ada (pilihan sadar) | Server memilih **CP**; absensi di perangkat memilih **AP** lalu direkonsiliasi | Bagian 3 |
| Konsistensi kuat vs eventual | Sebagian | Tulis selalu kuat; beberapa bacaan di klien eventual (notifikasi, laporan, pencabutan sesi) | Bagian 4 |
| Model replikasi | Didelegasikan | Supabase mengelola penyimpanan dan backup; aplikasi tidak memakai replika baca | [SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md) bagian 5 |
| Quorum reads & writes | Tidak relevan | Satu primer; tidak ada N/R/W untuk diatur | - |
| Konsensus terdistribusi (Raft, Paxos) | Didelegasikan | Urusan penyedia infrastruktur, bukan aplikasi | - |
| Leader election | Tidak relevan (dipartisi alami) | Satu guru penulis per sesi kelas per tanggal | `unique(class_id,held_on)` di [attendance_core.sql](../supabase/migrations/20261110091137_attendance_core.sql) |
| Kunci terdistribusi dan lease | Ada (bentuk lokal) | Kunci baris pendek `for update` di dalam RPC; JWT sebagai lease 1 jam | Bagian 5 |
| Clock skew dan urutan kejadian | Sebagian | Waktu resmi dari `now()` server; zona waktu WITA sejak migration `20261224100000` (belum di hosted) | Bagian 6 |
| Pembuatan ID terdistribusi | Ada | UUID v4 dari klien sebagai kunci idempoten; UUID server untuk baris biasa | Bagian 7 |
| Logical clocks | Ada (bentuk sederhana) | Kolom `revision` per baris sebagai jam versi | Bagian 6 |

Teknologi pada slide (ZooKeeper, etcd, Cassandra, Raft) **tidak perlu ditambahkan**. Beban puncak sekitar 10 RPS dan data satu sekolah muat di satu instance kecil. Menambah komponen terdistribusi justru menambah titik gagal.

## 3. Partisi jaringan, kegagalan parsial, dan CAP

### Pertanyaan inti: "Apakah tulisan saya sampai?"

Saat guru menekan Simpan di kelas dengan sinyal lemah, ada tiga kemungkinan yang tampak sama dari ponsel: permintaan tidak pernah sampai, permintaan sampai tetapi gagal, atau **permintaan berhasil tetapi jawabannya hilang**. Kemungkinan ketiga yang paling berbahaya karena kirim ulang bisa menggandakan data.

Cara SI STIR HEBAT menanganinya:

1. **Tulis selalu membawa bukti versi atau kunci idempoten.** Setiap perubahan absensi membawa `revision` yang terakhir dilihat; impor, laporan izin wali, dan absensi guru membawa `request_id` dari klien.
2. **Retry hanya untuk galat `retryable`** (jaringan, timeout, server, batas laju), dengan jeda 300 ms sampai 5 detik ditambah jitter 20%. Mutasi tanpa kunci idempoten tidak boleh di-retry ([retry.ts](../src/lib/api/retry.ts)).
3. **Rekonsiliasi saat versi bentrok.** Bila kiriman ulang ditolak `40001`, aplikasi membaca ulang status dan revisi tersimpan per siswa. Siswa yang statusnya sudah sama dianggap tercatat (tulisan pertama sebenarnya sudah masuk), siswa yang revisinya belum berubah dikirim ulang sekali, dan hanya siswa yang memang diubah orang lain yang menjadi `conflict` untuk diputuskan guru ([offline-queue.ts](../src/features/attendance/offline-queue.ts) `syncEntry`). Satu sesi hanya punya satu entri menunggu berisi tanda terbaru.
4. **Tanda yang belum disimpan terikat revisi.** Saat data dimuat ulang, tanda untuk catatan yang baru diubah pengguna lain dilepas dan nama siswanya disebut; tanda lain tetap ada ([attendance-model.ts](../src/features/attendance/attendance-model.ts) `keepMarks`).
5. **Kegagalan sebagian tidak disembunyikan.** Ekspor ditolak bila salah satu pembacaan gagal; daftar yang terpotong diberi tanda lewat sentinel `hasMore` ([TruncationNotice.tsx](../src/components/ui/TruncationNotice.tsx)).

### Pilihan CAP

| Bagian | Saat partisi terjadi | Pilihan |
| --- | --- | --- |
| PostgreSQL + RPC | Permintaan yang tidak sampai gagal; tidak ada dua versi data di server | **CP**: konsisten, tidak tersedia bagi perangkat yang terputus |
| Antrean absensi offline | Guru tetap mencatat di perangkat; tanda "belum tersinkron" | **AP**: tersedia, data di perangkat bisa berbeda dari server untuk sementara |
| Fitur lain (nilai, jurnal, pesan, supervisi) | Simpan gagal dengan pesan jelas; formulir tidak dikosongkan | CP, tanpa antrean |

Pilihan ini tepat: hanya absensi yang terikat waktu nyata (harus dicatat di kelas saat itu juga). Nilai dan jurnal bisa menunggu sinyal.

### Rekonsiliasi antrean offline

- Entri disimpan per akun di `localStorage`, maksimal 50 entri, lalu dikirim ulang lewat RPC yang sama sehingga RLS dan validasi server tetap berlaku.
- `save_attendance` **tidak menolak sesi tanggal lampau**, jadi antrean yang baru terkirim keesokan harinya tetap masuk selama `revision` masih cocok.
- Penulis bersamaan yang nyata: **laporan izin wali** yang disetujui ikut menulis ke catatan absensi dan menaikkan `revision` ([guardian_absence_attendance.sql](../supabase/migrations/20261120050000_guardian_absence_attendance.sql)). Bila guru sedang offline saat itu, antreannya berakhir `conflict`, bukan menimpa diam-diam. Ini perilaku yang benar.

**Celah:**

- Antrean hidup di satu perangkat. Bila ponsel hilang, rusak, atau data browser dihapus sebelum sinkron, catatan itu hilang. Mitigasi praktis: tampilan "belum tersinkron" yang menonjol (sudah ada) dan kebiasaan sinkron sebelum meninggalkan sekolah.
- Halaman absensi harus sudah terbuka saat online, karena sesi dan daftar murid dibuat di server.

## 4. Konsistensi kuat vs eventual

| Data | Model | Batas keterlambatan | Dampak |
| --- | --- | --- | --- |
| Tulis apa pun (absensi, nilai, jurnal) | Kuat (satu primer, transaksi) | 0 | Tidak ada "tulisan hilang" di server |
| Peran pengguna di RLS | Kuat | 0 | Perubahan peran oleh admin berlaku pada permintaan berikutnya |
| Peran yang ditampilkan di UI | Eventual | Sampai halaman dimuat ulang | Menu bisa sempat salah, tetapi server tetap menolak aksi |
| Penghitung notifikasi | Eventual | Paling lama 30 detik ([use-unread-notifications.ts](../src/features/notifications/use-unread-notifications.ts)) | Dapat diterima |
| Laporan absensi multi-permintaan | Eventual antar-permintaan | Selama pemuatan | Sudah diberi catatan "perubahan selama pemuatan dapat terlihat pada waktu berbeda" |
| Pencabutan sesi oleh admin | Eventual | **Sampai 1 jam** | Lihat bagian 5 |
| Cangkang aplikasi di service worker | Eventual | Sampai rilis terambil | Tidak menyimpan respons Supabase, jadi tidak ada data pribadi yang basi ([sw.js](../public/sw.js)) |

Aturan yang dipertahankan: **otorisasi selalu diputuskan di server pada saat permintaan**, sehingga keterlambatan di klien hanya memengaruhi tampilan, tidak memengaruhi siapa yang boleh menulis.

## 5. Kunci dan lease

### Kunci

SI STIR HEBAT tidak butuh kunci terdistribusi (Redis, ZooKeeper) karena semua penulis bertemu di satu database. Dua pola yang dipakai:

| Pola | Dipakai untuk | Alasan |
| --- | --- | --- |
| Kunci baris pendek `select ... for update` di dalam satu RPC | Sesi absensi, catatan absensi, kelas saat pendaftaran murid, guru saat penautan akun | Kunci dilepas saat transaksi selesai (milidetik); tidak ada kunci yang tertinggal bila klien putus |
| Optimistic concurrency (`revision`) | Semua catatan yang diedit lewat UI | Klien bisa offline berjam-jam; kunci pesimistis selama itu tidak mungkin |

Jangan pernah menahan kunci di antara dua permintaan HTTP. Bila satu operasi butuh beberapa langkah, satukan dalam satu RPC.

### Lease: token sesi

Access token Supabase adalah lease: berlaku `jwt_expiry = 3600` detik, lalu diperpanjang dengan refresh token (rotasi aktif, jendela pakai ulang 10 detik, [config.toml](../supabase/config.toml)).

Akibatnya, `admin_revoke_sessions` menghapus `auth.sessions` sehingga refresh berikutnya gagal, tetapi **access token yang sudah terbit tetap diterima sampai kedaluwarsa, paling lama 1 jam**. Ini sudah dicatat di komentar migrasi [security_audit_and_sessions.sql](../supabase/migrations/20261125090100_security_audit_and_sessions.sql).

| Pilihan | Jendela pencabutan | Biaya |
| --- | --- | --- |
| Biarkan (saat ini) | Sampai 1 jam | Tidak ada |
| Turunkan `jwt_expiry` ke 15 menit | Sampai 15 menit | Refresh token 4x lebih sering; tambah beban Auth saat login massal pagi |
| Periksa status akun di RLS untuk aksi sensitif | 0 untuk aksi tersebut | Satu pembacaan tambahan per aksi; harus konsisten di semua fungsi |

RLS membaca peran dari `profiles` pada setiap permintaan, jadi perubahan peran berlaku seketika. Namun RPC penetapan peran admin ([admin_role_assignment.sql](../supabase/migrations/20261122000200_admin_role_assignment.sql)) hanya menerima `principal`, `teacher`, `student`, dan `parent`; belum ada jalur untuk mengembalikan akun ke `pending` atau menonaktifkannya. Jadi untuk ponsel yang hilang, jendela 1 jam saat ini tidak bisa dipersingkat dari aplikasi. Keputusan ada di pemilik; usulan agen: pertahankan 1 jam dan pertimbangkan aksi "bekukan akun" (peran kembali ke `pending` dan sesi dicabut sekaligus) untuk kasus darurat.

## 6. Jam, urutan kejadian, dan zona waktu

### Jam mana yang dipercaya

| Sumber waktu | Dipakai untuk | Bisa dipercaya? |
| --- | --- | --- |
| `now()` di PostgreSQL | `created_at`, `updated_at`, jam absen guru, penentuan "hari ini" | Ya, satu jam untuk semua penulis |
| Jam perangkat | `queuedAt` di antrean offline, salam pagi/siang di beranda | Hanya untuk tampilan; jam ponsel bisa meleset atau sengaja diubah |
| `revision` per baris | Urutan perubahan pada satu catatan | Ya; inilah logical clock aplikasi |

Karena hanya ada satu primer, tidak perlu Lamport clock atau vector clock: urutan transaksi PostgreSQL sudah total. Konsekuensi yang perlu diketahui: catatan dari antrean offline tercatat dengan **waktu sinkron di server**, bukan waktu guru mencatat di kelas. Riwayat perubahan menunjukkan kapan data masuk, bukan kapan murid diamati.

### Temuan: zona waktu WIB dipakai untuk sekolah WITA (diperbaiki 24 Desember 2026)

> Pemilik menetapkan WITA. Tampilan dan batas "hari ini" sudah diganti lewat `src/utils/date.ts` dan migration `20261224100000_school_day_wita`, yang belum diterapkan ke hosted. Uraian di bawah adalah kondisi sebelumnya.

SDN 03 Wonosari berada di Boalemo, Gorontalo, yang memakai **WITA (UTC+8, `Asia/Makassar`)**. Seluruh kode memakai **`Asia/Jakarta` (WIB, UTC+7)**:

- Migrasi: penentuan "hari ini" untuk sesi absensi, jurnal, tugas, kiriman tugas, asesmen, 7 Kebiasaan, laporan izin wali, dan absensi guru (15 tempat, mis. [attendance_core.sql](../supabase/migrations/20261110091137_attendance_core.sql) baris 81).
- UI: semua format tanggal dan jam, termasuk label "WIB" di [AssessmentHistory.tsx](../src/features/academic/AssessmentHistory.tsx).

Dampak:

1. **Jam yang ditampilkan mundur 1 jam** dari jam dinding sekolah. Guru yang absen pukul 07.00 WITA melihat "06.00".
2. **"Hari ini" di server berganti pukul 01.00 WITA**, bukan 00.00. Catatan 7 Kebiasaan atau laporan izin antara 00.00 dan 01.00 WITA masuk ke tanggal kemarin. Selama jam sekolah tanggalnya tetap benar.
3. Dokumen sendiri tidak konsisten: [SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md) menulis jam sekolah dalam WITA.

Belum ada keputusan pemilik tentang zona waktu. Perbaikan bila disetujui:

- Migrasi baru yang mengganti fungsi-fungsi tersebut ke `Asia/Makassar` (migrasi lama tidak diedit karena sudah diterapkan di hosted).
- Satu konstanta zona waktu di frontend menggantikan string yang tersebar.
- Uji batas tengah malam di suite PGlite untuk kedua sisi.
- Data yang sudah ada tidak perlu diubah: kolom `timestamptz` menyimpan UTC; hanya tampilan dan batas hari yang bergeser.

Sebaiknya diputuskan **sebelum data sekolah asli masuk**, bersamaan dengan keputusan region.

## 7. Pembuatan ID

| Sumber | Jumlah pemakaian | Dipakai untuk |
| --- | --- | --- |
| `crypto.randomUUID()` di klien | 17 | `request_id` idempoten (impor absensi, laporan izin wali, absen dan koreksi absen guru), ID entri antrean offline |
| `gen_random_uuid()` di server | 41 | Kunci primer baris biasa |
| `generated always as identity` | 6 | Tabel event dan audit append-only (mis. `security_audit_events`, `profile_role_changes`), yang hanya ditulis oleh fungsi server |

ID dari klien adalah inti idempotensi: ID dibuat **sebelum** permintaan dikirim, sehingga kiriman ulang membawa ID yang sama dan kolom `unique` di server menolak duplikat. UUID v4 tidak butuh koordinasi antarperangkat, jadi tidak perlu generator terpusat seperti Snowflake.

Catatan: UUID v4 acak membuat sisipan indeks B-tree tersebar. Pada ~0,7 juta baris per tahun ini tidak berarti. Pertimbangkan UUID v7 (berurut waktu) hanya bila tabel event melewati puluhan juta baris.

## 8. Ringkasan dan tindakan

**Prinsip utama slide berlaku penuh di sini:** sistem terdistribusi harus menangani kegagalan, keterlambatan, dan informasi yang saling bertentangan. Untuk SI STIR HEBAT, ketiganya muncul di tepi (ponsel guru dan Wi-Fi sekolah), dan sudah ditangani dengan idempotensi, `revision`, retry terbatas, dan rekonsiliasi antrean. Tidak ada alasan menambah konsensus, quorum, atau kunci terdistribusi.

| No | Temuan | Tindakan | Pemilik |
| --- | --- | --- | --- |
| 1 | Zona waktu WITA (selesai di kode) | Terapkan migration `20261224100000_school_day_wita` ke hosted sebelum frontend | Agen, atas persetujuan pemilik |
| 2 | Pencabutan sesi baru berlaku penuh setelah sampai 1 jam, dan belum ada cara membekukan akun | Pilih: biarkan + tambah aksi "bekukan akun", atau turunkan `jwt_expiry` | Pemilik memutuskan, agen mengerjakan |
| 3 | Antrean offline hanya ada di satu perangkat | Pertahankan peringatan "belum tersinkron"; tambahkan ke panduan guru: sinkron sebelum pulang | Agen (dokumen) |
| 4 | Riwayat mencatat waktu sinkron, bukan waktu pengamatan | Bila dibutuhkan untuk bukti, kirim `queuedAt` sebagai keterangan, bukan sebagai waktu resmi | Agen, keputusan pemilik |
| 5 | Pola baru yang menulis data dari klien | Wajib membawa `request_id` dari klien atau `revision`; retry hanya lewat `denganRetry` | Semua agen |
