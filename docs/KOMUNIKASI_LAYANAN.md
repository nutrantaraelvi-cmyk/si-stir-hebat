# Desain API dan komunikasi layanan SI STIR HEBAT

Status: desain, 23 Desember 2026. Disusun dari kode, migrasi, dan dokumen di repo.

Dokumen ini menjawab satu pertanyaan untuk setiap alur data: **metode komunikasi apa yang dipakai, dan kenapa**. Aturannya satu kalimat: pilih metode berdasarkan latensi yang dibutuhkan, arah aliran data, dan jaminan pengiriman, bukan berdasarkan tren.

Yang tidak diulang di sini:

- Lapisan klien (hook, cache TanStack Query, retry, paginasi, `ApiError`): [ARSITEKTUR_API.md](ARSITEKTUR_API.md).
- Permukaan server (Auth, PostgREST, RPC, Storage, hosting, keputusan B1-B5): [ARSITEKTUR_BACKEND.md](ARSITEKTUR_BACKEND.md).
- Tanda tangan fungsi per domain: [API_CONTRACT.md](API_CONTRACT.md).

Label status mengikuti [desain-sistem/README.md](desain-sistem/README.md): **Ada**, **Celah**, **Keputusan**, **Usulan**.

## 1. Ringkasan per metode

| Metode | Dipakai di SI STIR HEBAT? | Alasan |
| --- | --- | --- |
| REST | **Ada**, metode utama | PostgREST dari Supabase: tabel/view + RPC lewat HTTP, diamankan RLS |
| GraphQL | Tidak | `pg_graphql` tersedia di Supabase, tetapi tidak ada masalah yang dipecahkannya di sini (lihat 2.2) |
| gRPC + Protocol Buffers | Tidak | Butuh server sendiri dan HTTP/2 end-to-end; browser tidak bisa memakainya langsung |
| WebSocket | Belum (B1) | Supabase Realtime memakai WebSocket. Ditunda sampai ada fitur yang benar-benar butuh dorongan instan |
| Server-Sent Events | Tidak | Supabase tidak menyediakan SSE untuk perubahan data; Realtime adalah padanannya |
| Webhook | Belum | Hanya relevan bila ada integrasi pihak ketiga (WhatsApp Business, Google), lewat Edge Function (B2) |
| Polling | **Ada**, berbasis kejadian | Hitungan notifikasi dan akun pending dimuat ulang saat pindah halaman, fokus, atau interval longgar |
| Sinkron | **Ada**, default | Semua mutasi menunggu jawaban server sebelum UI menyatakan berhasil |
| Asinkron | **Ada**, terbatas | Antrean presensi offline; notifikasi dibuat trigger di transaksi yang sama, dibaca kemudian |

## 2. Pemilihan metode

### 2.1 REST lewat PostgREST dan RPC (**Ada**)

Semua baca/tulis berjalan sebagai HTTP ke PostgREST. Pembagiannya sudah ditetapkan di [ARSITEKTUR_BACKEND.md](ARSITEKTUR_BACKEND.md) bagian 3: mulai dari `from(...)`, naik ke RPC bila satu layar butuh 3+ permintaan, operasi harus atomik, atau perlu audit dalam transaksi yang sama.

Konvensi kontrak yang berlaku (dan diperiksa saat review):

| Aspek | Aturan |
| --- | --- |
| Nama | Fungsi klien berbahasa Indonesia (`daftar*`, `buat*`, `ubah*`); tabel/RPC berbahasa Inggris snake_case |
| Kolom | Daftar kolom eksplisit per entitas; tidak ada `select('*')` |
| Parameter | Nilai dari pengguna selalu lewat builder (`.eq`, `.ilike`) atau argumen RPC, tidak pernah disusun ke string filter |
| Respons RPC `json` | Divalidasi bentuknya di klien (`src/lib/api/parse.ts`) |
| Error | Dinormalisasi ke `ApiError.code` (`src/lib/api/errors.ts`); teks Postgres tidak ditampilkan |

### 2.2 Kenapa tidak GraphQL

GraphQL berguna ketika banyak klien berbeda butuh bentuk data berbeda dari banyak sumber. Di sini hanya ada satu klien (SPA) dan satu sumber (PostgreSQL). Dua masalah yang biasanya dipecahkan GraphQL sudah tertangani:

- **Over-fetching**: kolom eksplisit di PostgREST.
- **Banyak round trip**: embed relasi PostgREST (`kelas(nama)`) dan RPC agregat (`dashboard_overview`).

Menambah `pg_graphql` berarti permukaan serangan kedua dengan aturan grant dan introspeksi yang harus dijaga. Biaya itu tidak sebanding. **Usulan:** pastikan ekstensi `pg_graphql` tetap nonaktif atau tanpa grant untuk `anon`; periksa di Supabase Dashboard sebelum rilis.

### 2.3 Kenapa tidak gRPC

gRPC cocok untuk komunikasi antarlayanan backend dengan kontrak ketat dan lalu lintas tinggi. SI STIR HEBAT tidak punya layanan backend sendiri: SPA statis langsung ke Supabase ([SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md) bagian 10). Tidak ada tempat untuk gRPC.

### 2.4 Polling, long polling, dan dorongan (WebSocket/SSE)

Kebutuhan kesegaran per alur data:

| Alur | Kesegaran yang dibutuhkan | Metode sekarang | Status |
| --- | --- | --- | --- |
| Hitungan notifikasi belum dibaca | Menit | Muat ulang saat pindah halaman, fokus jendela, kembali ke tab; maks sekali per 30 detik; perubahan di aplikasi sendiri memaksa muat ulang (`use-unread-notifications.ts`) | **Ada** |
| Lonceng akun pending (admin) | Menit | Interval 60 detik, hanya saat tab terlihat (`PendingAccountsBell.tsx`) | **Ada** |
| Pengumuman, jadwal, materi | Jam | Muat saat halaman dibuka | **Ada** |
| Pesan guru-wali | Menit (bukan obrolan langsung) | Muat saat halaman dibuka | **Ada** |
| Rekap presensi pagi di dashboard kepala sekolah | Menit | Muat saat dibuka | **Ada** |

Catatan: yang dipakai bukan polling interval murni. Hitungan notifikasi dipicu kejadian (navigasi, fokus) dengan batas jarak 30 detik, sehingga tab yang ditinggalkan tidak membebani database. Ini lebih hemat daripada polling tetap dan cukup untuk notifikasi sekolah.

Long polling tidak relevan: PostgREST menjawab segera dan tidak menahan permintaan.

**B1 tetap: tidak memakai Realtime sekarang.** Alasan (dari [ARSITEKTUR_BACKEND.md](ARSITEKTUR_BACKEND.md) bagian 7): satu koneksi WebSocket per tab, policy Realtime terpisah yang harus diuji, dan kuota koneksi paket Supabase. Pemicu untuk meninjau ulang:

1. Pemilik meminta pesan guru-wali terasa seperti obrolan (balasan dalam detik).
2. Ada fitur yang salah bila data terlambat, misalnya penguncian presensi bersama oleh dua guru di kelas yang sama.

Bila salah satu terjadi, pakai Realtime `postgres_changes` hanya untuk tabel itu, berlangganan saat halaman terbuka saja, dan tetap muat ulang lewat REST saat tersambung kembali (Realtime tidak menjamin pengiriman setiap kejadian).

### 2.5 Webhook (**Celah**, menunggu B2)

Belum ada sistem lain yang mengirim atau menerima kejadian. Tombol WhatsApp sekarang hanya tautan `wa.me` dari browser (`src/lib/whatsapp.ts`), bukan integrasi.

Bila WhatsApp Business atau Google Drive disetujui (B2), aturan untuk webhook masuk:

| Aturan | Alasan |
| --- | --- |
| Diterima di Edge Function, bukan di tabel publik | Rahasia dan verifikasi di server |
| Verifikasi tanda tangan HMAC penyedia sebelum memproses apa pun | Menolak kiriman palsu |
| Simpan `event_id` penyedia dengan indeks unik; kejadian ganda dijawab 200 tanpa diproses ulang | Penyedia mengirim ulang saat timeout |
| Jawab cepat (2xx), kerja berat dilakukan setelahnya | Penyedia menganggap lambat sebagai gagal |
| Tulis ke database lewat RPC `security definer` dengan service role hanya di Edge Function | Satu jalur tulis yang diaudit |

### 2.6 Sinkron dan asinkron

**Sinkron (default).** Guru menekan "Simpan", UI menunggu RPC, lalu menyatakan berhasil atau gagal. Untuk aksi berdampak (nilai, presensi final, persetujuan dokumen, perubahan data murid) ini wajib: pengguna harus tahu pasti hasilnya.

**Asinkron yang sudah ada:**

| Alur | Bentuk | Jaminan |
| --- | --- | --- |
| Antrean presensi offline | Disimpan di browser, dikirim ulang saat online | `request_id` dari klien + indeks unik: kirim ulang tidak menggandakan baris |
| Notifikasi | Trigger membuat baris di transaksi yang sama dengan kejadian; penerima membacanya kemudian | `event_key` unik per penerima + `ON CONFLICT DO NOTHING` |
| Parsing XLSX | Web Worker di browser | Tidak memblokir UI |

**Tidak perlu** antrean pesan (RabbitMQ, SQS) atau `pg_cron`. Volume satu sekolah kecil, dan semua kerja selesai dalam satu transaksi. Tinjau ulang hanya bila ada kerja yang lebih lama dari batas waktu permintaan (misalnya rapor PDF satu sekolah dibuat di server) atau pengingat terjadwal (B5).

## 3. Kontrak, paginasi, dan versioning

### 3.1 Kontrak

Sumber kebenaran kontrak adalah migrasi SQL (tabel, view, tanda tangan RPC, policy) ditambah [API_CONTRACT.md](API_CONTRACT.md) untuk fungsi klien.

**Celah:** tipe TypeScript ditulis tangan per domain; tidak ada `supabase gen types`. Akibatnya kolom yang diganti nama di migrasi tidak terdeteksi saat kompilasi. **Usulan:** tambahkan skrip `npm run types` yang menghasilkan `src/lib/database.types.ts` dari database lokal, dan job CI yang gagal bila berkas itu berbeda dari hasil generate.

### 3.2 Paginasi

Sudah ditetapkan di [ARSITEKTUR_API.md](ARSITEKTUR_API.md) bagian 4.1: 25 baris, sentinel `hasMore`, keyset untuk daftar yang terus tumbuh. Batas server `max_rows = 1000` di `supabase/config.toml` adalah jaring pengaman, bukan ukuran halaman.

### 3.3 Versioning

PostgREST tidak punya versi di URL (`/v1/...` milik Supabase tetap). Versi API di sini sebenarnya adalah **skema database**, dan masalahnya nyata: klien lama tetap hidup setelah rilis.

Klien lama datang dari:

- Tab yang dibiarkan terbuka berhari-hari (komputer sekolah).
- Cangkang aplikasi dari service worker yang belum diperbarui.
- Ponsel wali yang jarang membuka aplikasi.

`register-sw.ts` sudah memuat ulang sekali saat chunk lama hilang (**Ada**), tetapi itu hanya menyelamatkan kode yang belum dimuat. Halaman yang sudah terbuka tetap memanggil kolom dan RPC versi lama.

Aturan perubahan skema (**Usulan**, diterapkan lewat review migrasi):

| Jenis perubahan | Boleh langsung? | Cara aman |
| --- | --- | --- |
| Tambah tabel, kolom nullable/berdefault, RPC baru | Ya | - |
| Tambah parameter RPC | Ya, bila berdefault | `p_baru text default null`; klien lama tetap bekerja |
| Ganti nama atau hapus kolom/RPC | Tidak | Expand-contract: (1) tambah yang baru, (2) rilis klien yang memakai yang baru, (3) hapus yang lama di migrasi terpisah minimal 7 hari setelah rilis klien |
| Ubah arti nilai (enum, satuan) | Tidak | Kolom atau nilai enum baru; jangan mengubah arti yang lama |
| Ubah tipe kembalian RPC | Tidak | RPC baru dengan akhiran `_v2`; yang lama dihapus mengikuti jendela 7 hari |
| Perketat RLS | Ya, bila memang aturan akses | Klien lama mendapat `forbidden` yang sudah ditangani `ApiError` |

**Usulan tambahan:** sematkan versi build (`import.meta.env` + hash commit) di klien dan tampilkan ajakan "Versi baru tersedia, muat ulang" saat service worker menemukan cangkang baru, alih-alih menunggu pengguna menutup tab.

### 3.4 Kompatibilitas mundur dan idempotensi

| Pola | Status | Tempat |
| --- | --- | --- |
| ID permintaan dari klien untuk tulis yang bisa diulang | **Ada** | presensi murid, presensi guru, pesan, pengajuan perubahan data murid |
| Fingerprint muatan: ID sama + muatan beda ditolak | **Ada** | RPC perubahan data murid (DECISIONS.md) |
| Kunci revisi (`expectedRevision`) melawan tulis bersamaan | **Ada** | dokumen sekolah, publikasi asesmen |
| `event_key` unik untuk notifikasi | **Ada** | trigger notifikasi |
| Retry otomatis hanya untuk operasi idempoten | **Ada** | `src/lib/api/retry.ts` |
| Tulis idempoten di semua RPC yang dipanggil dari tombol "Coba lagi" | **Celah** | Periksa RPC yang belum menerima `request_id` saat domain dipindah ke pola hook (tahap 3-4 ARSITEKTUR_API) |

## 4. Keputusan terbuka

| No | Pertanyaan | Rekomendasi |
| --- | --- | --- |
| C1 | Aturan expand-contract dan jendela 7 hari untuk perubahan skema (3.3) dijadikan aturan resmi? | Ya. Catat di DECISIONS.md dan tambahkan ke checklist review migrasi |
| C2 | Tambah `supabase gen types` + cek CI (3.1)? | Ya. Satu skrip dan satu job, tanpa dependensi baru |
| C3 | Ajakan "Versi baru tersedia" (3.3)? | Ya, setelah peralihan ke Cloudflare selesai agar header `sw.js` sudah pasti `no-cache` |
| B1 | Realtime | Tetap ditunda (2.4), dengan dua pemicu tinjau ulang di atas |
| B2 | Webhook / Edge Function pihak ketiga | Tetap menunggu kredensial sekolah; aturan di 2.5 berlaku saat dimulai |

## 5. Rencana bertahap

Setiap langkah PR kecil terpisah dengan tes ditulis lebih dulu.

| Langkah | Isi | Bukti selesai |
| --- | --- | --- |
| 1 | Periksa `pg_graphql`: nonaktif atau tanpa grant `anon`/`authenticated` | Tangkapan konfigurasi atau query `pg_extension` dicatat di PROJECT_STATUS. **Tertunda 23 Des 2026:** proyek hosted berstatus INACTIVE (di-pause), query baca ditolak. Catatan: `supabase/config.toml` mengekspos skema `graphql_public` ke API |
| 2 | C2: skrip `types` + job CI pembanding | CI gagal bila tipe tidak sesuai migrasi. **Sebagian 23 Des 2026:** `npm run types`, `npm run types:check`, dan langkah di job `db` sudah ada; berkas awal `src/lib/database.types.ts` belum ada (butuh Docker lokal atau artefak `database-types-<sha>` dari run CI pertama) |
| 3 | C1: checklist migrasi di RUNBOOK_STAGING_DAN_MIGRASI.md | Review migrasi berikutnya memakai checklist |
| 4 | Audit RPC tanpa `request_id` yang dipanggil dari tombol "Coba lagi" | Daftar RPC + tes PGlite untuk kirim ganda |
| 5 | C3: ajakan muat ulang versi baru | Tes browser: SW baru terpasang memunculkan ajakan |

## 6. Ukuran keberhasilan

| Indikator | Target |
| --- | --- |
| Migrasi yang menghapus/mengganti nama tanpa tahap expand | 0 |
| Permintaan notifikasi per pengguna aktif per jam | <= 120, dan 0 saat tab tersembunyi |
| Kiriman ganda dari "Coba lagi" yang membuat baris ganda | 0 (tes PGlite) |
| Selisih tipe TypeScript dengan skema | 0 (job CI) |
