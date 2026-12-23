# Arsitektur backend SI STIR HEBAT

Status: desain, 23 Desember 2026. Disusun dari migrasi, kode, dan dokumen di repo.

Dokumen ini memetakan sisi server: Supabase (Auth, PostgreSQL, PostgREST, RPC, Storage) dan hosting statis. Tujuannya agar backend **responsif** (cepat menjawab di ponsel dan Wi-Fi sekolah) dan **efisien** (sedikit permintaan, sedikit kerja database, biaya rendah). Lapisan pemanggil di browser (hook, cache, retry, UI optimistis, keputusan K1/K2) dibahas di [ARSITEKTUR_API.md](ARSITEKTUR_API.md) dan tidak diulang di sini.

Sumber yang lebih tinggi tetap berlaku bila berbeda: [DECISIONS.md](DECISIONS.md), [ARSITEKTUR_DATABASE.md](ARSITEKTUR_DATABASE.md), [RBAC_MATRIX.md](RBAC_MATRIX.md), [INFRA_SCALING_CACHE_DB.md](INFRA_SCALING_CACHE_DB.md).

Label status mengikuti [desain-sistem/README.md](desain-sistem/README.md):

- **Ada**: sudah diterapkan di migrasi atau kode lokal dan diuji (PGlite, tes unit, atau tes browser).
- **Celah**: kebutuhan nyata yang belum punya jalur.
- **Keputusan**: pilihan milik pemilik sebelum dikerjakan.
- **Usulan**: saran dokumen ini, belum diputuskan.

## 1. Mind map backend

```mermaid
mindmap
  root((Backend SI STIR HEBAT))
    Permukaan layanan
      Auth email dan kata sandi
      TOTP dua langkah
      PostgREST baca tulis tabel
      RPC transaksi dan agregat
      Storage privat tiga bucket
      Realtime belum dipakai
    Data
      Skema public 57 tabel
      Skema school_private helper dan trigger
      Skema drift_archive karantina
      Delapan domain sekolah
    Otorisasi
      RLS aktif di semua tabel
      Grant tabel dan kolom minimum
      Helper can_star stable
      RPC security definer search_path kosong
      Menu tersembunyi bukan otorisasi
    Integritas
      request_id idempoten
      revision dan galat 40001
      Snapshot nama dan roster
      Tabel events append only
      Trigger guard per alur kerja
    Notifikasi
      Trigger memanggil emit_notification
      event_key anti duplikat
      Hitung belum dibaca tiap 30 detik
    Performa
      Semua FK berindeks
      RPC dashboard_overview
      Halaman 25 baris dan sentinel
      select auth.uid di policy
      Kolom eksplisit tanpa select bintang
    Hosting
      Aset statis di CDN edge
      Aset hash immutable satu tahun
      Service worker tanpa cache Supabase
      Vercel aktif Cloudflare transisi
    Operasi
      Migrasi immutable dan berurutan
      Replay PGlite dan CI db
      Security dan Performance Advisor
      Backup dan uji pemulihan
```

Ringkasnya: **tidak ada server aplikasi sendiri** (D4). Browser memanggil Supabase langsung dengan publishable key dan JWT pengguna. Semua otorisasi, validasi lintas tabel, audit, dan notifikasi terjadi di PostgreSQL. Hosting hanya menyajikan berkas statis.

## 2. Bentuk sistem dan jalur permintaan

```mermaid
flowchart LR
  subgraph Edge["Edge CDN"]
    H["HTML, JS, CSS<br/>Vercel aktif<br/>Cloudflare Workers transisi D15"]
  end
  subgraph Browser
    SPA["SPA React"]
    SW["Service worker<br/>cangkang aplikasi + antrean presensi"]
  end
  subgraph Supabase["Supabase satu region"]
    AU["Auth<br/>JWT, TOTP, batas laju"]
    GW["API gateway"]
    PR["PostgREST"]
    PG[("PostgreSQL<br/>RLS + helper + trigger")]
    ST["Storage privat"]
  end
  H --> SPA
  SPA <--> SW
  SPA -->|login, refresh token| AU
  SPA -->|JWT| GW
  GW --> PR --> PG
  GW --> ST
  ST -->|policy cek baris induk| PG
```

Satu permintaan data melewati: jaringan browser ke region Supabase, gateway memeriksa JWT, PostgREST menyusun SQL, PostgreSQL menjalankan RLS lalu query, hasil dikirim balik sebagai JSON.

| Sumber latensi | Porsi biasa | Cara menekan |
| --- | --- | --- |
| Pulang-pergi jaringan ke region | terbesar di ponsel 4G | kurangi jumlah permintaan per layar (RPC agregat), paralelkan sisanya |
| Handshake TLS dan refresh token | sekali per sesi atau per jam | biarkan klien Supabase memakai ulang koneksi; jangan membuat klien baru per halaman |
| Evaluasi RLS | kecil bila helper `stable` dan `(select auth.uid())` | sudah diterapkan; jaga untuk policy baru |
| Eksekusi query | kecil bila ada indeks yang cocok | indeks mengikuti filter + `order`; ukur dengan `EXPLAIN` |
| Ukuran respons | sedang pada daftar panjang | kolom eksplisit, 25 baris, isi panjang hanya di detail |
| Signed URL Storage | satu permintaan per berkas | buat saat berkas dibuka, bukan untuk seluruh daftar |

## 3. Permukaan layanan

```mermaid
mindmap
  root((Pilih permukaan))
    PostgREST
      Satu tabel atau view sederhana
      Daftar berhalaman
      Embed relasi untuk hindari N+1
    RPC
      Transaksi beberapa tabel
      Agregat untuk dashboard
      Idempotensi dan audit sekaligus
      Validasi lintas tabel
    Storage
      Berkas biner
      Path terikat baris induk
      Signed URL berumur pendek
    Auth
      Sesi dan token
      TOTP
      Batas laju login
```

| Permukaan | Dipakai bila | Status |
| --- | --- | --- |
| PostgREST | baca/tulis satu tabel, otorisasi cukup dengan RLS | **Ada** |
| RPC `security definer` | operasi butuh transaksi, audit, atau agregasi. Contoh: `dashboard_overview`, `record_attendance`, `import_attendance`, `assign_school_role`, `review_guardian_absence_report`, `count_unread_notifications` | **Ada**. Security Advisor mencatat 20 RPC yang dapat dipanggil `authenticated`; masing-masing memeriksa peran di badan fungsi, `search_path = ''`, tanpa EXECUTE untuk `anon` ([detail](ARSITEKTUR_DATABASE.md#batas-transaksi-dan-akses)) |
| Storage | `supervision-evidence`, `school-documents`, `class-material-files`, semuanya privat | **Ada** |
| Realtime | notifikasi dan pesan langsung | **Keputusan** (lihat bagian 7) |
| Edge Functions | integrasi pihak ketiga yang butuh rahasia (WhatsApp Business, Google Drive) | **Keputusan**. Belum ada; [PROJECT_STATUS](PROJECT_STATUS.md) menyebut ini menunggu pemilik |

Aturan pemilihan: mulai dari PostgREST. Naik ke RPC hanya bila satu layar butuh 3+ permintaan, bila operasi harus atomik, atau bila perlu audit dalam transaksi yang sama. Edge Function hanya untuk hal yang tidak bisa dilakukan di PostgreSQL (rahasia pihak ketiga, panggilan HTTP keluar).

## 4. Data dan otorisasi

Rincian tabel, ERD, dan konvensi kolom ada di [ARSITEKTUR_DATABASE.md](ARSITEKTUR_DATABASE.md). Bagian ini hanya menegaskan pola yang memengaruhi kecepatan.

```mermaid
mindmap
  root((Otorisasi murah))
    Policy
      Satu policy permissive per tabel aksi peran
      auth.uid dibungkus select
      Panggil helper can_star
    Helper school_private
      language sql stable
      security definer
      search_path kosong
      Tidak diekspos Data API
    Grant
      Kolom yang boleh diubah saja
      Events tanpa UPDATE dan DELETE
    Trigger
      Isi pelaku dari auth.uid
      Guard transisi status
      Audit dalam transaksi sama
```

| Pola | Mengapa cepat | Status |
| --- | --- | --- |
| `(select auth.uid())` di setiap policy | PostgreSQL menghitungnya sekali per query, bukan per baris | **Ada**. Diperiksa 23 Desember: tidak ada `auth.uid()` tanpa pembungkus di dalam `create policy` |
| Helper `can_*` bertanda `stable` | perencana query boleh menyimpan hasil dalam satu pernyataan | **Ada** |
| Satu policy permissive per tabel/aksi/peran | policy ganda dievaluasi semua lalu di-OR; satu policy gabungan lebih murah | **Ada** sejak migrasi ke-53 dan ke-54 (Performance Advisor 0006 bersih) |
| Indeks pada setiap FK | join dan pemeriksaan relasi di helper tidak memindai tabel | **Ada** (migrasi `20261125090000`). Migrasi memuat sekitar 129 pernyataan `create index` |
| Helper yang memeriksa relasi guru/wali memakai indeks keanggotaan aktif | pemeriksaan roster tidak tumbuh dengan jumlah tahun ajaran | **Ada** |

## 5. Integritas yang juga mempercepat

Pola integritas berikut mencegah kerja ulang dan permintaan ganda saat jaringan sekolah tidak stabil.

| Pola | Efek pada responsivitas | Status |
| --- | --- | --- |
| `request_id` dari klien + indeks unik | klien boleh mengulang tanpa membuat baris ganda; antrean presensi offline aman dikirim ulang | **Ada** |
| `revision` + galat `40001` | dua orang mengubah data yang sama tidak saling menimpa; klien cukup memuat ulang satu baris | **Ada** |
| Snapshot nama dan roster | laporan historis tidak perlu join ke master data yang mungkin sudah berubah | **Ada** |
| Tabel `*_events` append-only | audit ditulis di transaksi yang sama, tanpa panggilan kedua dari klien | **Ada** |
| Trigger guard | validasi transisi status di database; klien tidak perlu membaca dulu sebelum menulis | **Ada** |

## 6. Alur notifikasi

```mermaid
sequenceDiagram
  participant G as Guru atau admin
  participant DB as PostgreSQL
  participant N as notifications
  participant W as Wali atau murid
  G->>DB: terbitkan nilai, pengumuman, dokumen
  DB->>DB: trigger notify_*
  DB->>N: emit_notification dengan event_key, on conflict do nothing
  loop paling sering tiap 30 detik
    W->>DB: rpc count_unread_notifications
  end
  W->>DB: buka daftar notifikasi, 25 baris
  W->>DB: rpc mark_notification_read
```

- **Ada**: fan-out terjadi di trigger yang sama dengan perubahan sumber, jadi tidak ada job latar yang bisa tertinggal. `event_key` unik per penerima mencegah notifikasi ganda saat trigger terpanggil ulang.
- **Ada**: penghitung belum dibaca paling sering sekali per 30 detik per tab, bukan di setiap pindah halaman ([INFRA_SCALING_CACHE_DB.md](INFRA_SCALING_CACHE_DB.md)).
- **Celah**: fan-out pengumuman ke seluruh wali dan murid ditulis satu baris per penerima dalam transaksi penerbitan. Untuk satu sekolah (ratusan penerima) ini wajar. Bila penerima mencapai ribuan, penerbitan pengumuman akan terasa lambat. Ukur dulu sebelum mengubah.

## 7. Responsif

```mermaid
mindmap
  root((Responsif))
    Sedikit pulang pergi
      Satu layar satu RPC agregat
      Sisanya paralel
      Embed relasi
    Kerja database kecil
      Sentinel ganti count exact
      Keyset untuk daftar tumbuh
      Indeks ikut filter dan urutan
    Respons kecil
      25 baris
      Kolom eksplisit
      Signed URL saat dibuka
    Tahan jaringan buruk
      request_id dan retry
      Antrean presensi offline
      Batas laju per IP sekolah
    Edge
      Aset immutable
      HTML must revalidate
      Region dekat pengguna
```

Target respons (diukur dari browser di ponsel dengan throttling 4G, data sekolah perwakilan):

| Aksi | Target | Status |
| --- | --- | --- |
| Buka dashboard per peran | 1 sampai 2 permintaan data, tampil < 1,5 detik | **Ada** untuk kepala sekolah/admin (`dashboard_overview`). **Celah** untuk guru, wali, murid |
| Buka daftar (pesan, tugas, jurnal) | 1 permintaan, < 300 ms di sisi database | **Ada** untuk batas 25 baris. **Celah** untuk `count: 'exact'` yang masih tersisa |
| Simpan presensi satu kelas | 1 RPC, aman diulang | **Ada** (`record_attendance`, antrean offline) |
| Penerbitan pengumuman | < 1 detik termasuk fan-out | **Ada** pada skala sekarang; lihat celah bagian 6 |
| Login satu kelas serentak dari satu Wi-Fi | tanpa galat "too many requests" | **Keputusan**: batas laju Auth per IP di dashboard Supabase ([INFRA_SCALING_CACHE_DB.md](INFRA_SCALING_CACHE_DB.md)) |

## 8. Efisien

```mermaid
mindmap
  root((Efisien))
    Database
      Indeks hanya setelah EXPLAIN
      Tanpa count exact
      Agregat di SQL bukan di browser
    Jaringan
      Tanpa cache CDN untuk data
      Aset dikompresi dan di cache
      PDF dan Excel dimuat saat perlu
    Biaya
      Paket dan compute sesuai beban
      SMTP sendiri untuk email massal
      Tanpa server tambahan
    Operasi
      Advisor sesudah ada data nyata
      Tinjau indeks unused setelah satu semester
```

| Aturan | Penerapan | Status |
| --- | --- | --- |
| Hitung dengan hemat | ganti `count: 'exact'` (18 tempat, [ARSITEKTUR_API.md](ARSITEKTUR_API.md)) dengan sentinel `limit + 1`, angka dari RPC agregat, atau `count: 'estimated'` berlabel "sekitar" | **Celah** |
| Keyset untuk daftar yang terus tumbuh | `(created_at, id) < cursor` untuk pesan, notifikasi, audit, presensi, jurnal; biaya tetap berapa pun halamannya. Butuh indeks komposit `(pemilik, created_at desc, id desc)` | **Usulan** |
| RPC agregat per dashboard | meniru `dashboard_overview` untuk guru, wali, murid; satu JSON per layar dengan cakupan per peran, diuji di PGlite | **Usulan** |
| Indeks parsial status | `academic_supervisions(stage)`, `teaching_modules(status)`, `announcements(status)`, `is_active` di registri ([AUDIT_PERFORMA.md](AUDIT_PERFORMA.md) P-01) hanya bila `EXPLAIN (ANALYZE, BUFFERS)` dengan data perwakilan menunjukkan pemindaian penuh | **Usulan** |
| Agregat rekap absensi | ganti fan-out 32 permintaan rekap (P-04) dengan satu RPC bila rekap lintas kelas dibutuhkan | **Usulan** |
| Jangan cache respons data di CDN atau service worker | isi tergantung akun dan RLS | **Ada** |
| Aset statis immutable | `/assets/*` `max-age=31536000, immutable`, HTML `must-revalidate`, `sw.js` `no-cache` | **Ada** di Vercel. Cloudflare perlu header yang setara sebelum dialihkan |
| SMTP sendiri | email bawaan Supabase sangat terbatas per jam; reset kata sandi massal butuh SMTP | **Keputusan** |
| Paket dan compute | Pro untuk backup harian dan tanpa jeda; naikkan compute hanya bila CPU > 70% terus-menerus | **Keputusan** |
| Tanpa server tambahan | tidak ada fungsi serverless, tidak ada server API | **Ada** (D4) |

## 9. Keputusan terbuka untuk pemilik

| ID | Pertanyaan | Rekomendasi |
| --- | --- | --- |
| B1 | Notifikasi: tetap polling 30 detik atau pakai Supabase Realtime? | Tetap polling. Realtime menambah koneksi websocket per tab dan perlu policy Realtime terpisah, sementara manfaatnya kecil untuk notifikasi sekolah. Tinjau ulang bila fitur pesan langsung menjadi penting. |
| B2 | Edge Function untuk WhatsApp Business atau Google Drive? | Tunda sampai akun dan kredensial sekolah jelas. Bila disetujui, rahasia disimpan sebagai secret Edge Function, bukan di klien atau tabel. |
| B3 | Batas laju Auth per IP | Naikkan sesuai jumlah murid satu kelas yang login bersamaan dari satu Wi-Fi, lalu uji di staging, bukan produksi. |
| B4 | SMTP dan paket Supabase | SMTP sekolah atau layanan transaksional; paket Pro sebelum UAT penuh. |
| B5 | Job terjadwal (`pg_cron`) untuk pembersihan draf dan pengingat | Belum perlu. Retensi tetap prosedur operator manual (D5); tidak ada penghapusan otomatis. |

Keputusan dependensi klien (zod, TanStack Query) ada di [ARSITEKTUR_API.md](ARSITEKTUR_API.md) sebagai K1 dan K2.

## 10. Rencana bertahap

Setiap tahap adalah PR kecil dengan tes ditulis lebih dulu. Tahap yang menyentuh database memakai migrasi baru, lulus PGlite dan CI `db`, lalu diterapkan ke produksi hanya dengan persetujuan pemilik ([RUNBOOK_STAGING_DAN_MIGRASI.md](RUNBOOK_STAGING_DAN_MIGRASI.md)).

| Tahap | Isi | Bukti selesai |
| --- | --- | --- |
| 1 | Ukur: catat jumlah permintaan per layar di tes browser; `EXPLAIN` query daftar utama di PGlite dengan data sintetis satu sekolah | angka dasar tertulis di [AUDIT_PERFORMA.md](AUDIT_PERFORMA.md) |
| 2 | Hapus `count: 'exact'` yang tidak perlu (sisi klien, lihat ARSITEKTUR_API tahap 5) | grep CI: 0 tanpa alasan tertulis |
| 3 | RPC agregat dashboard guru, wali, murid | tes PGlite cakupan per peran + tes penolakan; dashboard 1 sampai 2 permintaan |
| 4 | Keyset + indeks komposit untuk pesan, notifikasi, audit | `EXPLAIN` memakai indeks; halaman ke-20 secepat halaman pertama |
| 5 | Indeks parsial status hanya yang terbukti perlu dari tahap 1 | `EXPLAIN` sebelum dan sesudah |
| 6 | Konfigurasi dashboard Supabase (B3, B4) oleh pemilik | uji login serentak di staging |
| 7 | Header cache Cloudflare setara Vercel sebelum peralihan domain | `curl -I` pada `/`, `/assets/*`, `/sw.js` |

## 11. Ukuran keberhasilan

| Indikator | Target | Cara ukur |
| --- | --- | --- |
| Permintaan data saat membuka dashboard | 1 sampai 2 untuk semua peran | tes browser menghitung request ke Supabase |
| Waktu query daftar di database | < 50 ms pada data satu sekolah | `EXPLAIN ANALYZE`, Supabase Reports |
| `count: 'exact'` | 0 tanpa alasan tertulis | grep di CI |
| Policy dengan `auth.uid()` tanpa `select` | 0 | pemeriksaan di tes database |
| Galat 429 Auth saat UAT satu kelas | 0 | log Auth Supabase |
| CPU database | < 70% pada jam sibuk | Supabase Reports |
