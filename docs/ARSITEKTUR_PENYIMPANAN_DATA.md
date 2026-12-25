# Arsitektur penyimpanan data SI STIR HEBAT

Status: kajian, 23 Desember 2026. Disusun dari migrasi, kode, dan dokumen di repo.

Dokumen ini menerapkan kerangka "Databases & Storage Architecture" (cara menyimpan, membaca, dan memperbarui data dengan benar) pada SI STIR HEBAT. Setiap topik dijawab dengan tiga hal: apa yang sudah dipakai, buktinya di repo, dan celah yang tersisa.

Dokumen ini tidak mengulang rincian yang sudah ada. Peta tabel, konvensi kolom, dan batas transaksi ada di [ARSITEKTUR_DATABASE.md](ARSITEKTUR_DATABASE.md). Estimasi ukuran dan beban ada di [SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md). Permukaan layanan backend ada di [ARSITEKTUR_BACKEND.md](ARSITEKTUR_BACKEND.md). Keputusan pemilik di [DECISIONS.md](DECISIONS.md) tetap berlaku bila berbeda.

Label status:

- **Ada**: sudah diterapkan di migrasi atau kode dan diuji.
- **Celah**: kebutuhan nyata yang belum punya jalur.
- **Belum perlu**: teknik yang sengaja tidak dipakai pada ukuran satu sekolah, beserta pemicunya.

## Ringkasan

| No | Topik | Status | Pilihan di SI STIR HEBAT |
| --- | --- | --- | --- |
| 1 | SQL vs NoSQL | Ada | Satu PostgreSQL relasional (Supabase); `jsonb` hanya untuk payload audit dan pengaturan |
| 2 | Pemodelan data dan pola akses | Ada | Tabel per domain, dimulai dari layar dan RLS, bukan dari entitas abstrak |
| 3 | Normalisasi vs denormalisasi | Ada | Normal untuk master data; snapshot identitas dan array kebiasaan untuk histori dan editor harian |
| 4 | Indeks dan optimasi kueri | Ada, satu celah | Semua FK berindeks, indeks unik parsial; daftar dibatasi `limit`/paging |
| 5 | ACID | Ada | Perubahan + audit + notifikasi dalam satu transaksi RPC/trigger |
| 6 | Level isolasi transaksi | Ada | READ COMMITTED bawaan, ditambah kunci untuk kasus write skew |
| 7 | Optimistic vs pessimistic locking | Ada | Keduanya, dengan aturan pemilihan yang jelas |
| 8 | MVCC dan konkurensi | Ada | Pembaca tidak memblokir penulis; tulis terpartisi alami per kelas/tanggal |
| 9 | Connection pooling | Ada | Browser lewat PostgREST/Supavisor; tidak ada koneksi Postgres langsung di kode |
| 10 | Object, block, dan file storage | Ada | Biner di tiga bucket privat; metadata dan izin di PostgreSQL |
| 11 | Full-text search dan inverted index | Belum perlu, satu celah | Pencarian di browser atau email persis; tidak ada `tsvector`/`pg_trgm` |
| 12 | Pelajaran utama | | Database dipilih dari cara data diakses, diperbarui, dan dilindungi |

## 1. SQL vs NoSQL

**Pilihan: SQL (PostgreSQL di Supabase).** Data sekolah sangat relasional: siswa terdaftar di kelas, kelas punya penugasan guru, absensi mengacu ke peserta sesi, nilai mengacu ke asesmen. Kebutuhan utamanya adalah kebenaran dan kontrol akses per baris, bukan skala tulis.

| Kebutuhan | Kenapa SQL menang di sini |
| --- | --- |
| Data anak hanya untuk peran berwenang | RLS PostgreSQL menegakkan izin di setiap baris, apa pun jalur aksesnya. Store NoSQL umum membutuhkan lapisan otorisasi terpisah |
| Satu perubahan menyentuh beberapa tabel (absensi + audit + notifikasi) | Transaksi ACID multi-tabel |
| Rekap dan laporan (rapor, rekap absensi, ringkasan kebiasaan) | `JOIN` dan agregat di server lewat RPC |
| Aturan bisnis (satu sesi per kelas per tanggal, satu kelas aktif per siswa) | Constraint unik dan CHECK, bukan kode klien |

**Tempat `jsonb` dipakai:** payload tabel audit `*_events` (bentuk sebelum/sesudah berbeda per tabel), nilai pengaturan, dan hasil RPC gabungan. Aturannya: `jsonb` untuk data yang hanya dibaca utuh dan tidak difilter. Kolom yang difilter, di-join, atau dibatasi RLS harus berupa kolom biasa.

**Belum perlu:** database dokumen, key-value, atau graf terpisah (logo di slide seperti MongoDB, Cassandra, Neo4j). Tidak ada pola akses yang tidak bisa dilayani PostgreSQL dengan baik pada ~10 RPS puncak. Menambah penyimpanan kedua berarti dua tempat untuk RLS, backup, dan retensi data anak.

## 2. Pemodelan data dan pola akses

Skema dibangun dari pertanyaan yang diajukan layar, lalu diberi indeks dan RLS untuk pertanyaan itu.

| Pola akses (layar) | Bentuk model | Bukti |
| --- | --- | --- |
| Guru membuka absensi kelas hari ini | Satu `attendance_sessions` per kelas + tanggal, roster disalin ke `attendance_records` saat sesi dibuat | Unik `(class_id, session_date)`; [attendance_core](../supabase/migrations/20261110091137_attendance_core.sql) |
| Wali mengisi 7 Kebiasaan anak per hari | Satu baris per siswa per tanggal, tujuh indikator dalam satu array | Unik `(student_id, record_date)`; [student_habits](../supabase/migrations/20261114000139_student_habits.sql) |
| Wali melihat absensi anaknya | RPC `guardian_attendance` membaca melalui relasi wali-anak | Satu permintaan, bukan beberapa tabel dari klien |
| Beranda tiap peran | RPC `dashboard_overview` mengagregasi di server | [dashboard_overview](../supabase/migrations/20261120044500_dashboard_overview.sql) |
| Riwayat perubahan untuk audit | Tabel append-only `*_events` per domain + view `audit_log` | Grant tanpa UPDATE/DELETE |

Aturan yang perlu dijaga saat menambah fitur: tulis dulu kueri yang akan dijalankan layar (filter, urutan, batas), baru tentukan tabel, kunci unik, dan indeks.

## 3. Normalisasi vs denormalisasi

**Normal (3NF) untuk master data:** `students`, `teachers`, `school_classes`, `subjects`, `teacher_assignments`. Satu fakta disimpan di satu tempat dan dirujuk lewat FK.

**Denormalisasi yang disengaja:**

| Bentuk | Contoh | Alasan |
| --- | --- | --- |
| Snapshot identitas | `student_name`, `student_code`, nama mapel/kelas disalin ke baris absensi, asesmen, dan nilai | Rapor dan rekap tahun lalu harus menampilkan identitas saat itu, walaupun nama atau kelas siswa diganti kemudian. Ini histori, bukan cache |
| Array tetap | `habit_records.habits boolean[7]`, posisi dipetakan oleh `habit_catalog.sort_order` | Editor harian membaca dan menulis tujuh indikator sekaligus. Satu baris per hari menggantikan tujuh baris dan menjaga validasi guru tetap atomik |
| Roster disalin ke sesi | Peserta `attendance_records` dibuat saat sesi dibuka | Absensi tanggal lampau tidak berubah bila siswa pindah kelas |

**Batasnya:** snapshot hanya diisi oleh trigger/RPC di server, tidak pernah oleh klien. Belum ada tabel ringkasan atau materialized view untuk performa. Rekap dihitung saat diminta dan cukup cepat pada ukuran data ini (lihat bagian 4).

## 4. Indeks dan optimasi kueri

**Ada:**

- Semua FK memiliki indeks pendamping ([foreign_key_indexes](../supabase/migrations/20261125090000_foreign_key_indexes.sql)).
- Indeks parsial (`... WHERE`) untuk aturan seperti satu kelas aktif per siswa per tahun dan pencarian baris aktif saja. Sekitar 11 indeks parsial di migrasi.
- `request_id` unik untuk idempotensi, sekaligus berfungsi sebagai indeks pencarian retry.
- Fungsi pembantu RLS ditandai `stable` dan memakai `(select auth.uid())` agar dievaluasi sekali per kueri, bukan per baris.
- Daftar di klien selalu dibatasi `limit`/`range`; PostgREST juga memotong di `max_rows = 1000` ([config.toml](../supabase/config.toml)).
- Jumlah permintaan per halaman ditekan lewat RPC gabungan, karena di 4G setiap RTT lebih mahal daripada kueri itu sendiri.

**Aturan tinjau indeks:** advisor "unused index" wajar selama produksi belum berisi data. Jangan menghapus indeks sebelum satu semester pemakaian nyata, lalu tinjau dengan `pg_stat_user_indexes` dan `EXPLAIN (ANALYZE, BUFFERS)` pada kueri lambat dari Reports.

**Sudah ditandai (dicek 24 Des 2026): daftar akun menunggu terpotong.** `SchoolAccounts.tsx` kini menampilkan pemberitahuan lewat `hasMore`; pencarian dan halaman di RPC masih usulan. Uraian awal: RPC `list_pending_school_accounts` mengembalikan paling banyak 200 akun terlama (`limit 200`, [account_two_step_verification](../supabase/migrations/20261126100000_account_two_step_verification.sql)). Halaman Akun lalu menyaring daftar itu di browser ([SchoolAccounts.tsx:71](../src/features/school/SchoolAccounts.tsx#L71)). Saat peluncuran, ratusan wali bisa mendaftar dalam beberapa hari. Bila lebih dari 200 akun menunggu, admin mencari nama yang tidak ada di 200 baris pertama dan mendapat hasil kosong, tanpa tahu daftarnya terpotong. Ini melanggar aturan proyek "daftar terpotong selalu diberi tanda". Perbaikan minimal tanpa migrasi: tampilkan pemberitahuan bila hasil berisi tepat 200 baris. Perbaikan penuh: RPC menerima parameter pencarian dan halaman, lalu mengembalikan sentinel `hasMore`.

## 5. ACID

| Sifat | Cara dipenuhi | Contoh |
| --- | --- | --- |
| Atomicity | Satu RPC = satu transaksi; perubahan, audit, dan notifikasi berhasil atau gagal bersama | Perubahan kelompok absensi, penetapan peran + `profile_role_changes`, pencabutan sesi |
| Consistency | FK, CHECK, unik, unik parsial, dan trigger guard | Status hanya dari daftar CHECK; trigger `habits_guard` membatasi kolom per peran |
| Isolation | Bagian 6 dan 7 | |
| Durability | WAL PostgreSQL di Supabase | **Celah (Pemilik):** backup harian dan uji restore belum terbukti; paket Free tidak memiliki backup harian. Lihat [SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md) bagian 4 |

Catatan: PostgREST menjalankan setiap permintaan dalam transaksinya sendiri. Dua panggilan berurutan dari browser **bukan** satu transaksi. Karena itu setiap operasi yang harus atomik lintas tabel dibuat sebagai RPC, bukan beberapa `insert` dari klien.

## 6. Level isolasi transaksi

Tidak ada migrasi yang mengubah level isolasi, jadi semua transaksi berjalan di **READ COMMITTED**, bawaan PostgreSQL. Di level ini setiap pernyataan melihat data yang sudah di-commit saat pernyataan itu dimulai. Untuk sebagian besar alur ini cukup, karena constraint unik menangkap tulis ganda.

Satu anomali tetap mungkin terjadi di READ COMMITTED (bahkan di REPEATABLE READ): **write skew**. Contohnya pemeriksaan benturan jadwal. Dua admin menyimpan dua jadwal yang bertabrakan pada saat bersamaan. Masing-masing memeriksa "apakah ada jadwal yang tumpang tindih?", sama-sama melihat tidak ada, lalu sama-sama menyisipkan. Tidak ada constraint unik yang bisa menangkap ini karena barisnya berbeda.

Solusi yang dipakai: `pg_advisory_xact_lock(20261112, 1)` sebelum pemeriksaan benturan di [lesson_schedules.sql:77](../supabase/migrations/20261113000504_lesson_schedules.sql#L77) dan [schedule_proposals.sql:65](../supabase/migrations/20261113061010_schedule_proposals.sql#L65). Kunci ini membuat penyimpanan jadwal berjalan satu per satu dan dilepas otomatis saat transaksi selesai. Pada volume perubahan jadwal sekolah (beberapa kali per semester), antrean ini tidak terasa.

Alternatif yang **belum perlu**: `SERIALIZABLE` (butuh retry di setiap pemanggil) atau `EXCLUDE USING gist` dengan `btree_gist` untuk rentang waktu. Pertimbangkan `EXCLUDE` bila jadwal mulai diubah massal atau oleh banyak guru sekaligus.

## 7. Optimistic vs pessimistic locking

Keduanya dipakai. Aturan pemilihannya:

| | Optimistic (`revision`) | Pessimistic (`SELECT ... FOR UPDATE`, advisory lock) |
| --- | --- | --- |
| Kapan | Pengguna membuka formulir, berpikir, lalu menyimpan (detik sampai menit) | Pemeriksaan dan perubahan di dalam satu RPC (milidetik) |
| Cara | Klien mengirim revisi yang dibacanya. Bila sudah berubah, server menolak dengan `40001` dan UI meminta muat ulang | Baris dikunci sampai transaksi selesai, sehingga pembaca-lalu-penulis lain menunggu |
| Bukti | Kolom `revision` dan galat `40001` di 14 migrasi (absensi, jadwal, kebiasaan, modul, dokumen, dan lainnya) | `FOR UPDATE` sebagai kunci baris di 11 migrasi, antara lain [attendance_core](../supabase/migrations/20261110091137_attendance_core.sql), [academic_assessments](../supabase/migrations/20261111234856_academic_assessments.sql), [teacher_attendance_with_approval](../supabase/migrations/20261120042600_teacher_attendance_with_approval.sql), [guardian_absence_attendance](../supabase/migrations/20261120050000_guardian_absence_attendance.sql), [student_data_change_requests](../supabase/migrations/20261129120000_student_data_change_requests.sql); ditambah advisory lock jadwal |
| Kenapa tidak sebaliknya | Mengunci baris selama pengguna mengisi formulir di ponsel akan menggantung bila sinyal putus | Revisi tidak cukup untuk "cek status lalu ubah" di dalam RPC; kunci singkat lebih sederhana dan tidak butuh retry |

Aturan untuk fitur baru: formulir yang bisa dibuka dua orang memakai `revision`; RPC yang membaca status lalu memutuskan (persetujuan, keputusan kepala sekolah, penerapan koreksi) mengunci baris itu dengan `FOR UPDATE` di awal.

## 8. MVCC dan kontrol konkurensi

PostgreSQL menyimpan beberapa versi baris (MVCC). Dampaknya bagi aplikasi ini:

- **Pembaca tidak pernah memblokir penulis.** Wali yang membuka rekap absensi tidak menahan guru yang sedang menyimpan absensi kelas pada jam sibuk 07.00-07.30.
- **Konflik tulis jarang secara alami.** Satu sesi absensi per kelas per tanggal ditulis oleh satu guru; satu baris kebiasaan per siswa per hari diisi oleh walinya. Data terpartisi oleh pemiliknya.
- **Biaya MVCC adalah baris mati.** Setiap `UPDATE` meninggalkan versi lama sampai autovacuum membersihkannya. Tabel yang paling sering diperbarui adalah `attendance_records` dan `notifications` (tanda baca). Pada ~0,7 juta baris per tahun, autovacuum bawaan Supabase cukup. Pantau bloat di Reports setelah satu semester.
- **Tabel audit append-only** (`*_events`) hanya menerima `INSERT`, jadi tidak menghasilkan baris mati.

## 9. Connection pooling

- Browser tidak pernah membuka koneksi PostgreSQL. Semua akses lewat HTTP ke PostgREST/RPC dengan JWT pengguna ([supabase.ts](../src/lib/supabase.ts)). PostgREST memakai pool koneksinya sendiri, sehingga 500 pengguna tidak berarti 500 koneksi database.
- Tidak ada skrip di `scripts/` atau `tools/` yang membuka koneksi Postgres langsung.
- `supabase/config.toml` mengatur pooler lokal (`default_pool_size = 20`, `max_client_conn = 100`). Ini nilai pengembangan lokal, bukan produksi.

**Aturan bila nanti ada Edge Function atau skrip server:** pakai URL pooler Supavisor mode **transaction** (port 6543), bukan koneksi langsung (port 5432). Fungsi serverless membuka banyak koneksi berumur pendek, dan koneksi langsung cepat menghabiskan batas `max_connections` compute kecil. Mode transaction tidak mendukung prepared statement tingkat sesi, jadi matikan prepared statement di driver.

## 10. Object, block, dan file storage

| Jenis | Dipakai untuk | Di SI STIR HEBAT |
| --- | --- | --- |
| Object storage | Berkas utuh yang ditulis sekali, dibaca berkali-kali | Supabase Storage: `class-material-files`, `supervision-evidence`, `school-documents`, semuanya privat dengan `file_size_limit` dan `allowed_mime_types` di bucket |
| Block storage | Disk database | Dikelola Supabase di bawah PostgreSQL; tidak disentuh aplikasi |
| File storage (sistem berkas bersama) | Server yang berbagi folder | Tidak dipakai; tidak ada server aplikasi |

**Pola yang dipakai:** biner di bucket, sedangkan metadata (pemilik, versi, status review, tahap supervisi) di PostgreSQL. Kebijakan `storage.objects` mengizinkan akses berkas hanya bila pengguna boleh membaca baris induknya. Jadi satu sumber izin, yaitu RLS tabel. Jangan menyimpan biner di kolom `bytea` atau base64 di `jsonb`: itu membengkakkan database, backup, dan egress PostgREST.

**Celah (Pemilik):** backup database Supabase tidak mencakup isi bucket. Uji pemulihan harus mencakup salinan berkas Storage secara terpisah ([RUNBOOK_STAGING_DAN_MIGRASI.md](RUNBOOK_STAGING_DAN_MIGRASI.md)).

**Celah (Agen, kecil):** belum ada kompresi gambar di perangkat sebelum unggah. Ini pengungkit termurah untuk Storage dan egress, yang merupakan komponen biaya terbesar ([SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md) bagian 2).

## 11. Full-text search dan inverted index

**Saat ini tidak ada pencarian teks di server.** Tidak ada `tsvector`, indeks GIN untuk teks, atau `pg_trgm`. Pencarian dilakukan dengan dua cara:

- Penyaringan di browser atas daftar yang sudah dimuat, mis. [SchoolAccounts.tsx:71](../src/features/school/SchoolAccounts.tsx#L71) dan pencarian layanan di Pusat Layanan admin.
- Kecocokan persis, mis. `find_school_account` mencari email persis (bukan sebagian) agar admin tidak bisa menelusuri daftar akun ([admin_account_lookup](../supabase/migrations/20261201100000_admin_account_lookup.sql)).

Ini benar untuk ukuran sekarang, **dengan satu syarat:** daftar yang disaring harus lengkap atau diberi tanda bila terpotong (lihat celah di bagian 4).

**Belum perlu, dengan pemicu yang jelas.** Inverted index (GIN atas `tsvector`) mempercepat pencarian kata di teks panjang. Pertimbangkan bila salah satu terjadi:

| Pemicu | Teknik yang disarankan |
| --- | --- |
| Arsip pengumuman, materi, atau dokumen sekolah melewati beberapa ratus baris dan pengguna meminta pencarian isi | Kolom `tsvector` hasil generate + indeks GIN, konfigurasi `simple` atau `indonesian` (cek ketersediaan dengan `\dF` di project) |
| Pencarian nama siswa atau akun yang toleran salah ketik | `pg_trgm` + indeks GIN pada nama |
| Pencarian lintas domain dengan peringkat | Masih di PostgreSQL. Mesin pencari terpisah (Elasticsearch dan sejenisnya) tidak sebanding untuk satu sekolah dan menambah salinan data anak di luar RLS |

Setiap pencarian di server harus tetap lewat tabel ber-RLS atau RPC yang memeriksa peran, agar hasil pencarian tidak membocorkan baris yang tidak boleh dilihat.

## 12. Pelajaran utama

> Pilih database berdasarkan cara data diakses, diperbarui, dan dilindungi.

Untuk SI STIR HEBAT ketiganya menunjuk ke satu PostgreSQL:

- **Diakses:** sebagian besar baca per kelas, per anak, atau per guru, dengan rekap di server. Relasional dengan indeks FK sudah tepat.
- **Diperbarui:** tulis kecil, terpartisi per pemilik, sering dari ponsel dengan sinyal buruk. Jawabannya `request_id` idempoten, `revision` untuk formulir, dan kunci singkat di dalam RPC.
- **Dilindungi:** data anak. RLS di setiap tabel, bucket privat yang mengikuti baris induk, audit append-only. Menambah penyimpanan kedua akan menggandakan permukaan yang harus dilindungi.

## Tindakan

| No | Celah | Tindakan | Pemilik |
| --- | --- | --- | --- |
| 1 | Backup DB dan Storage belum terbukti | Naik ke Supabase Pro, uji restore database **dan** salinan bucket ke staging | Pemilik |
| 2 | Daftar akun menunggu dibatasi 200 (tanda sudah ada) | RPC dengan parameter pencarian + halaman + `hasMore` | Agen |
| 3 | Gambar diunggah tanpa kompresi | Kompres gambar di perangkat sebelum unggah (PDF dibiarkan) | Agen |
| 4 | Indeks belum diuji dengan data nyata | Setelah satu semester: tinjau `pg_stat_user_indexes`, kueri lambat, dan bloat tabel `attendance_records`/`notifications` | Agen, data dari Pemilik |
| 5 | Edge Function di masa depan | Wajib memakai pooler mode transaction; tulis di kontrak saat fungsi pertama dibuat | Agen |
| 6 | Pencarian teks | Tidak dikerjakan sampai pemicu di bagian 11 terpenuhi | |
