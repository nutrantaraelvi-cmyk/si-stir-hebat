# Arsitektur dan Pola Desain: SI STIR HEBAT

Dibuat 23 Desember 2026. Dokumen ini melengkapi [SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md). Isinya memeriksa daftar pola "Architecture & Design Patterns" satu per satu terhadap kode SI STIR HEBAT: apakah pola itu sudah dipakai, di mana buktinya, dan apa keputusannya.

Angka beban (sekitar 10 RPS puncak, satu sekolah, satu PostgreSQL) diambil dari [SYSTEM_DESIGN_FUNDAMENTALS.md §2](SYSTEM_DESIGN_FUNDAMENTALS.md#2-estimasi-kasar-back-of-the-envelope) dan tidak diulang di sini. Struktur modul ada di [ARSITEKTUR_APLIKASI.md](ARSITEKTUR_APLIKASI.md). Dokumen ini tidak mengubah keputusan pemilik di [DECISIONS.md](DECISIONS.md).

**Prinsip yang dipakai:** pilih arsitektur paling sederhana yang memenuhi kebutuhan bisnis dan teknis. Pola hanya ditambahkan bila ada masalah nyata yang tidak bisa diselesaikan dengan yang sudah ada.

## Ringkasan

| Pola | Status | Keputusan |
| --- | --- | --- |
| Monolithic architecture | Dipakai (satu SPA + satu backend Supabase) | Pertahankan |
| Modular monolith | Sebagian | Pertahankan dan rapikan batas modul |
| Microservices | Tidak dipakai | Jangan dipakai |
| Event-driven architecture | Dipakai di dalam database (trigger) | Pertahankan |
| Service boundaries dan data ownership | Sebagian | Tutup dua celah (akses data di komponen, berkas yatim) |
| Distributed transactions | Hanya antara PostgreSQL dan Storage | Tangani dengan kompensasi, bukan 2PC |
| Saga pattern | Dipakai skala kecil (unggah dokumen sekolah) | Pertahankan, tambah penyapu berkas yatim |
| Transactional outbox | Dipakai secara efektif (tabel `notifications`) | Jadikan dasar integrasi WhatsApp bila disetujui |
| Change Data Capture (CDC) | Tidak dipakai | Tetap polling |
| Orchestration vs choreography | Keduanya, dengan batas jelas | Pertahankan pembagian |
| CQRS | Bentuk ringan saja | Jangan dibuat penuh |
| Event sourcing | Tidak dipakai (tabel `*_events` adalah audit) | Jangan dipakai |
| Two-phase commit (2PC) | Tidak dipakai | Jangan dipakai |
| Message broker (Kafka, RabbitMQ, dsb.) | Tidak dipakai | Jangan dipakai |

## 1. Monolith dan modular monolith

**Monolith:** satu unit yang di-deploy bersama. **Modular monolith:** tetap satu unit, tetapi dibagi menjadi modul per domain dengan batas dan kontrak yang jelas.

SI STIR HEBAT adalah modular monolith di dua sisi:

| Sisi | Unit deploy | Modul domain |
| --- | --- | --- |
| Frontend | Satu SPA React di CDN | `src/features/<domain>/` (attendance, academic, learning, komunikasi, notifications, parents, school-documents, student-habits, supervision, dan lainnya) |
| Backend | Satu project Supabase (Auth, PostgREST, PostgreSQL, Storage) | Kelompok tabel per domain, 56 migrasi, RLS per tabel, 38 fungsi `public.*`, skema `school_private` untuk fungsi internal |

**Celah batas modul.** Kontrak di [ARSITEKTUR_APLIKASI.md](ARSITEKTUR_APLIKASI.md) menempatkan akses data di `features/<domain>/api`. Saat ini baru enam domain yang punya folder `api/` (attendance untuk absensi guru, komunikasi, notifications, parents, school-documents, student-habits). Sebanyak **35 berkas** masih memanggil `supabase.from(...)` atau `client.from(...)` langsung dari komponen atau dari `api.ts` di akar fitur, misalnya `features/attendance/Attendance.tsx`, `features/academic/Assessments.tsx`, `features/learning/ClassMaterials.tsx`, `app/Dashboard.tsx`, dan `components/auth/use-own-role.ts`.

Dampaknya: nama kolom dan tabel tersebar, sulit diuji tanpa browser, dan pembacaan yang sama (misalnya peran pengguna) terulang di beberapa komponen.

**Keputusan:** pertahankan modular monolith. Pindahkan akses data per domain ke `features/<domain>/api` secara bertahap, satu domain per perubahan, dimulai dari absensi murid dan peran pengguna karena paling sering dibuka.

## 2. Microservices

**Definisi:** layanan kecil yang di-deploy terpisah, masing-masing memiliki database sendiri, dan berkomunikasi lewat jaringan.

**Status:** tidak dipakai.

**Keputusan:** jangan dipakai. Microservices menyelesaikan masalah tim besar yang perlu rilis independen dan beban yang perlu diskalakan per layanan. SI STIR HEBAT punya satu sekolah, sekitar 10 RPS puncak, dan tim kecil. Memecah layanan justru menciptakan masalah yang sekarang tidak ada: transaksi lintas layanan, konsistensi akhir, latensi jaringan antarlayanan, dan biaya operasional beberapa server. Otorisasi berbasis RLS juga hanya bekerja bila data berada di satu PostgreSQL.

## 3. Event-driven architecture dan choreography

**Definisi:** komponen bereaksi terhadap kejadian (event) tanpa dipanggil langsung oleh pembuat kejadian. **Choreography:** tidak ada pengatur pusat; setiap komponen tahu sendiri harus bereaksi terhadap event apa.

**Status:** dipakai, di dalam PostgreSQL.

Bukti:

- Trigger `AFTER` pada tabel bisnis memanggil `school_private.notify_school_event()`, misalnya `announcement_notification`, `school_document_notification`, `teaching_module_notification`, `supervision_notification`, `absence_report_notification`, dan `communication_notification` ([20261120041306_notification_event_fanout.sql:27](../supabase/migrations/20261120041306_notification_event_fanout.sql#L27), baris 95-106).
- Trigger lain dengan pola sama: `assessment_published_notification`, `class_material_notification`, `habit_record_notification`, `task_feedback_notification`, `schedule_proposal_notification`, `teacher_attendance_correction_notification`.
- Trigger audit (`*_audit`) mencatat perubahan ke tabel `*_events` dan `security_audit_events`.

Fitur yang menulis data bisnis (misalnya guru menerbitkan nilai) tidak tahu siapa yang perlu diberi tahu. Trigger yang bereaksi. Inilah choreography, tetapi berjalan di dalam satu transaksi database, bukan lewat jaringan.

**Keputusan:** pertahankan. Choreography lewat trigger cocok untuk efek samping seperti notifikasi dan audit. Jangan pakai untuk alur bisnis yang punya urutan tahap (lihat bagian 6).

## 4. Service boundaries dan data ownership

**Definisi:** setiap data punya satu pemilik yang berhak menulisnya, dan pihak lain hanya mengakses lewat kontrak pemilik itu.

**Yang sudah baik:**

| Data | Pemilik tulis | Cara ditegakkan |
| --- | --- | --- |
| Peran pengguna | Administrator lewat RPC | Peran tidak pernah diambil dari input pengguna; perubahan dicatat di `profile_role_changes` |
| Absensi murid | Guru kelas lewat `record_attendance` dan `import_attendance` | RLS + RPC `SECURITY DEFINER` yang memeriksa penugasan guru |
| Relasi wali-anak | Administrator, setelah verifikasi | `parent_student_relationships` + `account_relationship_events` |
| Notifikasi | Hanya fungsi internal `school_private.emit_notification` | Pengguna tidak bisa menyisipkan notifikasi untuk orang lain |
| Berkas | Path Storage diawali ID baris induk | Policy `storage.objects` memeriksa baris induk |

**Celah:**

1. **Akses data di komponen** (bagian 1). Batas modul frontend belum tegas.
2. **Berkas yatim di Storage.** Lampiran materi, lampiran laporan wali, dan bukti supervisi ([Attachments.tsx](../src/components/ui/Attachments.tsx), [SupervisionEvidence.tsx](../src/features/supervision/SupervisionEvidence.tsx)) disimpan di folder `<id_induk>/...` tanpa baris database per berkas. Migrasi hanya memberi izin hapus (`*_delete on storage.objects`). Tidak ditemukan mekanisme yang menghapus berkas ketika baris induknya dihapus atau masa retensinya habis. Akibatnya Storage terus tumbuh, dan retensi 1 tahun ajaran untuk komunikasi dan bukti supervisi ([DECISIONS.md](DECISIONS.md) D12) belum bisa ditegakkan untuk berkas.

**Keputusan:** tutup celah 2 dengan penyapu berkas yatim (lihat bagian 5), sekaligus menjadi alat penegakan retensi berkas.

## 5. Distributed transactions dan saga

**Distributed transaction:** satu operasi bisnis yang menulis ke lebih dari satu sistem penyimpanan. **Saga:** urutan langkah lokal; bila satu langkah gagal, langkah sebelumnya dibatalkan dengan aksi kompensasi.

Hampir semua operasi SI STIR HEBAT menulis ke satu PostgreSQL, jadi atomisitas cukup dengan transaksi biasa di dalam RPC. Satu-satunya batas lintas sistem adalah **PostgreSQL + Storage**: keduanya tidak bisa berada dalam satu transaksi.

Untuk dokumen sekolah, kode sudah menerapkan saga kecil dengan kompensasi:

| Operasi | Langkah | Kompensasi bila gagal | Bukti |
| --- | --- | --- | --- |
| Unggah dokumen baru | 1. Sisipkan draf di `school_documents` 2. Unggah berkas | RPC `discard_unuploaded_school_document_draft` menghapus draf (dengan cek revisi) | [school-documents/api/index.ts:107-116](../src/features/school-documents/api/index.ts#L107-L116) |
| Tambah versi | 1. Unggah berkas 2. Perbarui baris dengan cek revisi | Hapus berkas yang baru diunggah | [school-documents/api/index.ts:128-137](../src/features/school-documents/api/index.ts#L128-L137) |

Bila kompensasi juga gagal, pengguna diberi pesan untuk menghubungi operator. Ini jujur, tetapi menyisakan satu celah: **saga ini dijalankan di browser**. Bila tab ditutup atau sinyal putus di antara langkah, kompensasi tidak pernah berjalan dan meninggalkan draf atau berkas yatim.

**Keputusan:**

- Pertahankan saga dengan kompensasi. Jangan mencoba 2PC (bagian 8).
- Tambahkan **penyapu berkas yatim** sebagai jaring pengaman: proses terjadwal yang membandingkan isi bucket dengan baris induk dan menghapus berkas tanpa induk yang lebih tua dari 24 jam. Untuk berkas yang tidak punya baris per berkas (lampiran dan bukti supervisi), penyapu memeriksa folder `<id_induk>`. Penyapu perlu kunci layanan, jadi tempatnya di Edge Function terjadwal, bukan di browser. Ini perubahan hosted dan memerlukan persetujuan pemilik.

## 6. Orchestration vs choreography

**Orchestration:** satu pengatur pusat menjalankan langkah-langkah secara berurutan dan memutuskan apa yang terjadi bila gagal. **Choreography:** komponen bereaksi sendiri terhadap event (bagian 3).

SI STIR HEBAT memakai keduanya dengan pembagian yang jelas:

| Jenis pekerjaan | Pola | Contoh |
| --- | --- | --- |
| Alur bisnis bertahap yang harus valid | **Orchestration** oleh RPC atau trigger penjaga (`*_guard`) | `record_attendance` (cek revisi, gagal dengan `40001` bila data diubah orang lain, [attendance_core.sql:142](../supabase/migrations/20261110091137_attendance_core.sql#L142)); `import_attendance`; `review_teacher_attendance_correction`; `review_guardian_absence_report`; `review_student_data_change`; `decide_schedule_proposal`; `decide_deletion_request`; supervisi empat tahap dijaga `academic_supervision_guard` |
| Efek samping setelah perubahan berhasil | **Choreography** oleh trigger `AFTER` | Notifikasi, audit `*_events`, `updated_at` |

**Aturan yang dipertahankan:** urutan dan validasi tahap ditulis di satu tempat (RPC atau trigger penjaga). Trigger choreography tidak boleh mengubah status bisnis; tugasnya hanya mencatat dan memberi tahu.

## 7. Transactional outbox dan CDC

**Transactional outbox:** perubahan data dan pesan "yang perlu dikirim keluar" ditulis dalam transaksi yang sama, lalu proses terpisah mengirim pesan itu. Ini mencegah dua kegagalan klasik: data tersimpan tetapi pesan hilang, atau pesan terkirim tetapi data gagal. **CDC:** membaca log perubahan database (WAL) untuk meneruskan perubahan ke sistem lain.

**Outbox: dipakai secara efektif.** Fungsi `school_private.emit_notification` menyisipkan baris ke `notifications` di dalam transaksi yang sama dengan perubahan bisnis, dengan kunci idempoten `event_key` dan `on conflict (recipient_profile_id, event_key) do nothing` ([notification_event_fanout.sql:21-23](../supabase/migrations/20261120041306_notification_event_fanout.sql#L21-L23)). Bila transaksi bisnis gagal, notifikasi ikut batal. Bila trigger berjalan dua kali untuk revisi yang sama, notifikasi tidak ganda. Saat ini "pengirimnya" adalah aplikasi itu sendiri yang membaca tabel.

**Pemakaian berikutnya:** integrasi WhatsApp Business masih menunggu keputusan pemilik ([SYSTEM_DESIGN_FUNDAMENTALS.md §5](SYSTEM_DESIGN_FUNDAMENTALS.md#5-skalabilitas-dan-elastisitas)). Bila disetujui, jangan memanggil API WhatsApp dari trigger atau dari browser. Pakai tabel `notifications` (atau tabel antrean kecil dengan kolom `sent_at`) sebagai outbox, lalu Edge Function terjadwal mengambil baris yang belum terkirim, mengirim, dan menandai `sent_at`. Token WhatsApp hanya ada di Edge Function.

**CDC: tidak dipakai.** Supabase Realtime berbasis CDC, tetapi kode tidak memakai `.channel(...)`. Penghitung notifikasi melakukan polling paling sering sekali per 30 detik.

**Keputusan CDC:** tetap polling. Pada sekitar 225 pengguna aktif harian, polling 30 detik murah dan mudah dipahami. Realtime menambah koneksi terbuka per perangkat dan evaluasi RLS per perubahan, tanpa manfaat berarti untuk notifikasi sekolah yang tidak perlu instan.

## 8. Two-phase commit (2PC)

**Definisi:** koordinator meminta semua peserta "siap", lalu memerintahkan semua "commit" atau semua "batal".

**Status:** tidak dipakai, dan tidak mungkin dipakai: Supabase Storage bukan peserta transaksi PostgreSQL. Di dalam PostgreSQL sendiri, transaksi biasa sudah atomik.

**Keputusan:** jangan dipakai. Untuk batas PostgreSQL + Storage, saga dengan kompensasi dan penyapu (bagian 5) sudah cukup.

## 9. CQRS

**Definisi:** model untuk menulis (command) dipisahkan dari model untuk membaca (query), sering dengan penyimpanan baca terpisah.

**Status:** bentuk ringan saja.

- Tulis yang penting melewati RPC dengan validasi dan audit (`record_attendance`, `review_*`, `decide_*`, `submit_student_data_change`).
- Baca memakai PostgREST langsung dengan RLS, plus RPC gabungan untuk ringkasan seperti `dashboard_overview` ([20261120044500_dashboard_overview.sql](../supabase/migrations/20261120044500_dashboard_overview.sql)).
- Tidak ada penyimpanan baca terpisah. Semua baca dan tulis memakai tabel yang sama.

**Keputusan:** jangan buat CQRS penuh. Penyimpanan baca terpisah memerlukan sinkronisasi (CDC atau event) dan menghasilkan data yang tertinggal, sementara beban baca masih jauh di bawah kemampuan satu instance. Bila satu laporan menjadi lambat, langkah pertama adalah indeks atau RPC gabungan. Langkah kedua adalah materialized view yang di-refresh terjadwal. Baru setelah itu pertimbangkan model baca terpisah.

## 10. Event sourcing

**Definisi:** sumber kebenaran adalah urutan event. Status terkini dihitung ulang dari event, bukan disimpan langsung.

**Status:** tidak dipakai. Ini perlu ditegaskan karena nama tabelnya mirip.

Tabel `academic_supervision_events`, `assessment_result_events`, `habit_events`, `lesson_schedule_events`, `school_document_events`, `task_feedback_events`, `teacher_attendance_events`, `teaching_module_events`, `student_data_change_events`, dan `account_relationship_events` adalah **riwayat audit append-only**. Status terkini tetap tersimpan di tabel utama (`assessment_results`, `habit_records`, dan seterusnya), dan tabel `*_events` tidak dipakai untuk membangun ulang status.

**Keputusan:** jangan dipakai. Event sourcing menyulitkan koreksi data, penghapusan sesuai retensi data anak, dan kueri sederhana. Pola sekarang (status terkini + audit append-only) sudah memberi jejak lengkap untuk pemeriksaan.

## 11. Teknologi pada daftar referensi

Daftar referensi menyebut message broker dan platform streaming (misalnya Kafka dan sejenisnya) serta kerangka arsitektur penyedia cloud (AWS Well-Architected, Microsoft Azure Architecture Center).

| Teknologi | Keputusan | Alasan |
| --- | --- | --- |
| Message broker / streaming | Tidak dipakai | Satu database dengan transaksi sudah memberi atomisitas dan urutan. Broker menambah satu sistem stateful lagi yang harus dioperasikan dan dicadangkan |
| Kerangka Well-Architected | Dipakai sebagai daftar periksa, bukan sebagai penyedia | Pilar keamanan, keandalan, performa, biaya, dan operasi sudah dibahas di [SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md); hosting tetap Supabase + CDN statis per D15 |

## 12. Kesimpulan dan tindakan

**Arsitektur sekarang sudah merupakan pilihan paling sederhana yang memenuhi kebutuhan:** modular monolith dengan satu PostgreSQL sebagai sumber kebenaran, orchestration di RPC, choreography lewat trigger untuk notifikasi dan audit, dan tabel `notifications` sebagai outbox. Pola berat (microservices, 2PC, event sourcing, CQRS penuh, broker, CDC) tidak menyelesaikan masalah yang ada dan menambah risiko baru.

| No | Tindakan | Jenis | Pemilik |
| --- | --- | --- | --- |
| 1 | Pindahkan `supabase.from()` dari 35 berkas ke `features/<domain>/api`, satu domain per perubahan, mulai dari absensi murid dan peran pengguna | Perapian kode, tanpa perubahan hosted | Agen |
| 2 | Rancang penyapu berkas yatim (Edge Function terjadwal) yang juga menegakkan retensi berkas sesuai D12 | Perubahan hosted | Agen merancang, pemilik menyetujui |
| 3 | Bila integrasi WhatsApp disetujui, bangun di atas pola outbox (bagian 7), bukan panggilan langsung dari trigger atau browser | Desain | Pemilik memutuskan, agen membangun |
| 4 | Tetapkan aturan: pola baru dari daftar ini hanya boleh ditambahkan lewat entri di `DECISIONS.md` yang menyebut masalah nyata yang diselesaikannya | Tata kelola | Pemilik |
