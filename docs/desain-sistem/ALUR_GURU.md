# Alur dan desain sistem guru

Bagian dari [desain sistem](README.md). Disusun 22 Desember 2026 dari kode (`src/app/dashboard/TeacherWorkspace.tsx`, `src/features/*`) dan migrasi di `supabase/migrations`. Dokumen ini memperdalam bagian guru di [ALUR_PER_PERAN](ALUR_PER_PERAN.md#3-guru-si-penggerak) dan [KASUS_TEPI_PERAN](KASUS_TEPI_PERAN.md#guru). Label status (**Ada**, **Celah**, **Keputusan**, **Usulan**) mengikuti [README](README.md#cara-membaca-status).

## 1. Peran guru dalam satu kalimat

Guru mengelola kegiatan belajar di kelas dan mapel yang ditugaskan kepadanya: mencatat kehadiran, menulis jurnal, membagikan materi dan tugas, menilai, memvalidasi kebiasaan, dan berkomunikasi dengan wali. Guru juga mengajukan dokumen akademik ke kepala sekolah dan mencatat kehadirannya sendiri.

Semua cakupan data guru berpusat pada satu baris: **penugasan** (`teacher_assignments` = guru + kelas + mapel + tahun ajaran, `is_active`). Tanpa penugasan aktif, guru tidak melihat kelas apa pun.

```mermaid
flowchart LR
  P[profiles<br/>role = teacher] -->|ditautkan admin| T[teachers<br/>registri guru]
  T --> TA[teacher_assignments<br/>kelas + mapel + tahun]
  TA --> AS[attendance_sessions]
  TA --> J[teaching_journals]
  TA --> CM[class_materials<br/>materi + tugas]
  TA --> A[assessments]
  TA --> LS[lesson_schedules]
  TA -.kelas yang sama.-> GR[guardian_absence_reports]
  TA -.kelas yang sama.-> HR[habit_records]
  TA -.kelas yang sama.-> CMsg[communication_messages]
  P --> TAtt[teacher_attendance<br/>milik akun sendiri]
  P --> TM[teaching_modules<br/>school_documents]
  P --> SUP[academic_supervisions<br/>sebagai yang disupervisi]
```

Data milik akun (kehadiran guru, modul ajar, dokumen, supervisi) mengikuti `profiles.id`. Data kelas (absensi, jurnal, materi, nilai) mengikuti penugasan.

## 2. Prasyarat: dari mendaftar sampai bisa mengajar

```mermaid
stateDiagram-v2
  [*] --> Pending: daftar, verifikasi email
  Pending --> GuruTanpaKelas: admin tetapkan peran teacher
  GuruTanpaKelas --> GuruTertaut: admin tautkan ke registri guru
  GuruTertaut --> GuruAktif: admin buat penugasan<br/>(kelas + mapel, tahun aktif)
  GuruAktif --> GuruAktif: admin tambah penugasan / susun jadwal
  GuruAktif --> GuruTertaut: semua penugasan dicabut<br/>atau tahun ajaran berganti
  GuruTertaut --> Nonaktif: registri dinonaktifkan (berhenti, mutasi)
```

| Tahap | Yang bisa dilakukan guru | Yang belum |
| --- | --- | --- |
| Pending | Ubah nama, baca notifikasi | Semua ruang guru |
| Guru tanpa kelas | Absensi guru (check-in/out), modul ajar, dokumen, pengumuman, akun | Absensi kelas, jurnal, materi, tugas, asesmen, kebiasaan, komunikasi |
| Guru aktif | Semua layanan guru untuk kelas penugasannya | Kelas di luar penugasan |

**Celah (G-01):** layar guru tanpa penugasan tampak kosong tanpa penjelasan. **Usulan:** kartu status di dashboard: "Akun Anda belum punya kelas. Minta admin menautkan registri dan membuat penugasan." dengan daftar tahap di atas dan tanda tahap yang sudah selesai.

## 3. Peta layanan guru

Dashboard guru (`TeacherWorkspace`) membagi layanan menjadi empat kelompok. Tombol utama di atas adalah **Buka absensi kelas**, tombol kedua **Isi jurnal mengajar**. Pintasan bawaan: absensi, jurnal, materi, tugas.

| Kelompok | Rute | Tabel utama | RPC / mekanisme tulis |
| --- | --- | --- | --- |
| 01 Pembelajaran | `/jadwal` | `lesson_schedules`, `schedule_proposals` | `propose_schedule` |
| | `/materi`, `/tugas` | `class_materials`, `task_submissions`, `task_feedback` | insert/update dengan RLS penugasan |
| | `/asesmen` | `assessments`, `assessment_results`, `assessment_result_events` | insert/update dengan RLS, koreksi beralasan |
| | `/modul-ajar` | `teaching_modules`, `teaching_module_events` | transisi status draf → ajukan |
| 02 Kegiatan kelas | `/absensi` | `attendance_sessions`, `attendance_records`, `attendance_changes`, `attendance_imports` | `record_attendance`, `import_attendance` |
| | `/jurnal` | `teaching_journals` | insert saja |
| | `/kebiasaan` | `habit_records`, `habit_events` | validasi; `habit_students`, `habit_weekly_summary` |
| | `/laporan-ketidakhadiran` | `guardian_absence_reports` | `review_guardian_absence_report` |
| | `/komunikasi` | `communication_messages` | `communication_recipients` |
| | `/dokumen` | `school_documents`, `document_versions` | unggah ke bucket `school-documents` |
| 03 Kegiatan profesional | `/absensi-guru` | `teacher_attendance`, `teacher_attendance_corrections` | `record_teacher_attendance`, `request_teacher_attendance_correction` |
| | `/supervisi` | `academic_supervisions` | baca saja, setelah terbit |
| | `/notifikasi`, `/pengumuman` | `notifications`, `announcements` | `mark_notification_read` |
| 04 Akun | `/akun`, `/kata-sandi` | `profiles` | Supabase Auth, 2FA opsional |

## 4. Ritme kerja guru

### 4.1 Satu hari mengajar

```mermaid
sequenceDiagram
  actor G as Guru
  participant App
  participant DB as PostgreSQL
  actor W as Wali
  actor K as Kepala sekolah
  G->>App: Masuk
  App->>DB: record_teacher_attendance (check-in, request_id)
  W-->>DB: (malam sebelumnya) kirim laporan ketidakhadiran
  G->>App: Buka /absensi, pilih kelas + tanggal
  App->>DB: Buat sesi (roster disalin saat itu)
  G->>App: Tinjau laporan wali tanggal itu
  App->>DB: review_guardian_absence_report (confirmed → status absensi terisi)
  G->>App: Isi status murid lainnya
  App->>DB: record_attendance (revision, request_id)
  G->>App: Mengajar, lalu tulis jurnal
  App->>DB: insert teaching_journals
  G->>App: Terbitkan materi / tugas, beri umpan balik
  G->>App: Validasi 7 Kebiasaan kelas
  App->>DB: record_teacher_attendance (check-out)
  Note over G,K: Bila check-in/out salah: ajukan koreksi → kepala sekolah memutuskan
```

Urutan yang disarankan di layar: **buka sesi absensi dulu, baru tinjau laporan wali**. Laporan hanya bisa disetujui bila sesi tanggal itu sudah ada (G-10).

### 4.2 Ritme mingguan dan semesteran

| Ritme | Kegiatan | Pihak lain |
| --- | --- | --- |
| Harian | Check-in/out, absensi kelas, jurnal, laporan wali, pesan wali | Wali, kepala sekolah (koreksi) |
| Mingguan | Validasi 7 Kebiasaan (ringkasan `habit_weekly_summary`), umpan balik tugas, materi minggu depan | Wali, murid |
| Per bab / tema | Asesmen: buat, isi nilai, terbitkan, ekspor | Murid dan wali membaca hasil terbit |
| Awal semester | Modul ajar dan dokumen administrasi, periksa jadwal, usulkan perubahan | Kepala sekolah, admin |
| Sekali atau dua kali setahun | Supervisi akademik, baca hasil setelah terbit | Kepala sekolah |

## 5. Alur rinci per layanan

### 5.1 Absensi kelas

```mermaid
flowchart TD
  S[Pilih penugasan + tanggal] --> E{Sesi kelas<br/>tanggal itu ada?}
  E -- belum --> C[Buat sesi<br/>roster = murid aktif saat ini]
  E -- sudah, dibuat guru lain --> U[Pakai sesi yang sama]
  C --> F
  U --> F{Cara isi}
  F -- manual --> M[Pilih status per murid<br/>Hadir / Sakit / Izin / Alpa]
  F -- Excel --> X[Unggah .xlsx → pratinjau<br/>baris tidak cocok ditandai]
  X --> XC[Konfirmasi → import_attendance]
  M --> R[record_attendance<br/>dengan revision]
  R --> OK{Hasil}
  OK -- berhasil --> D[Tersimpan, tampil di rekap]
  OK -- 40001 revisi basi --> RL[Muat ulang, periksa ubahan guru lain]
  OK -- offline --> Q[Masuk antrean perangkat<br/>dikirim saat online]
  D --> K{Perlu koreksi?}
  K -- ya --> KA[Ubah status + alasan wajib<br/>tercatat di attendance_changes]
```

Aturan yang ditegakkan database:

- Satu sesi per kelas per tanggal. Roster adalah snapshot saat sesi dibuat, jadi murid yang masuk belakangan baru muncul di sesi berikutnya (G-04).
- Status kosong (`NULL`) berarti belum diisi, bukan hadir. Rekap tidak boleh menghitungnya sebagai hadir.
- Setiap kiriman membawa `request_id` (aman diulang) dan `revision` (deteksi dua guru mengubah murid yang sama).
- Antrean offline hanya bekerja bila halaman sudah dibuka saat masih online (G-06).

### 5.2 Laporan ketidakhadiran dari wali

```mermaid
stateDiagram-v2
  direction LR
  [*] --> submitted: wali kirim (jenis Sakit/Izin, alasan, lampiran opsional)
  submitted --> confirmed: guru setujui<br/>boleh ganti jenis
  submitted --> rejected: guru tolak
  confirmed --> [*]: status absensi murid terisi<br/>bila tepat satu sesi cocok
  rejected --> [*]: wali dapat notifikasi
```

- Yang boleh memutuskan: guru dengan penugasan aktif di kelas murid itu. Selain itu RPC menolak dengan `Teacher assignment required`.
- Tanggal tanpa sesi ditolak (G-10), tanggal dengan dua sesi ditolak sebagai ambigu (G-11).
- Status absensi mengikuti jenis laporan (Sakit/Izin), yang boleh diganti guru saat konfirmasi. Sudah di produksi ([S-10](SKENARIO_LINTAS_PERAN.md#s-10-laporan-ketidakhadiran-dari-wali-sampai-rekap)).

### 5.3 Kehadiran guru dan koreksi

```mermaid
sequenceDiagram
  actor G as Guru
  participant DB as PostgreSQL
  actor K as Kepala sekolah
  G->>DB: record_teacher_attendance(check_in, request_id)
  Note right of DB: satu baris per guru per tanggal
  G->>DB: record_teacher_attendance(check_out, request_id)
  Note right of DB: check_out ≥ check_in
  G->>DB: request_teacher_attendance_correction(jam usulan, alasan 5–1000 huruf)
  DB-->>K: Pengajuan pending
  K->>DB: review_teacher_attendance_correction(approved / rejected, catatan)
  DB-->>G: Notifikasi keputusan, jam baru berlaku bila disetujui
```

Jenis status kehadiran guru di katalog: Hadir, Terlambat, Sakit, Izin, Tidak hadir. Admin hanya membaca, tidak bisa mengubah jam guru.

### 5.4 Jurnal mengajar

- Ditulis per penugasan dan tanggal: topik (1–160 huruf), kegiatan (1–4000), refleksi (opsional, sampai 2000).
- Nama kelas, mapel, guru, dan tahun ajaran disalin ke baris jurnal agar histori tetap terbaca setelah data master berubah.
- Hak tulis database hanya `insert`. **Tidak ada ubah atau hapus jurnal.**
- Guru membaca jurnalnya sendiri hanya selama penugasannya masih bisa ditulisi (`can_write_journal`). Admin dan kepala sekolah membaca semua.

**Celah J-01:** salah ketik di jurnal tidak bisa diperbaiki. **Usulan:** izinkan ubah oleh penulis pada hari yang sama (atau sampai 7 hari), dengan tabel event berisi isi lama, atau tambahkan "catatan koreksi" yang menempel di jurnal asli.

**Celah J-02:** setelah penugasan dicabut atau tahun ajaran berganti, guru tidak bisa membaca jurnalnya sendiri, padahal jurnal sering dipakai sebagai bukti kinerja (PKG). **Usulan:** pisahkan hak baca (`created_by = auth.uid()`) dari hak tulis (penugasan aktif).

### 5.5 Materi, tugas, dan umpan balik

```mermaid
stateDiagram-v2
  direction LR
  state "Materi / tugas" as MT {
    [*] --> draft
    draft --> published: terbitkan ke kelas penugasan
    published --> archived
  }
  state "Umpan balik per pengumpulan" as FB {
    [*] --> fb_draft: guru menulis
    fb_draft --> fb_published: terbitkan
  }
```

- Lampiran disimpan di bucket privat `class-material-files` (maksimal 10 MB per berkas; PDF, JPG, PNG, DOCX, PPTX, dan format lain yang diizinkan migrasi).
- Murid dan wali hanya melihat yang `published`. Draf umpan balik hanya terbaca penulisnya, termasuk tidak oleh kepala sekolah (D2).
- Murid mengirim jawaban sekali sebelum tenggat. Kirim ulang dan pengumpulan terlambat belum punya jalur (M-01, M-02 di [kasus tepi](KASUS_TEPI_PERAN.md)), dan ini menentukan beban guru.

### 5.6 Asesmen dan nilai

1. Pilih penugasan → buat asesmen (judul, jenis: formatif, sumatif, proyek, praktik, atau karakter; tanggal; nilai maksimum).
2. Isi nilai mentah per murid. Nilai kosong berbeda dari nilai 0 di layar dan ekspor (G-16).
3. Simpan sebagai draf, lalu terbitkan. Setelah terbit, murid dan wali bisa membaca.
4. Koreksi setelah terbit wajib alasan dan tercatat di `assessment_result_events` (G-15).
5. Ekspor CSV, XLSX, atau PDF untuk rapor dan arsip.

KKM dan pengaturan nilai datang dari `grading_settings` yang diisi admin di `/sekolah`.

Koreksi nilai pada asesmen terbit dikabarkan ke murid dan walinya tanpa memuat nilai (G-15). **Siap** di `ai/claude-desain-sistem-db` (`20261231100500`), belum di produksi.

### 5.7 Modul ajar dan dokumen sekolah

```mermaid
stateDiagram-v2
  direction LR
  [*] --> draft
  draft --> submitted: guru ajukan
  submitted --> approved: kepala sekolah setuju
  submitted --> returned: dikembalikan + catatan
  returned --> submitted: guru perbaiki, ajukan ulang
  approved --> archived
```

- Modul ajar memakai `returned`, dokumen sekolah memakai `needs_revision`. Alurnya sama.
- Setiap unggahan dokumen membuat versi baru di `document_versions`. Draf yang berkasnya gagal terunggah bisa dibuang (`discard_unuploaded_school_document_draft`).
- Bucket `school-documents`: privat, maksimal 10 MB, PDF/JPG/PNG/DOCX/XLSX.
- Setiap transisi tercatat (`teaching_module_events`, `school_document_events`), jadi riwayat dikembalikan berkali-kali tetap terbaca (G-18).

### 5.8 7 Kebiasaan

- Wali mengisi per anak per tanggal. Guru melihat antrean `pending` untuk murid di kelas penugasannya, lalu memvalidasi.
- Bila wali mengubah isi setelah divalidasi, status kembali `pending` dan masuk antrean guru lagi.
- Rekap kelas tanpa peringkat antarmurid (D6).
- **Keputusan:** validasi harian atau mingguan. Guru kelas dengan 30 murid menghadapi sekitar 150 validasi per minggu bila harian. **Usulan:** tombol "validasi semua yang tidak bermasalah" per minggu, dengan pengecualian yang dicentang manual.

### 5.9 Jadwal

Guru membaca jadwal dari penugasannya. Perubahan diajukan lewat `propose_schedule`. Admin memutuskan dengan alasan wajib. Usulan otomatis tidak bisa diterima bila penugasan pengusul sudah dicabut atau jadwalnya nonaktif.

### 5.10 Komunikasi dengan wali

Penerima yang boleh dipilih dihitung oleh `communication_recipients`: wali dengan relasi terverifikasi ke murid di kelas penugasan guru. Kepala sekolah tidak membaca percakapan (PD-04 masih **Keputusan**). Tidak ada jam tenang (G-20).

### 5.11 Supervisi akademik

Guru tidak melihat apa pun selama kepala sekolah mengerjakan tahap Pra-Observasi sampai Tindak Lanjut. Setelah terbit, guru membaca hasil, catatan, `follow_up_status`, dan bukti tahap 4 dari bucket `supervision-evidence`. Guru tidak bisa mengubah hasil. **Usulan:** kolom tanggapan guru setelah terbit, agar ada jejak bahwa guru sudah membaca dan setuju atau keberatan.

## 6. Aturan akses guru

| Data | Baca | Tulis | Ditegakkan oleh |
| --- | --- | --- | --- |
| Absensi murid | Kelas penugasan aktif | Kelas penugasan aktif, koreksi beralasan | RLS + `record_attendance` |
| Jurnal | Milik sendiri, selama penugasan aktif | Insert saja | RLS `journal_read`, `journal_insert` |
| Materi, tugas, asesmen | Kelas penugasan | Penugasan pemilik | RLS |
| Umpan balik draf | Penulis saja | Penulis | RLS (D2) |
| Laporan wali, kebiasaan, komunikasi | Murid di kelas penugasan | Putuskan / validasi / balas | RPC dan RLS |
| Kehadiran guru | Milik sendiri | Check-in/out; koreksi lewat pengajuan | RPC |
| Modul ajar, dokumen | Milik sendiri | Draf dan pengajuan | RLS + Storage |
| Supervisi | Milik sendiri setelah terbit | Tidak ada | RLS + Storage |
| Data guru lain | Tidak ada | Tidak ada | RLS |

Menu yang disembunyikan di dashboard hanya kenyamanan. Rute tetap bisa dibuka langsung, dan data yang kembali mengikuti tabel di atas.

## 7. Desain layar ruang guru

Prinsip: guru membuka aplikasi di sela mengajar, sering dari ponsel. Layar pertama harus menjawab **"apa yang perlu saya kerjakan sekarang?"**, bukan daftar semua layanan.

```text
+---------------------------------------------------------------+
| Selamat pagi, Bu Sari              [Check-in 07.02 tercatat]  |
| Kamis, 22 Des · Kelas 4A (Matematika, Tematik)                |
+---------------------------------------------------------------+
| PERLU TINDAKAN HARI INI                                       |
|  - Absensi 4A belum dibuka                 [Buka absensi]     |
|  - 2 laporan wali menunggu (Sakit 1, Izin 1)  [Tinjau]        |
|  - 5 pengumpulan tugas belum diberi umpan balik  [Lihat]      |
|  - Modul ajar "Pecahan" dikembalikan kepala sekolah [Perbaiki]|
+---------------------------------------------------------------+
| JADWAL HARI INI                                               |
|  07.30  4A  Matematika  [Absensi: sudah] [Jurnal: belum]      |
|  10.00  4A  Tematik     [Absensi: belum] [Jurnal: belum]      |
+---------------------------------------------------------------+
| Pintasan: Absensi · Jurnal · Materi · Tugas  (bisa diatur)    |
+---------------------------------------------------------------+
| 01 Pembelajaran | 02 Kegiatan kelas | 03 Profesional | 04 Akun|
+---------------------------------------------------------------+
```

| Bagian | Sumber data | Status |
| --- | --- | --- |
| Sapaan + tombol check-in/out | `teacher_attendance` hari ini | **Usulan** (kini hanya kartu menu ke `/absensi-guru`) |
| Perlu tindakan hari ini | Hitungan sesi belum dibuka, laporan `submitted`, pengumpulan tanpa umpan balik terbit, modul/dokumen `returned`/`needs_revision`, kebiasaan `pending` | RPC **siap**, tampilan **Usulan** |
| Jadwal hari ini dengan tanda absensi dan jurnal | `lesson_schedules` + sesi + jurnal tanggal itu | **Usulan** |
| Pintasan yang bisa diatur | `PersonalizedShortcuts` | **Ada** |
| Empat kelompok layanan | `TeacherWorkspace` | **Ada** |

RPC baca `teacher_today_summary()` mengembalikan hitungan saja (tanpa data murid) dan dijalankan dengan hak pemanggil (`security invoker`), sehingga cakupannya otomatis sama dengan RLS guru. **Siap** di `ai/claude-desain-sistem-db` (`20261231100300`), belum di produksi. Pada hari libur sekolah absensi dan jurnal tidak ditagih; `lessons_today` 0 berarti tidak ada jadwal, bukan semua sudah beres.

Panduan tulisan mengikuti [persona](../PANDUAN_PERSONA_RUANG.md): sapaan *Anda*, kata kerja di tombol ("Buka absensi", bukan "Absensi"), dan pesan galat database diterjemahkan, misalnya `An attendance session and roster are required` menjadi "Buka sesi absensi tanggal ini dulu, lalu setujui laporan."

## 8. Celah khusus guru dan urutan pengerjaan

| Prioritas | Kode | Masalah | Usulan | Butuh |
| --- | --- | --- | --- | --- |
| Tinggi | G-02 | Guru pengganti tidak bisa mengabsen kelas yang bukan penugasannya | Penugasan sementara dengan `valid_until`, dibuat admin, atau peran wali kelas | **Keputusan** sekolah, migrasi, tes RLS |
| Tinggi | G-10 | Pesan galat laporan wali berbahasa Inggris teknis | Terjemahkan di klien, tautkan ke pembuatan sesi | Kode klien saja |
| Tinggi | G-01 | Guru tanpa penugasan melihat layar kosong | Kartu status prasyarat (bagian 2) | Kode klien saja |
| Sedang | J-01 | Jurnal tidak bisa diperbaiki | Ubah oleh penulis dalam batas waktu, dengan event | Migrasi, tes PGlite |
| Sedang | J-02 | Jurnal lama tidak terbaca setelah penugasan berakhir | Hak baca berdasarkan `created_by` | Migrasi, tes RLS |
| Sedang | - | Tidak ada konsep wali kelas: semua guru di kelas setara untuk laporan wali dan kebiasaan | Tandai satu penugasan per kelas sebagai wali kelas, antrean laporan dan kebiasaan diarahkan ke sana | **Keputusan**, migrasi |
| Sedang | G-17, S-04 | Draf guru yang berhenti menjadi yatim | Serah terima draf oleh admin ke guru pengganti, tercatat | **Keputusan** |
| Sedang | - | Dashboard tidak menunjukkan pekerjaan yang menunggu | Bagian "Perlu tindakan" yang membaca `teacher_today_summary()` | RPC siap; tinggal kode klien |
| Rendah | G-15 | Wali tidak tahu nilai dikoreksi | Notifikasi koreksi nilai | Selesai di `ai/claude-desain-sistem-db`, belum di produksi |
| Rendah | G-20 | Pesan wali tengah malam | Jam layanan komunikasi di profil sekolah | **Keputusan** |
| Rendah | - | Guru tidak bisa menanggapi hasil supervisi | Kolom tanggapan guru setelah terbit | Migrasi |

Tiga butir pertama yang hanya butuh kode klien (G-10, G-01, lalu bagian "Perlu tindakan" tanpa RPC baru) bisa dikerjakan tanpa migrasi hosted. Butir lain perlu persetujuan pemilik untuk migrasi dan, bila ditandai **Keputusan**, jawaban sekolah lebih dulu.
