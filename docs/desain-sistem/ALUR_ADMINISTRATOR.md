# Alur dan desain sistem administrator

Bagian dari [desain sistem](README.md). Disusun 22 Desember 2026 dari kode (`src/features/school`, `src/features/audit`, `src/app/dashboard/AdminServiceCenter.tsx`) dan migrasi lokal. Label status mengikuti [cara membaca status](README.md#cara-membaca-status): **Ada**, **Celah**, **Keputusan**, **Usulan**. Kode kasus `A-xx` dan `P-xx` merujuk ke [kasus tepi](KASUS_TEPI_PERAN.md#administrator).

Dokumen ini memperdalam bagian 1 di [alur per peran](ALUR_PER_PERAN.md#1-administrator-si-penjaga-sistem). Jika berbeda dengan [keputusan pemilik](../DECISIONS.md) atau [matriks RBAC](../RBAC_MATRIX.md), yang berlaku adalah dokumen tersebut.

## 1. Batas peran

Administrator (persona *Si Penjaga Sistem*) menjaga pintu masuk dan data pokok sekolah. Ia bukan penyetuju akademik.

| Administrator mengurus | Administrator tidak boleh |
| --- | --- |
| Aktivasi akun dan penetapan peran | Memberi peran administrator lewat aplikasi |
| Penautan akun ke registri guru/murid dan relasi wali–anak | Menjelajah profil akun lain (hanya cari dengan email persis) |
| Data master: profil sekolah, tahun ajaran, semester, mapel, KKM, kalender, kelas, registri, keanggotaan, penugasan | Mengubah absensi, nilai, jurnal, atau materi guru |
| Jadwal pelajaran dan keputusan usulan jadwal guru | Menyetujui modul ajar, dokumen, atau koreksi absensi guru (milik kepala sekolah) |
| Pengajuan perubahan data murid | Membaca draf materi, tugas, atau umpan balik guru |
| Pengumuman sekolah | Membaca supervisi akademik dan buktinya |
| Pencabutan sesi, audit log, permintaan penghapusan data | Menghapus baris data; yang ada hanya nonaktif |

Semua batas di atas ditegakkan di PostgreSQL (RLS, grant, trigger, RPC `security definer` dengan `school_private.require_administrator()`). Menu dashboard hanya mempermudah navigasi.

## 2. Peta layanan

Dashboard admin (`AdminServiceCenter`) mengelompokkan layanan menjadi tiga kelompok dan menyediakan pencarian, filter kategori, serta pintasan yang dipersonalisasi. Pintasan bawaan: Akun sekolah, Tautan akun, Data sekolah, Pengumuman.

```mermaid
flowchart LR
  D[/dashboard<br/>Pusat layanan admin/]
  subgraph KS[Kelola sekolah]
    S[/sekolah/:kind/]
    TA[/tautan-akun/]
    AS[/akun-sekolah/]
    PD[/perubahan-data/]
    PG[/pengumuman/]
    DK[/dokumen/]
  end
  subgraph PL[Pantau layanan - baca saja]
    MA[/modul-ajar/]
    AB[/absensi/]
    AG[/absensi-guru/]
    JR[/jurnal/]
    JD[/jadwal/]
    LK[/laporan-ketidakhadiran/]
    KB[/kebiasaan/]
    NT[/notifikasi/]
  end
  subgraph AK[Akun]
    AC[/akun/]
    KS2[/kata-sandi/]
  end
  AU[/audit/<br/>cabut sesi/]
  BELL((Lonceng<br/>pendaftar baru))
  D --> KS & PL & AK
  D --> AU
  BELL --> AS
```

`/audit` belum ada di kartu pusat layanan meskipun rutenya aktif untuk admin. **Usulan**: tambahkan kartu "Audit dan keamanan" di kelompok Akun atau Kelola sekolah.

## 3. Siklus kerja dalam satu tahun ajaran

```mermaid
flowchart TD
  A[Persiapan tahun ajaran<br/>bagian 4] --> B[Aktivasi dan penautan akun<br/>bagian 5 dan 6]
  B --> C[Operasi rutin harian/mingguan<br/>bagian 7 sampai 10]
  C --> C
  C --> E[Akhir semester/tahun<br/>bagian 11]
  E --> A
  X[Insiden keamanan<br/>bagian 9] -.kapan saja.-> C
```

## 4. Alur A: persiapan tahun ajaran

Urutan ini wajib karena setiap tabel bergantung pada tabel sebelumnya lewat foreign key.

```mermaid
flowchart TD
  S1[1. Profil sekolah<br/>school_settings] --> S2[2. Tahun ajaran dan semester<br/>academic_years, semesters]
  S2 --> S3[3. Mata pelajaran, KKM, kalender<br/>subjects, grading_settings,<br/>school_calendar_events]
  S2 --> S4[4. Kelas tahun aktif<br/>school_classes]
  S1 --> S5[5. Registri guru dan murid<br/>teachers, students<br/>boleh tanpa akun]
  S4 --> S6[6. Keanggotaan kelas<br/>class_enrollments<br/>maks 1 kelas aktif per murid per tahun]
  S5 --> S6
  S3 --> S7[7. Penugasan guru<br/>teacher_assignments<br/>guru + kelas + mapel]
  S4 --> S7
  S5 --> S7
  S7 --> S8[8. Jadwal pelajaran<br/>/jadwal, save_lesson_schedule]
  S3 --> S9[9. Katalog pendukung<br/>jenis status absensi guru,<br/>jenis dokumen guru]
```

| Langkah | Layar | Validasi server | Status |
| --- | --- | --- | --- |
| Profil, tahun, semester, mapel | `/sekolah` | CHECK panjang teks, unik per tahun | **Ada** |
| Kelas | `/sekolah` | Terikat tahun ajaran | **Ada** |
| Registri guru/murid | `/sekolah` | Nonaktif, bukan hapus (A-12) | **Ada** |
| Keanggotaan | `/sekolah` | Indeks unik parsial menolak dua kelas aktif (A-04) | **Ada** |
| Penugasan | `/sekolah` | Guru, kelas, mapel harus aktif | **Ada** |
| Jadwal | `/jadwal` | Hanya dari penugasan aktif | **Ada** |
| Impor massal registri/keanggotaan | belum ada | | **Celah** (A-11). Usulan: impor XLSX dengan pratinjau, pola sama dengan impor absensi |

**Prinsip layar**: setiap langkah menampilkan prasyarat yang belum terpenuhi (misalnya "Buat tahun ajaran dulu") alih-alih daftar pilihan kosong. **Usulan**: tampilkan daftar periksa persiapan di dashboard admin yang membaca jumlah baris tiap tabel.

## 5. Alur B: aktivasi akun dua langkah

Pendaftaran mandiri diizinkan (D9). Admin memeriksa identitas lalu mengaktifkan dalam dua langkah terpisah, sehingga klik tidak sengaja tidak langsung memberi akses.

```mermaid
sequenceDiagram
  actor U as Pendaftar
  participant Auth as Supabase Auth
  participant DB as PostgreSQL
  actor A as Administrator
  U->>Auth: Daftar di /daftar (nama, email, sandi, peran diminta)
  Auth->>DB: Trigger create_school_profile<br/>role = pending, requested_role = petunjuk
  U->>Auth: Klik tautan verifikasi email
  DB-->>A: Notifikasi lonceng pendaftar baru
  A->>DB: list_pending_school_accounts (maks 200, email terverifikasi)
  Note over A: Cocokkan identitas di luar aplikasi<br/>(tatap muka, dokumen, WA sekolah)
  A->>DB: Langkah 1 verify_school_account_identity(profil, peran)
  DB->>DB: Simpan account_identity_verifications<br/>(verified_role, verified_by, verified_at)
  alt Salah cocok
    A->>DB: reset_school_account_verification(profil)
  end
  A->>DB: Langkah 2 assign_school_role(profil, peran)
  DB->>DB: Tolak bila peran beda dari verified_role (55000)<br/>update profiles.role + profile_role_changes<br/>dalam satu transaksi
  A->>A: Halaman membawa email ke /tautan-akun (LinkPrefill)
  U->>Auth: Masuk ulang, ruang peran terbuka
```

```mermaid
stateDiagram-v2
  [*] --> PendingBelumVerifikasiEmail
  PendingBelumVerifikasiEmail --> PendingMenungguAdmin: verifikasi email
  PendingMenungguAdmin --> IdentitasTerverifikasi: verify_school_account_identity
  IdentitasTerverifikasi --> PendingMenungguAdmin: reset_school_account_verification
  IdentitasTerverifikasi --> IdentitasTerverifikasi: verifikasi ulang dengan peran lain
  IdentitasTerverifikasi --> Berperan: assign_school_role (peran sama)
  Berperan --> Tertaut: set_account_relationship
```

| Galat server | Arti | Pesan yang disarankan untuk admin |
| --- | --- | --- |
| `42501` Administrator role required | Pemanggil bukan admin | "Halaman ini khusus administrator." |
| `23514` Role is not assignable | Peran di luar empat peran sekolah | "Peran ini tidak dapat diberikan lewat aplikasi." |
| `P0002` Account is missing, unverified, or already assigned | Akun hilang, email belum diverifikasi, atau sudah berperan | "Akun belum memverifikasi email atau sudah diaktifkan admin lain. Muat ulang antrean." |
| `55000` Identity must be verified for this role first | Langkah 1 belum dilakukan untuk peran tersebut | "Verifikasi identitas untuk peran ini dulu." |

Celah terkait: tidak ada penolakan pendaftar spam (P-03), antrean terpotong di 200 (A-10), dan peran tidak bisa diubah setelah ditetapkan (A-01). Lihat bagian 12.

## 6. Alur C: penautan akun

Peran saja belum membuka data. Guru perlu tautan ke registri guru dan penugasan; murid perlu tautan ke registri murid dan keanggotaan; wali perlu relasi terverifikasi dengan anak aktif.

```mermaid
flowchart TD
  A[Buka /tautan-akun<br/>atau datang dari aktivasi] --> F[find_school_account email persis<br/>hanya email terverifikasi]
  F -->|tidak ada| N[Pesan: periksa ejaan email<br/>atau minta pengguna verifikasi]
  F -->|ada| K{Jenis tautan}
  K -->|guru| TG[Pilih registri guru]
  K -->|murid| TM[Pilih registri murid]
  K -->|wali| TW[Pilih murid aktif<br/>satu wali boleh banyak anak]
  TG & TM & TW --> R[set_account_relationship<br/>jenis, akun, registri, aktif, alasan]
  R --> EV[(account_relationship_events<br/>append-only)]
  R --> OK[Minta pengguna masuk ulang]
  X[Tautan salah] --> C[set_account_relationship aktif = false<br/>dengan alasan]
  C --> EV
```

- Pencarian sengaja hanya email persis (A-03) agar admin tidak bisa menelusuri daftar profil.
- Salah tautan wali (A-02) berarti wali sempat membaca data anak lain. Prosedur: cabut tautan segera, catat sebagai insiden data anak di audit, beri tahu kepala sekolah.

## 7. Alur D: jadwal dan usulan guru

```mermaid
stateDiagram-v2
  direction LR
  [*] --> pending: guru propose_schedule
  pending --> accepted: admin decide_schedule_proposal<br/>(p_accept = true, alasan wajib)
  pending --> rejected: admin decide_schedule_proposal<br/>(p_accept = false, alasan wajib)
  accepted --> [*]
  rejected --> [*]
```

- Admin menyusun jadwal dengan `save_lesson_schedule`; riwayat tercatat di `lesson_schedule_events`.
- Server menolak menerima usulan bila penugasan pengusul sudah dicabut atau jadwal nonaktif (A-09), dan menolak keputusan kedua atas usulan yang sama (A-08).

## 8. Alur E: pengajuan perubahan data murid

```mermaid
sequenceDiagram
  actor M as Murid
  participant DB as PostgreSQL
  actor A as Administrator
  M->>DB: submit_student_data_change
  DB-->>A: Antrean di /perubahan-data
  opt Murid berubah pikiran
    M->>DB: cancel_student_data_change
  end
  A->>DB: review_student_data_change(id, expected_revision, keputusan, catatan)
  alt approved
    DB->>DB: Nama baru langsung diterapkan ke registri students
  else rejected
    DB->>DB: Tutup pengajuan dengan catatan
  end
  DB->>DB: student_data_change_events
  alt Revisi berubah (admin lain lebih dulu)
    DB-->>A: 40001, muat ulang lalu putuskan lagi
  end
```

## 9. Alur F: keamanan akun dan audit

```mermaid
flowchart TD
  L[Laporan: HP hilang, akun dicurigai,<br/>guru berhenti] --> AU[/audit/<br/>cari akun/]
  AU --> RV[admin_revoke_sessions<br/>hapus auth.sessions akun]
  RV --> SE[(security_audit_events)]
  RV --> MSG[Pesan: N sesi dicabut,<br/>token aktif habis maks 1 jam]
  MSG --> NX{Perlu tindakan lain?}
  NX -->|guru/murid keluar| NA[Nonaktifkan registri<br/>dan cabut tautan]
  NX -->|kehilangan autentikator 2FA| OP[Prosedur operator Supabase<br/>reset faktor TOTP]
  NX -->|sandi bocor| PW[Pengguna ganti sandi<br/>lewat /lupa-kata-sandi]
```

| Kemampuan | Status |
| --- | --- |
| Audit log gabungan per modul (`audit_log`, nama pelaku lewat `audit_actor_names`) | **Ada** |
| Cabut semua sesi akun tertentu, dengan konfirmasi dan tercatat | **Ada** |
| 2FA TOTP opsional untuk admin | **Ada**. **Usulan**: wajibkan 2FA untuk akun administrator |
| Reset 2FA pengguna dari aplikasi | **Celah** (A-07). Sekarang hanya lewat dashboard Supabase |
| Pemulihan bila admin satu-satunya tidak bisa masuk | **Keputusan** (A-06): minimal dua admin dan prosedur operator tertulis |
| CAPTCHA pendaftaran | **Ada, belum aktif** sampai site key Turnstile diisi |

## 10. Alur G: pengumuman

`draft` → `published` → `archived`. Admin dan kepala sekolah sama-sama boleh menulis, menerbitkan, dan mengarsipkan. Semua peran yang masuk membaca pengumuman terbit. Notifikasi hanya berisi petunjuk umum dan tautan.

## 11. Alur H: akhir tahun ajaran dan retensi data

```mermaid
flowchart TD
  T[Tahun ajaran berakhir] --> N1[Buat tahun ajaran dan semester baru]
  N1 --> N2[Buat kelas tahun baru]
  N2 --> N3[Masukkan murid ke kelas baru<br/>keanggotaan lama tetap sebagai histori]
  N3 --> N4[Nonaktifkan registri murid lulus/pindah<br/>dan guru yang berhenti]
  N4 --> N5[Cabut tautan akun yang tidak lagi berhak]
  N5 --> N6[Penugasan dan jadwal baru]
  N4 --> R1[Permintaan penghapusan data<br/>deletion_requests]
  R1 --> R2[pending: admin mengajukan alasan]
  R2 --> R3{Kepala sekolah}
  R3 -->|approved| R4[Admin melaksanakan<br/>lalu catat executed]
  R3 -->|rejected| R5[Selesai dengan catatan]
```

| Bagian | Status |
| --- | --- |
| Pembuatan tahun, kelas, keanggotaan baru | **Ada** (manual per murid) |
| Kenaikan kelas massal | **Celah**. Usulan: RPC "salin kelas ke tahun berikutnya" dengan pratinjau dan pengecualian murid tinggal kelas |
| Tabel `deletion_requests` dan `retention_policies` dengan CHECK konsistensi status | **Ada** di database |
| Layar untuk mengajukan, memutuskan, dan mencatat pelaksanaan penghapusan | **Celah**: belum ada komponen di `src` yang memakai tabel ini (dicek 22 Desember) |
| Masa retensi data anak | **Keputusan** sementara, lihat [draf retensi](../DRAFT_RETENSI_DATA_ANAK.md) dan [prosedur operator](../PROSEDUR_RETENSI_OPERATOR.md) |

## 12. Desain sistem

### 12.1 Lapisan

```mermaid
flowchart LR
  subgraph UI[React - src/features]
    SA[SchoolAccounts.tsx]
    AR[AccountRelationships.tsx]
    MD[MasterData.tsx]
    PB[PendingAccountsBell.tsx]
    AL[AuditLog.tsx]
    SC[Schedules / DataChangeRequests]
  end
  subgraph API[Klien API]
    AAPI[school/accounts-api.ts]
    MAPI[school/master.ts]
    UAPI[audit/api.ts]
  end
  subgraph DB[PostgreSQL]
    G{{school_private.<br/>require_administrator}}
    RPC[RPC security definer]
    RLS[RLS + grant kolom]
    T[(Tabel master dan akun)]
    EV[(Tabel event append-only)]
  end
  SA & PB --> AAPI
  AR --> AAPI
  MD --> MAPI
  AL --> UAPI
  SC --> RPC
  AAPI & UAPI --> RPC
  MAPI --> RLS
  RPC --> G --> T
  RLS --> T
  T -. trigger .-> EV
```

Aturannya: operasi yang menyentuh `profiles` milik orang lain, `auth.*`, atau lebih dari satu tabel selalu lewat RPC. Data master satu tabel boleh lewat PostgREST biasa karena RLS sudah membatasi ke admin.

### 12.2 Daftar RPC administrator

| RPC | Fungsi | Penjaga utama | Jejak |
| --- | --- | --- | --- |
| `list_pending_school_accounts` | Antrean aktivasi | Admin, email terverifikasi, maks 200 | |
| `verify_school_account_identity` | Langkah 1 aktivasi | Admin, akun pending terverifikasi | `account_identity_verifications` |
| `reset_school_account_verification` | Batalkan langkah 1 | Admin, akun masih pending | baris dihapus |
| `assign_school_role` | Langkah 2 aktivasi | Admin, peran sama dengan langkah 1 | `profile_role_changes` |
| `find_school_account` | Cari akun untuk ditautkan | Admin, email persis | |
| `set_account_relationship` | Taut atau cabut registri/anak | Admin, alasan | `account_relationship_events` |
| `save_lesson_schedule` | Simpan jadwal | Admin, penugasan aktif | `lesson_schedule_events` |
| `decide_schedule_proposal` | Putuskan usulan guru | Admin, alasan, usulan masih pending | status usulan |
| `review_student_data_change` | Putuskan perubahan data murid | Admin, `expected_revision` | `student_data_change_events` |
| `admin_revoke_sessions` | Cabut sesi akun | Admin, akun ada | `security_audit_events` |
| `dashboard_overview` | Ringkasan agregat sekolah | Admin atau kepala sekolah | |

### 12.3 Data yang dimiliki administrator

```mermaid
erDiagram
  profiles ||--o| account_identity_verifications : "diverifikasi"
  profiles ||--o{ profile_role_changes : "riwayat peran"
  profiles ||--o{ parent_student_relationships : "wali"
  students ||--o{ parent_student_relationships : "anak"
  profiles ||--o| teachers : "tautan registri"
  profiles ||--o| students : "tautan registri"
  academic_years ||--o{ semesters : ""
  academic_years ||--o{ school_classes : ""
  school_classes ||--o{ class_enrollments : ""
  students ||--o{ class_enrollments : ""
  teachers ||--o{ teacher_assignments : ""
  school_classes ||--o{ teacher_assignments : ""
  subjects ||--o{ teacher_assignments : ""
  teacher_assignments ||--o{ lesson_schedules : ""
  lesson_schedules ||--o{ schedule_proposals : "diusulkan ubah"
  students ||--o{ student_data_change_requests : ""
  profiles ||--o{ security_audit_events : "target"
  profiles ||--o{ deletion_requests : "pengaju"
```

### 12.4 Pola yang wajib diikuti fitur admin baru

1. **RPC baru** memanggil `school_private.require_administrator()` di baris pertama, memakai `security definer` dan `set search_path = ''`, serta `revoke all ... from public, anon` sebelum `grant execute ... to authenticated`.
2. **Mutasi yang bisa bentrok** menerima `expected_revision` dan melempar `40001` bila berubah. UI menampilkan "Data sudah diubah admin lain, muat ulang".
3. **Mutasi yang bisa diulang** menerima `request_id` agar klik ganda atau jaringan putus tidak membuat baris ganda.
4. **Keputusan dan pencabutan wajib alasan** dan menulis ke tabel event append-only, bukan mengubah histori.
5. **Tidak ada `delete`** pada data sekolah; pakai `is_active = false`. Penghapusan nyata hanya lewat alur `deletion_requests` dengan persetujuan kepala sekolah.
6. **Pesan galat** diterjemahkan ke Bahasa Indonesia dengan sapaan *Anda*, menyebut langkah berikutnya, dan tidak menampilkan detail teknis atau data akun lain.
7. **Uji** di `tests/database.test.mjs` (PGlite) mencakup: admin berhasil, peran lain ditolak `42501`, pending ditolak, dan kasus bentrok revisi.

## 13. Celah dan usulan prioritas

| Prioritas | Kode | Celah | Usulan desain |
| --- | --- | --- | --- |
| Tinggi | A-01 | Peran salah tidak bisa diubah | RPC `change_school_role(target, next_role, reason)`: khusus admin, wajib alasan, mencabut semua tautan aktif dan sesi akun, menulis `profile_role_changes`, menolak target administrator |
| Tinggi | A-06 | Admin tunggal jadi titik gagal | Keputusan pemilik: minimal dua admin, prosedur operator tertulis di [runbook](../RUNBOOK_OPERASIONAL.md) |
| Tinggi | — | Belum ada layar penghapusan data | Halaman `/penghapusan-data`: admin ajukan, kepala sekolah putuskan, admin catat pelaksanaan; status mengikuti CHECK tabel |
| Sedang | P-03 | Pendaftar spam menumpuk | RPC `archive_pending_account(target, reason)`; akun diarsipkan, tidak dihapus, hilang dari antrean |
| Sedang | A-10 | Antrean terpotong 200 | Paginasi kursor `created_at, profile_id` dan pencarian nama/email di RPC |
| Sedang | A-07 | Reset 2FA hanya lewat dashboard Supabase | Edge Function admin reset faktor TOTP dengan audit, atau prosedur operator tertulis |
| Sedang | A-11 | Belum ada impor massal registri | Impor XLSX dengan pratinjau dan laporan baris gagal, mengikuti pola impor absensi |
| Sedang | — | Kenaikan kelas manual | RPC salin keanggotaan ke tahun berikutnya dengan pratinjau |
| Rendah | — | `/audit` tidak ada di pusat layanan | Tambah kartu layanan |
| Rendah | — | Tidak ada daftar periksa persiapan tahun ajaran | Kartu progres di dashboard admin dari jumlah baris tiap tabel master |

## 14. Daftar periksa UAT administrator

Dijalankan dengan akun sekolah nyata pada produksi atau staging, bukan API tiruan.

- [ ] Admin membuat tahun ajaran, semester, mapel, kelas, registri, keanggotaan, penugasan, dan jadwal secara berurutan tanpa galat.
- [ ] Murid yang sama tidak bisa dimasukkan ke dua kelas aktif pada satu tahun.
- [ ] Pendaftar baru dengan email terverifikasi muncul di lonceng dan antrean; yang belum verifikasi tidak muncul.
- [ ] `assign_school_role` ditolak sebelum langkah 1 dan ditolak bila perannya berbeda dari langkah 1.
- [ ] Setelah aktivasi dan penautan, guru melihat kelas tugasnya saja dan wali melihat anak tertautnya saja.
- [ ] Pencabutan tautan wali langsung menutup data anak setelah wali memuat ulang.
- [ ] Usulan jadwal diterima dan ditolak dengan alasan; keputusan kedua ditolak.
- [ ] Pengajuan perubahan nama murid yang disetujui tampil di registri.
- [ ] Cabut sesi akun uji, lalu akun itu diminta masuk ulang paling lama 1 jam kemudian, dan kejadian tercatat di `/audit`.
- [ ] Admin tidak bisa mengubah absensi, nilai, modul ajar, atau membaca supervisi (coba lewat URL langsung).
