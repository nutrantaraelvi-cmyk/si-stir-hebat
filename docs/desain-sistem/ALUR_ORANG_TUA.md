# Alur dan desain sistem: orang tua/wali

Disusun 22 Desember 2026 dari kode, migrasi, dan dokumen di repo. Dokumen ini mendalami satu peran, yaitu orang tua/wali (`profiles.role = 'parent'`, persona *Si Pendamping*). Gambaran semua peran ada di [README desain sistem](README.md), ringkasan alur wali di [ALUR_PER_PERAN bagian 5](ALUR_PER_PERAN.md#5-orang-tuawali-si-pendamping), dan kasus tepi W-01 sampai W-12 di [KASUS_TEPI_PERAN](KASUS_TEPI_PERAN.md#orang-tuawali).

Label status sama dengan README: **Ada**, **Celah**, **Keputusan**, **Usulan**. Bila berbeda dengan [DECISIONS](../DECISIONS.md), [PRD operasional](../PRD_OPERASIONAL.md), atau [RBAC_MATRIX](../RBAC_MATRIX.md), dokumen-dokumen itu yang berlaku.

## 1. Tujuan peran

Wali memakai aplikasi untuk empat hal:

1. **Mengetahui** apakah ananda hadir, apa tugasnya, dan bagaimana hasil belajarnya.
2. **Melapor** bila ananda berhalangan hadir.
3. **Membiasakan** 7 Kebiasaan di rumah dan mencatatnya.
4. **Berkomunikasi** dengan guru yang mengajar ananda.

Batas yang dijaga desain:

- Wali hanya melihat ananda yang relasinya sudah diverifikasi admin. Pendaftaran sendiri tidak pernah membuka data anak.
- Wali hanya melihat hasil yang sudah terbit. Draf guru, umpan balik draf, dan nilai yang belum dibagikan tidak terbaca.
- Tidak ada peringkat atau perbandingan antarmurid (D6).
- Wali disapa *Bapak/Ibu*, anak disebut *ananda* ([panduan persona](../PANDUAN_PERSONA_RUANG.md)).
- Wali umumnya memakai ponsel, sering dengan sinyal lemah dan satu perangkat untuk sekeluarga.

## 2. Model data wali

```mermaid
erDiagram
  profiles ||--o{ parent_student_relationships : "wali (role = parent)"
  students ||--o{ parent_student_relationships : "ananda"
  profiles ||--o{ account_relationship_events : "jejak tautan"
  students ||--o{ class_enrollments : "kelas aktif"
  class_enrollments }o--|| school_classes : ""
  school_classes ||--o{ teacher_assignments : "guru + mapel"
  students ||--o{ guardian_absence_reports : ""
  profiles ||--o{ guardian_absence_reports : "pengirim"
  students ||--o{ habit_records : "1 baris per tanggal"
  habit_records ||--o{ habit_events : "riwayat isi + validasi"
  teacher_assignments ||--o{ communication_messages : ""
  students ||--o{ communication_messages : ""
  profiles ||--o{ communication_messages : "wali dalam percakapan"
  profiles ||--o{ notifications : "penerima"
```

| Objek | Fungsi bagi wali | Migrasi |
| --- | --- | --- |
| `parent_student_relationships` | Kunci semua akses wali. Primary key `(parent_profile_id, student_id)`, wajib `verified_by` admin | `20261111074620` |
| `account_relationship_events` | Jejak tautan dan pencabutan, alasan 5-300 karakter | `20261111074620` |
| `guardian_attendance()` | RPC kehadiran: 30 catatan terakhir per ananda aktif | `20261111075356` |
| `guardian_absence_reports` | Laporan ketidakhadiran, status `submitted` / `confirmed` / `rejected` | `20261118000200`, `20261120050000` |
| Bucket `absence-report-files` | Lampiran laporan, privat, maks 5 MB, PDF/JPEG/PNG. Unggah hanya saat laporan masih `submitted` | `20261129110000` |
| `habit_records`, `habit_events`, `habit_catalog` | 7 Kebiasaan, satu baris per murid per tanggal | `20261114000139`, `20261120041637`, `20261123092240` |
| `communication_messages` | Pesan 1-4.000 karakter, percakapan per (penugasan guru, ananda, wali) | `20261114083827` |
| `notifications` | Petunjuk umum dan tautan, tanpa salinan isi sumber | `20261118000300` dan migrasi fanout |

Wali tidak bisa membaca `parent_student_relationships` secara langsung (policy baca hanya untuk admin). Daftar ananda selalu datang dari RPC atau fungsi `can_*` yang memeriksa relasi pada setiap permintaan, sehingga pencabutan langsung menutup akses.

## 3. Siklus hidup akun wali

```mermaid
sequenceDiagram
  autonumber
  actor W as Wali
  participant App
  participant Auth as Supabase Auth
  actor A as Admin
  participant DB
  W->>App: /daftar, pilih "Orang Tua"
  App->>Auth: signUp (requested_role = parent)
  Auth-->>W: email verifikasi
  W->>Auth: klik tautan
  Note over W,App: Akun pending: dashboard menunggu aktivasi
  W->>A: serahkan identitas di sekolah (KK / surat wali)
  A->>DB: find_school_account (email persis, terverifikasi)
  A->>DB: assign_school_role(parent)
  A->>DB: set_account_relationship(parent, ananda, aktif, alasan)
  DB-->>W: ruang wali menampilkan ananda
```

| Tahap | Yang dilihat wali | Status |
| --- | --- | --- |
| Belum verifikasi email | Pesan agar membuka email | **Ada** |
| Pending terverifikasi | Dashboard menunggu aktivasi | **Ada** |
| Peran `parent` tanpa relasi | Layanan tampil, isinya kosong: "Belum ada tautan anak aktif. Hubungi administrator sekolah untuk verifikasi." | **Ada** (W-01) |
| Tertaut | Data ananda tampil di setiap layanan | **Ada** |
| Relasi dicabut | Akses hilang seketika; notifikasi lama tetap ada tetapi halaman tujuan kosong (S-13) | **Ada** |
| Ananda lulus atau pindah | Registri dinonaktifkan; `guardian_attendance` dan `can_submit_*` hanya memakai murid aktif | **Ada** sebagai prosedur |

Admin juga bisa membuatkan akun langsung (D9). Login hanya dengan email (D10), lihat keputusan K-1 di bagian 9.

## 4. Peta layar

```mermaid
flowchart TD
  L[/login/] --> D[/dashboard<br/>ParentWorkspace/]
  D --> G1[01 Dampingi keseharian]
  D --> G2[02 Dampingi belajar]
  D --> G3[03 Terhubung dengan sekolah]
  D --> G4[04 Akun keluarga]
  G1 --> R1[/ruang-orang-tua<br/>kehadiran/]
  G1 --> R2[/laporan-ketidakhadiran/]
  G1 --> R3[/kebiasaan/]
  G2 --> R4[/jadwal/]
  G2 --> R5[/materi/ dan /tugas/]
  G2 --> R6[/asesmen/]
  G3 --> R7[/komunikasi/]
  G3 --> R8[/pengumuman/]
  G3 --> R9[/notifikasi/]
  G3 --> WA[Tautan WhatsApp sekolah]
  G4 --> R10[/akun/ dan /kata-sandi/]
```

Dashboard ([ParentWorkspace.tsx](../../src/app/dashboard/ParentWorkspace.tsx)) adalah pusat. Aksi utama: **Kehadiran anak**, **Kirim laporan izin**, dan tautan WhatsApp sekolah. Pintasan bawaan: kehadiran, laporan, tugas, komunikasi; wali bisa mengubahnya dan pilihan disimpan per perangkat.

Rute `/ruang-orang-tua` saat ini hanya berisi tabel kehadiran ([GuardianPortal.tsx](../../src/features/guardian/GuardianPortal.tsx)). Pemilihan ananda dilakukan di setiap halaman: laporan dan kebiasaan memakai dropdown, kehadiran menampilkan semua ananda berurutan.

## 5. Alur per layanan

### 5.1 Kehadiran ananda

1. Wali membuka `/ruang-orang-tua`.
2. Aplikasi memeriksa peran, lalu memanggil `guardian_attendance()`.
3. Untuk setiap ananda aktif yang tertaut tampil tabel tanggal dan status: Hadir, Sakit, Izin, Alpa, atau *Belum diisi* bila guru belum mengisi.
4. Tombol **Muat ulang kehadiran** mengambil data terbaru.

Batas: 30 catatan terakhir per ananda (W-10), tanpa rekap bulanan atau persentase. **Ada**.

### 5.2 Laporan ketidakhadiran

```mermaid
stateDiagram-v2
  direction LR
  [*] --> submitted: wali kirim<br/>(ananda, tanggal, alasan, lampiran opsional)
  submitted --> confirmed: guru kelas setuju + catatan
  submitted --> rejected: guru tolak + catatan
  confirmed --> [*]: absensi terisi bila tepat 1 sesi cocok
  rejected --> [*]: wali boleh kirim laporan baru
```

```mermaid
sequenceDiagram
  autonumber
  actor W as Wali
  participant App
  participant DB
  participant ST as Storage
  actor G as Guru kelas
  W->>App: isi ananda, tanggal (maks hari ini), alasan
  App->>DB: insert (request_id dari klien)
  DB-->>App: laporan submitted
  opt Lampiran surat dokter / izin
    W->>ST: unggah ke absence-report-files/<id laporan>/...
  end
  DB-->>G: notifikasi laporan baru
  G->>DB: review_guardian_absence_report(id, revisi, keputusan, catatan)
  DB->>DB: confirmed: save_attendance untuk sesi tanggal itu
  DB-->>W: notifikasi absence_report (isi umum)
  W->>App: buka laporan, lihat status dan catatan guru
```

| Aturan | Penegak | Status |
| --- | --- | --- |
| Hanya untuk ananda aktif yang tertaut | `can_submit_guardian_absence` di policy insert | **Ada** |
| Satu laporan terbuka per wali, ananda, tanggal | Indeks unik parsial `where status = 'submitted'` | **Ada** |
| Kirim ulang aman saat sinyal putus | `request_id` unik | **Ada** |
| Wali hanya bisa menulis kolom ananda, tanggal, alasan | Grant kolom insert | **Ada** |
| Tidak ada ubah atau hapus setelah dikirim | Tidak ada grant update/delete untuk wali | **Ada** (sengaja, W-09) |
| Tanggal maksimal hari ini | Atribut `max` di input tanggal (UI saja) | **Ada**, lihat C-3 |
| Jenis Sakit/Izin ikut tercatat di absensi | `absence_kind` (`20261222090000_guardian_absence_kind.sql`) | **Ada** (W-08b, S-10) |

### 5.3 7 Kebiasaan

```mermaid
stateDiagram-v2
  direction LR
  [*] --> BelumDiisi
  BelumDiisi --> pending: wali simpan centang
  pending --> validated: guru validasi
  validated --> pending: wali ubah isi<br/>(validasi lama gugur, jejak tersimpan)
  pending --> pending: wali ubah lagi
```

1. Wali membuka `/kebiasaan`, memilih ananda bila lebih dari satu, lalu memilih tanggal (maksimal hari ini).
2. Wali mencentang tujuh kebiasaan: bangun pagi, beribadah, berolahraga, makan sehat, gemar belajar, bermasyarakat, tidur cepat. Tidak dicentang berarti *tidak dilakukan*; tanggal tanpa baris berarti *belum diisi*.
3. Simpan. Guru penugasan kelas aktif mendapat notifikasi.
4. Guru memvalidasi. Murid dan wali mendapat notifikasi.
5. Bila ayah dan ibu menyimpan tanggal yang sama bersamaan, simpanan kedua ditolak (`40001`) dan layar meminta muat ulang (W-06).

**Ada**. Batas mundur pengisian belum ditentukan (W-05).

### 5.4 Dampingi belajar

| Layanan | Yang terbaca wali | Status |
| --- | --- | --- |
| `/jadwal` | Jadwal kelas aktif ananda | **Ada** |
| `/materi`, `/tugas` | Materi dan tugas `published` beserta lampiran; umpan balik `published` | **Ada** |
| `/asesmen` | Hasil asesmen `published` milik ananda | **Ada** |

Wali tidak mengumpulkan tugas atas nama ananda; pengumpulan hanya dari akun murid. Notifikasi materi/tugas baru, umpan balik, dan hasil asesmen terbit dikirim ke wali terverifikasi.

### 5.5 Komunikasi dengan guru

1. `/komunikasi` memanggil `communication_recipients` untuk daftar pasangan (guru-mapel, ananda) yang boleh dihubungi.
2. Wali memilih guru, menulis pesan 1-4.000 karakter, dan mengirim. Klien membuat `id` pesan lebih dulu agar pengiriman ulang tidak membuat pesan ganda.
3. Lawan bicara mendapat notifikasi.
4. Setiap baca dan tulis diperiksa `can_communicate`: penugasan, guru, kelas, mapel, keanggotaan, murid, dan relasi wali harus aktif semua. Bila salah satu berhenti, percakapan tertutup untuk kedua pihak (S-04).

**Ada**. Tidak ada lampiran, tanda dibaca, atau jam layanan (G-20).

### 5.6 Notifikasi dan pengumuman

| Kejadian | Notifikasi ke wali |
| --- | --- |
| Pengumuman sekolah terbit | Ya |
| Materi atau tugas terbit di kelas ananda | Ya |
| Umpan balik tugas terbit | Ya |
| Hasil asesmen terbit | Ya |
| Keputusan laporan ketidakhadiran | Ya |
| Kebiasaan divalidasi guru | Ya |
| Pesan baru dari guru | Ya |
| Koreksi nilai setelah terbit | Ya, setelah `20261231100500` dari `ai/claude-desain-sistem-db` diterapkan (G-15) |
| Ananda tercatat Alpa | Tidak (lihat C-5) |

Isi notifikasi sengaja umum (tanpa judul tugas, alasan, atau catatan), dan halaman tujuan memeriksa izin lagi. Notifikasi hanya di dalam aplikasi; belum ada email, push, atau WhatsApp.

### 5.7 Akun dan keamanan

- Ganti kata sandi, lupa kata sandi, keluar dari semua perangkat, 2FA TOTP opsional: **Ada**.
- Logout otomatis setelah 30 menit tanpa aktivitas: **Ada**, membantu bila satu ponsel dipakai bergantian dengan ananda (M-04).

## 6. Matriks izin wali

| Data | Baca | Tulis | Ditegakkan oleh |
| --- | --- | --- | --- |
| Profil sendiri | v | sebagian | RLS `profiles` |
| Relasi ananda | lewat RPC | - | Policy admin saja; fungsi `security definer` |
| Kehadiran ananda | 30 terakhir | - | `guardian_attendance()` |
| Laporan ketidakhadiran | milik sendiri | insert | `can_read_*`, `can_submit_guardian_absence` |
| Lampiran laporan | milik sendiri | saat `submitted` | Policy Storage `can_write_absence_file` |
| 7 Kebiasaan | ananda | insert/update | RLS `habit_records` + revisi |
| Materi, tugas, umpan balik, asesmen | `published` kelas ananda | - | RLS fitur pembelajaran |
| Pesan | percakapan sendiri | insert | `can_communicate` |
| Notifikasi | milik sendiri | tandai dibaca | RLS `notifications` |
| Absensi guru, jurnal, modul ajar, dokumen, supervisi, audit | - | - | Tidak ada grant/policy untuk `parent` |

## 7. Kasus tepi tambahan

Melengkapi W-01 sampai W-12.

| Kode | Situasi | Perilaku sekarang | Status |
| --- | --- | --- | --- |
| W-13 | Wali ingin melapor izin untuk besok (acara keluarga) | Input tanggal dibatasi `max` hari ini, jadi tidak bisa | **Celah**, lihat C-3 |
| W-14 | Lampiran gagal terunggah setelah laporan terkirim | Laporan tetap `submitted` tanpa lampiran; wali bisa mengunggah ulang selama belum diputuskan | **Ada** |
| W-15 | Ananda naik kelas | Relasi tetap; materi, nilai, dan percakapan mengikuti kelas aktif. Percakapan dengan guru kelas lama tertutup | **Ada** (S-01) |
| W-16 | Wali memiliki ananda di dua kelas | Penerima komunikasi dan dropdown menampilkan keduanya; kehadiran berurutan per nama | **Ada** |
| W-17 | Wali membuka tautan notifikasi lama setelah ananda lulus | Halaman tujuan kosong atau pesan akses | **Ada** (S-13) |
| W-18 | Wali dengan ponsel lama atau layar kecil | Tabel kehadiran bisa digeser horizontal, target sentuh mengikuti panduan a11y | **Ada**, perlu UAT di ponsel wali nyata |

## 8. Celah dan usulan desain

Diurutkan dari dampak terbesar bagi wali.

| Kode | Celah | Usulan | Perubahan |
| --- | --- | --- | --- |
| C-1 | Dashboard tidak menjawab "ananda hari ini bagaimana?" tanpa membuka beberapa halaman | **Usulan**: kartu *Ringkasan ananda* per anak di atas dashboard: status hadir hari ini, tugas yang tenggatnya 3 hari ke depan, laporan yang masih menunggu, kebiasaan hari ini sudah diisi atau belum. RPC `guardian_overview()` **siap** di `ai/claude-desain-sistem-db` (`20261231100400`), belum di produksi | Tinggal komponen kartu |
| C-2 | Pemilih ananda berulang di setiap halaman | **Usulan**: pemilih ananda global di header wali, disimpan di state sesi (bukan di localStorage agar tidak terbawa ke akun lain di perangkat yang sama) | Frontend saja |
| C-3 | Izin untuk hari mendatang tidak bisa dikirim | **Keputusan**: izinkan tanggal sampai N hari ke depan. Laporan menunggu sampai sesi absensi tanggal itu dibuka, lalu ditandai di daftar sesi guru (G-12) | UI + validasi tanggal di CHECK/RPC |
| C-4 | Laporan yang tidak pernah ditindaklanjuti | **Usulan**: pengingat ke guru setelah 2 hari sekolah; laporan menunggu tampil di dashboard kepala sekolah | Job terjadwal atau pemeriksaan saat dashboard dimuat |
| C-5 | Wali tidak tahu ananda tercatat Alpa | **Keputusan**: kirim notifikasi saat status `absent` disimpan tanpa laporan wali. Perlu persetujuan sekolah karena menambah beban komunikasi | Trigger fanout baru |
| C-6 | Kehadiran hanya 30 catatan | **Keputusan**: rekap per bulan (jumlah H/S/I/A) dengan pemilih bulan | Parameter bulan di RPC |
| C-7 | Koreksi nilai tidak diberitahukan | Notifikasi umum "Hasil asesmen diperbarui" saat nilai pada asesmen terbit dikoreksi. **Siap** di `ai/claude-desain-sistem-db`, belum di produksi | Trigger `20261231100500` |
| C-8 | Notifikasi hanya di aplikasi | **Keputusan**: email ringkasan harian atau WhatsApp. WhatsApp butuh penyedia berbayar dan persetujuan data anak | Infrastruktur baru |
| C-9 | Status penautan tidak jelas bagi wali baru | **Usulan**: kartu langkah di dashboard pending/belum tertaut: (1) email terverifikasi, (2) peran ditetapkan, (3) ananda ditautkan, dengan daftar dokumen yang dibawa ke sekolah | Frontend; status dibaca dari profil sendiri |
| C-10 | Komunikasi tanpa jam layanan | **Usulan**: jam layanan di profil sekolah; pesan di luar jam tetap terkirim, guru diberi tahu pada jam berikutnya | Kolom profil sekolah + logika fanout |

Rancangan kartu *Ringkasan ananda* (C-1):

```text
+--------------------------------------------------+
| Ananda Sari - Kelas 3A               [Ganti v]   |
|--------------------------------------------------|
| Hari ini      Hadir (diisi 07.15)                |
| Tugas         2 tugas, tenggat terdekat Kamis    |
| Laporan       1 menunggu keputusan guru          |
| Kebiasaan     Belum diisi untuk hari ini  [Isi]  |
+--------------------------------------------------+
```

`guardian_overview()` mengembalikan satu baris per ananda aktif yang tertaut. `attendance_today` kosong berarti sesi belum dibuka, sedangkan `status` kosong berarti sesi ada tetapi belum diisi. RPC ini tidak memuat apakah tugas sudah dikumpulkan, karena RBAC tidak memberi wali akses ke pengumpulan tugas.

Prinsip yang tetap berlaku untuk semua usulan: data dari RPC yang memeriksa relasi setiap permintaan, isi notifikasi tetap umum, tanpa perbandingan antarmurid, dan keadaan kosong dibedakan dari nol.

## 9. Keputusan yang perlu pemilik

| Kode | Pertanyaan | Pilihan |
| --- | --- | --- |
| K-1 | Wali tanpa email login dengan apa? (P-05) | Admin membuatkan email; pakai email keluarga; tambah login nomor HP (butuh penyedia SMS/WA) |
| K-2 | Dokumen dasar penautan dan pencabutan relasi (W-04) | KK, akta, surat keterangan wali, putusan hak asuh |
| K-3 | Batas mundur pengisian kebiasaan (W-05) | 7 hari, 14 hari, tanpa batas |
| K-4 | Izin hari mendatang (C-3) | Tidak boleh; sampai 7 hari ke depan; sampai 14 hari |
| K-5 | Notifikasi Alpa ke wali (C-5) | Ya otomatis; hanya setelah 2 hari berturut-turut; tidak |
| K-6 | Rekap kehadiran (C-6) | Cukup 30 catatan; rekap bulanan |
| K-7 | Dokumen sekolah untuk wali (W-11, PD-10) | Tetap tertutup; terbitkan sebagian (kalender, tata tertib) lewat pengumuman |

## 10. Urutan penerapan yang disarankan

1. **Rilis perbaikan jenis laporan** (W-08b): selesai, sudah di produksi.
2. **Kartu langkah penautan** (C-9) dan **pemilih ananda global** (C-2): frontend saja, tanpa migrasi.
3. **Kartu Ringkasan ananda** (C-1): RPC `guardian_overview()` sudah siap di `ai/claude-desain-sistem-db`; tinggal kartunya.
4. **Pengingat laporan menunggu** (C-4). Notifikasi koreksi nilai (C-7) sudah siap di `ai/claude-desain-sistem-db`.
5. Setelah K-3 sampai K-6 diputuskan: batas tanggal, izin hari mendatang, notifikasi Alpa, rekap bulanan.
6. Kanal di luar aplikasi (C-8) dan login non-email (K-1) paling akhir karena butuh layanan pihak ketiga dan kajian data anak.

Setiap langkah yang menyentuh RLS atau RPC wajib tes PGlite yang membuktikan wali lain dan wali dengan relasi dicabut mendapat hasil kosong, sesuai [prinsip desain](README.md#1-prinsip-desain).
