# Keandalan dan ketahanan SI STIR HEBAT

Status: desain + langkah pertama diterapkan, 23 Desember 2026; diperbarui 26 Desember 2026. Disusun dari kode, konfigurasi, dan dokumen di repo.

Pertanyaan yang dijawab dokumen ini: **bagaimana aplikasi tetap berjalan ketika sebagian dependensi gagal atau lalu lintas tiba-tiba melonjak?** Tujuannya satu kalimat: kegagalan kecil (satu permintaan lambat, satu komponen rusak, Wi-Fi kelas putus) tidak boleh berubah menjadi aplikasi yang macet untuk semua orang.

Yang tidak diulang di sini:

- Kode error, retry, dan idempotensi di klien: [ARSITEKTUR_API.md](ARSITEKTUR_API.md) bagian 4.
- Backup, paket Supabase, dan ketersediaan: [SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md) bagian 6 dan 9.
- Metode komunikasi (polling, Realtime, webhook): [KOMUNIKASI_LAYANAN.md](KOMUNIKASI_LAYANAN.md).

Label status mengikuti [desain-sistem/README.md](desain-sistem/README.md): **Ada**, **Celah**, **Keputusan**, **Usulan**.

## 1. Konteks: dari mana kegagalan datang

SI STIR HEBAT adalah SPA statis yang langsung memanggil Supabase. Tidak ada server aplikasi sendiri, jadi tidak ada layanan internal yang bisa saling menjatuhkan. Sumber kegagalan yang nyata:

| Sumber | Bentuk kegagalan | Kapan paling mungkin |
| --- | --- | --- |
| Jaringan sekolah/ponsel | Putus, sangat lambat, permintaan menggantung tanpa jawaban | Di kelas, jam 07.00-08.00 |
| Supabase (satu project, satu region) | 5xx, statement timeout, rate limit Auth, project dijeda (Free) | Lonjakan absensi pagi, rilis nilai |
| Lonjakan lalu lintas | Semua guru menyimpan absensi bersamaan; semua orang tua membuka rapor | Pagi hari, hari pembagian rapor |
| Kode klien | Satu komponen melempar error saat render | Data tak terduga, rilis baru |
| Hosting statis | Chunk rilis lama hilang setelah deploy | Tepat setelah rilis |

## 2. Pemetaan pola

| Pola | Status | Di SI STIR HEBAT |
| --- | --- | --- |
| Timeout | **Ada** | `src/lib/api/timeout.ts`: setiap permintaan Supabase dibatasi 15 dtk, berkas 120 dtk |
| Retry terbatas | **Ada** untuk baca GET | postgrest-js mengulang GET otomatis, kecuali batas waktu habis atau perangkat offline (lihat 3.1); `denganRetry` (maks. 2 ulang, hanya idempoten) belum dipakai halaman |
| Exponential backoff + jitter | **Ada** | Jeda 300, 900, 2700 ms dengan jitter 20% |
| Circuit breaker | Tidak, sengaja (R2) | Satu dependensi, lalu lintas rendah; backoff + timeout sudah cukup |
| Rate limiting & throttling | **Ada** | Batas Auth server (`sign_in_sign_ups = 30` per 5 menit per IP) + kunci login bertahap di browser |
| Bulkhead | **Ada** (24 Des 2026) | `PageErrorBoundary` membatasi kegagalan pada satu halaman; `ErrorBoundary` luar menjadi cadangan terakhir |
| Load shedding | Di tangan Supabase | Tidak ada server sendiri untuk menolak beban; klien cukup tidak memperburuk (lihat 3.6) |
| Backpressure | **Ada**, terbatas | Antrean offline maksimal 50 entri, dikirim satu per satu, berhenti saat `retry` |
| Graceful degradation | **Ada** | Service worker menyajikan cangkang dan semua halaman saat offline, dengan pemberitahuan; absensi tetap bisa dicatat |
| Fault isolation | **Ada** | RLS per baris, bucket privat; UI lihat bulkhead |
| Redundancy & failover | **Celah** | Satu project Supabase tanpa backup terbukti (gate 2 PROJECT_STATUS) |
| Cascading failure prevention | **Ada** sebagian | Timeout + retry terbatas + jitter mencegah badai ulang; lihat aturan 4 |

## 3. Penjelasan per pola

### 3.1 Timeout (**Ada**, diterapkan 23 Des 2026)

Sebelumnya klien Supabase memakai `fetch` tanpa batas waktu. Di Wi-Fi kelas yang hilang-timbul, permintaan bisa menggantung selamanya: tombol "Simpan" berputar terus, guru tidak tahu apakah absensi masuk, lalu menekan lagi.

Sekarang `src/lib/supabase.ts` memberi `global.fetch` yang dibungkus `buatFetchDenganTimeout`:

| Jalur | Batas | Alasan |
| --- | --- | --- |
| REST, RPC, Auth | 15 dtk | Statement timeout bawaan Supabase untuk peran `authenticated` 8 dtk; sisa waktu untuk jaringan |
| Storage (`/storage/v1/`) | 120 dtk | Unggah lampiran/foto di jaringan lambat |

Perilaku yang dijaga tes (`tests/api-timeout.test.mjs`, `tests/offline-queue.test.mjs`):

- Lewat batas, fetch ditolak dengan `TimeoutError` berpesan "Server terlalu lama merespons. Silakan coba lagi." `normalisasiError` memetakannya ke `ApiError('timeout')` dengan `retryable: true`.
- Browser lama yang mengabaikan alasan abort tetap menghasilkan `TimeoutError`, bukan "Permintaan dibatalkan". Tidak memakai `AbortSignal.any`.
- Pembatalan dari pemanggil (`abortSignal`, 65 tempat) tetap menjadi `aborted`, bukan `timeout`.
- Antrean absensi offline menganggap timeout sebagai gagal jaringan: saat menyimpan, absensi masuk antrean; saat sinkron, entri dicoba lagi (bukan ditandai ditolak). Aman karena revisi per catatan mendeteksi tulisan yang ternyata sudah masuk.
- Hal yang sama berlaku bila server belum sempat menilai isi entri: halaman galat gateway, database tidak tersambung atau kehabisan sumber daya, sesi berakhir, dan kode 2FA yang belum dimasukkan. Cap "Ditolak server" hanya untuk penolakan atas isi entri, karena entri itu tidak dikirim lagi.
- Timer dibersihkan setelah jawaban datang; `init` pemanggil tidak diubah.

Yang terjadi sesudahnya, menurut postgrest-js yang terpasang:

- **Baca (GET/HEAD)**: postgrest-js mengulang otomatis saat fetch gagal, maksimal 3 kali dengan jeda 1, 2, lalu 4 dtk. Sejak 26 Desember 2026 dua kegagalan tidak diulang: batas waktu yang habis dan perangkat yang sedang offline. `tanpaUlang` memberi galatnya `code: 'ABORT_ERR'`, penanda yang membuat postgrest-js berhenti. Tanpa itu, server yang tidak menjawab membuat pengguna menunggu empat kali batas waktu (sekitar 67 dtk). Sekarang galat dan tombol coba lagi tampil setelah 15 dtk, atau seketika saat offline. Gangguan jaringan sesaat ketika online tetap diulang.
- **Tulis (POST/PATCH/RPC)**: tidak diulang. Halaman menerima galat dengan `code: ''` dan pesan `TimeoutError: Server terlalu lama merespons...`.

**Celah:** halaman belum memakai `normalisasiError`. Sebagian besar menampilkan pesan tetap per fitur ("Data belum tersimpan..."), sebagian (misal `dataChangeErrorMessage`) menampilkan `message` mentah sehingga awalan `TimeoutError:` ikut terlihat. Menyatukan tampilan galat lewat `ApiError` adalah tahap 3 di bagian 6.

Batasan yang disadari:

- Batas hanya sampai header diterima. Badan respons PostgREST kecil (halaman 25 baris), jadi ini cukup.
- Untuk unggah, seluruh berkas harus terkirim sebelum header datang. Bucket lampiran dibatasi 10 MiB, jadi 120 dtk mengasumsikan unggahan minimal sekitar 0,7 Mbit/dtk. Bila guru di sinyal lebih buruk sering gagal mengunggah, naikkan `TIMEOUT_BERKAS_MS`.
- Klien belum memanggil Edge Function. Bila nanti ada (B2), beri batas sendiri di `batasWaktuUntuk`.

### 3.2 Retry terbatas, backoff, dan jitter (**Ada**)

`denganRetry` sudah ada dan teruji, tetapi belum dipanggil satu halaman pun. Aturannya tetap seperti [ARSITEKTUR_API.md](ARSITEKTUR_API.md) 4.4: baca boleh diulang; tulis hanya bila idempoten (ID dari klien, `request_id`, `expectedRevision`). Jitter penting di sini: 30 guru yang gagal bersamaan pukul 07.05 tidak boleh mengulang di milidetik yang sama.

Baca lewat `from(...).select()` sudah diulang oleh postgrest-js (lihat 3.1). **Usulan:** pakai `denganRetry` untuk baca lewat RPC (`dashboard_overview` dipanggil dengan POST sehingga tidak diulang postgrest-js) dan untuk tulis idempoten. Jangan di mutasi biasa.

### 3.3 Circuit breaker (sengaja tidak, R2)

Circuit breaker berguna ketika satu layanan memanggil banyak layanan lain dengan lalu lintas tinggi, sehingga memanggil dependensi yang mati membuang sumber daya. Di sini setiap browser hanya memanggil Supabase, beberapa permintaan per menit. Bila Supabase mati, tidak ada jalur alternatif untuk dialihkan; "sirkuit terbuka" hanya mengganti pesan error dengan pesan error lain. Timeout + retry terbatas + backoff sudah memberi efek yang sama: klien berhenti mencoba setelah tiga kali.

Ditinjau ulang bila ada integrasi pihak ketiga lewat Edge Function (WhatsApp Business, B2): di sana breaker di sisi Edge Function masuk akal.

### 3.4 Rate limiting dan throttling (**Ada**)

| Lapisan | Mekanisme |
| --- | --- |
| Server Auth | `[auth.rate_limit]`: `sign_in_sign_ups = 30`, `token_verifications = 30`, `token_refresh = 150`, semuanya per 5 menit per IP |
| Browser | `src/lib/login-throttle.ts`: 5 percobaan bebas, lalu kunci 30 dtk berlipat dua s.d. 15 menit; jawaban 429 mengunci 60 dtk |
| PostgREST | Batas bawaan Supabase; `rate_limited` dipetakan dari HTTP 429 dan `retryable` |
| Database | `record_auth_event` mencatat paling banyak 100 kejadian per jam per akun, selebihnya diabaikan. Pendaftar yang belum diverifikasi pun dapat memanggilnya, jadi tanpa batas satu akun bisa membanjiri log audit |

Catatan: satu sekolah sering keluar lewat satu IP publik. Batas 30 percobaan masuk per 5 menit per IP bisa tercapai saat semua guru login pagi. **Keputusan** (R3): pantau log Auth minggu pertama UAT; naikkan batas di Dashboard bila perlu, jangan matikan.

### 3.5 Bulkhead dan fault isolation di UI (**Ada**, 24 Des 2026)

Sebelumnya hanya ada satu `ErrorBoundary` di luar `BrowserRouter`, sehingga satu halaman yang gagal mengganti seluruh aplikasi termasuk navigasi dengan layar error.

Sekarang `PageErrorBoundary` di dalam `<main>` membungkus `Suspense`/`Routes`. Header dan navigasi tetap hidup, dan pindah halaman memulihkannya. Pemulihan memakai `resetKey`, bukan `key`, agar halaman sehat dengan parameter rute (`/sekolah/:kind`) tidak di-mount ulang. Tombolnya memuat ulang dokumen karena `React.lazy` menyimpan unduhan yang gagal.

Isolasi di data sudah **Ada**: RLS per baris, bucket privat, RPC `security definer` dengan pemeriksaan peran. Satu akun yang salah tidak bisa merusak data kelas lain.

### 3.6 Load shedding dan backpressure

Tanpa server sendiri, menolak beban adalah tugas Supabase (connection pooler, rate limit). Tugas klien adalah **tidak memperbesar beban saat sistem sedang kesulitan**:

- Retry hanya untuk galat sementara, maksimal 2 kali, dengan jitter (**Ada**).
- Antrean absensi offline: maksimal 50 entri, dikirim berurutan, berhenti di entri pertama yang hasilnya `retry` (**Ada**).
- Polling berbasis kejadian, bukan interval rapat (**Ada**, lihat KOMUNIKASI_LAYANAN 2.4).
- Peran akun dan rujukan sekolah (kelas, mata pelajaran, penugasan) dibaca sekali per 5 menit, dan permintaan serentak untuk data yang sama berbagi satu jawaban (**Ada**, 26 Desember 2026, `src/lib/api/cache.ts`). Isinya hanya di memori, tidak memuat data murid, dan dikosongkan saat akun berganti.
- Pemeriksaan versi baru berjeda 60 sampai 75 menit secara acak, supaya perangkat satu sekolah tidak memeriksa bersamaan. Pemeriksaan yang gagal diulang setelah 5 menit (**Ada**, 26 Desember 2026).
- **Usulan:** tombol simpan dinonaktifkan selama permintaan berjalan di semua formulir. Sebagian besar sudah; periksa saat review.

### 3.7 Graceful degradation (**Ada**)

| Saat ini gagal | Yang tetap jalan |
| --- | --- |
| Internet putus | Semua halaman terbuka dari service worker dengan pemberitahuan offline; absensi masuk antrean dan dikirim saat online. Setelah aplikasi ditutup lalu dibuka lagi tanpa internet, menu hanya Beranda, Dashboard, dan Akun, karena peran tidak dibaca dari perangkat |
| Supabase lambat | Permintaan berhenti dalam 15 dtk dan halaman menampilkan galatnya, bukan putaran tanpa akhir; absensi masuk antrean offline |
| Supabase tidak terjangkau saat token perlu diperbarui | Setelah 8 dtk halaman memberi tahu bahwa sesi belum bisa diperiksa, lalu mencoba lagi sendiri saat tersambung. Pengguna tidak dilempar ke halaman masuk |
| Supabase tidak terjangkau saat masuk | Pesan menyebut servernya, bukan "Periksa email dan kata sandi", dan percobaan itu tidak dihitung kunci login |
| Chunk rilis lama hilang | Service worker memuat ulang cangkang terbaru |
| Satu kartu dasbor gagal | **Usulan:** kartu lain tetap tampil; RPC `dashboard_overview` mengembalikan bagian yang berhasil |

Service worker tidak pernah menyimpan respons Supabase atau data pribadi, sehingga degradasi tidak mengorbankan privasi data anak.

### 3.8 Redundancy dan failover (**Celah**)

Satu project Supabase di satu region. Failover antar-region tidak sebanding untuk satu sekolah. Yang wajib adalah **pemulihan**, bukan failover:

1. Backup harian (paket Pro) dan uji restore ke staging sebelum data asli masuk.
2. Salinan berkas Storage terpisah (backup database tidak mencakupnya).
3. Hosting statis di Cloudflare Workers (D15) dengan Vercel tetap ada sampai smoke lulus: ini satu-satunya redundansi yang sudah ada secara alami.

Ini sama dengan risiko nomor 1 di [SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md) bagian 12 dan tetap menjadi tugas pemilik.

## 4. Aturan pencegahan kegagalan berantai

Diperiksa saat review kode:

1. Setiap permintaan punya batas waktu. Jangan membuat klien Supabase kedua tanpa `buatFetchDenganTimeout`.
2. Kode yang mendeteksi gagal jaringan dari teks pesan juga harus mengenali `TimeoutError` (contoh: `isNetworkFailure`).
3. postgrest-js sudah mengulang GET, kecuali galat berkode `ABORT_ERR` (batas waktu habis atau offline). Retry tambahan hanya lewat `denganRetry`, hanya untuk galat `retryable`, hanya untuk operasi idempoten. Tidak ada `while` atau `setInterval` buatan sendiri.
4. Jangan retry `rate_limited` di login; ikuti kunci `login-throttle`.
5. Mutasi tidak dikirim ulang otomatis kecuali punya ID dari klien atau `request_id`.
6. Antrean apa pun di browser punya batas ukuran dan berhenti saat server menolak.
7. Galat ditampilkan lewat `ApiError.message`; teks mentah Postgres tidak pernah ke layar.

## 5. Keputusan

| Kode | Keputusan | Alasan |
| --- | --- | --- |
| R1 | Timeout global 15 dtk / 120 dtk berkas di klien Supabase | Permintaan menggantung adalah kegagalan paling sering di jaringan sekolah |
| R2 | Tidak memasang circuit breaker di klien | Satu dependensi tanpa jalur alternatif; retry terbatas sudah berhenti sendiri |
| R3 | Batas Auth per IP dipantau saat UAT, bukan diubah sekarang | Butuh data nyata login pagi dari satu IP sekolah |

## 6. Rencana bertahap

| Tahap | Isi | Status |
| --- | --- | --- |
| 1 | Timeout global + pemetaan `TimeoutError` + tes | **Selesai** 23 Des 2026 |
| 2 | `ErrorBoundary` per halaman di dalam `<main>` | **Selesai** 24 Des 2026 |
| 3 | Halaman menampilkan galat lewat `normalisasiError` + tombol coba lagi | Usulan |
| 4 | `denganRetry` di `dashboard_overview` (RPC) dan tulis idempoten | Usulan |
| 5 | Dasbor menampilkan kartu yang berhasil walau sebagian gagal | Usulan |
| 6 | Backup harian + uji restore DB dan Storage | Pemilik (gate 2) |
| 7 | Batas tunggu tidak berlipat karena retry; sesi dan login membedakan server mati dari salah kata sandi; pemberitahuan offline dan versi baru | **Selesai** 26 Des 2026 |

## 7. Ukuran keberhasilan

- Tidak ada laporan "tombol simpan berputar terus" saat UAT; permintaan yang lambat berakhir dengan pesan galat (setelah tahap 3: pesan timeout yang seragam dengan tombol coba lagi).
- Error di satu halaman tidak menghilangkan navigasi (setelah tahap 2).
- Log Auth minggu pertama UAT tidak menunjukkan 429 massal dari IP sekolah.
- Uji restore staging berhasil dan tercatat di runbook.
