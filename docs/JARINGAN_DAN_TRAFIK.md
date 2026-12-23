# Jaringan dan manajemen trafik SI STIR HEBAT

Disusun 23 Desember 2026. Dokumen ini memetakan topik "Networking & Traffic Management" pada roadmap system design ke tumpukan SI STIR HEBAT yang sebenarnya: jalur sebuah permintaan dari ponsel guru, murid, atau orang tua sampai ke database, apa yang sudah terpasang, apa yang bukan urusan proyek ini, dan apa yang terjadi ketika satu bagian mati.

Angka kapasitas dan langkah dashboard Supabase sudah ada di [INFRA_SCALING_CACHE_DB.md](INFRA_SCALING_CACHE_DB.md) dan tidak diulang di sini.

## Dua kondisi hosting: jangan dicampur

| | Hari ini | Sesudah migrasi D15 |
| --- | --- | --- |
| Hosting frontend | Vercel (`si-stir-hebat-blue.vercel.app`), konfigurasi `vercel.json` | Cloudflare Workers Static Assets, konfigurasi `wrangler.jsonc`, `public/_headers`, `worker/index.js` |
| Status di repo | ada di `main` | baru di cabang `ai/claude-cloudflare`, **belum** di-merge ke `origin/main` (dicek 23 Desember) |
| Backend data | Supabase `rsvoodhdxyrrprqogwop`, region `ap-southeast-1` (Singapura) | sama |

Setiap butir di bawah memakai label **[Vercel]**, **[Cloudflare]**, atau **[Supabase]** bila jawabannya bergantung pada penyedia.

## Jalur sebuah permintaan

```mermaid
flowchart TD
  U[Browser ponsel / laptop] -->|1. DNS lookup| D[DNS anycast penyedia hosting]
  U -->|2. buka halaman| SW{Service worker<br/>punya cangkang?}
  SW -->|ya| C0[index.html + aset dari cache browser]
  SW -->|tidak / kedaluwarsa| E[Edge CDN<br/>Vercel hari ini, Cloudflare sesudah D15]
  E -->|/assets/* ber-hash| A[Aset statis immutable]
  E -->|rute SPA lain| I[index.html]
  U -->|3. login & data<br/>HTTPS + JWT + publishable key| G[Gateway API Supabase<br/>ap-southeast-1]
  G --> AU[Auth]
  G --> PR[PostgREST / RPC]
  G --> ST[Storage privat]
  PR --> PG[(PostgreSQL + RLS)]
  ST --> PG
```

Ada dua jalur yang terpisah:

1. **Jalur cangkang** (HTML, JS, CSS, font): statis, di-cache di edge dan di browser, tidak menyentuh database. Beranda `/` hanya memakai jalur ini.
2. **Jalur data** (login, nilai, absensi, rapor): browser langsung ke Supabase. Tidak ada server aplikasi milik proyek di tengahnya. Semua otorisasi diputuskan RLS dan RPC di PostgreSQL (lihat [ARSITEKTUR_APLIKASI.md](ARSITEKTUR_APLIKASI.md)).

## Topik roadmap dipetakan ke proyek

### DNS resolution

- **[Vercel]** Domain `*.vercel.app` milik Vercel, DNS anycast global. Tidak ada yang perlu disetel.
- **[Cloudflare]** Domain `*.workers.dev` juga langsung jalan. Untuk domain sekolah sendiri (mis. `.sch.id`), Workers Custom Domains **mensyaratkan domain menjadi zone Cloudflare** (nameserver dipindah ke Cloudflare); Cloudflare lalu membuat record proxied dan sertifikatnya sendiri. Sumber: dokumentasi Cloudflare "Custom Domains" dan "Vercel to Workers".
- **Konflik yang perlu diketahui:** saran di [INFRA_SCALING_CACHE_DB.md](INFRA_SCALING_CACHE_DB.md) bagian DNS ("set record ke DNS only / awan abu-abu") **hanya berlaku selama Vercel menjadi hosting**. Sesudah D15, record untuk Worker justru proxied dan dikelola Cloudflare. Dokumen lama itu perlu diperbarui saat migrasi selesai.
- Setiap ganti domain: tambahkan domain baru ke Supabase Auth (Site URL dan redirect `/login`, `/kata-sandi`), atau tautan reset kata sandi rusak.

### TCP, UDP, dan TLS

- TLS diakhiri di edge penyedia hosting dan di gateway Supabase; proyek tidak mengelola sertifikat.
- Header yang sudah dipasang (sama di `vercel.json` dan `public/_headers`, dijaga oleh `tests/security-headers.test.mjs` di cabang Cloudflare): `Strict-Transport-Security: max-age=63072000; includeSubDomains`, CSP dengan `upgrade-insecure-requests`, `connect-src` hanya ke `*.supabase.co`.
- UDP hanya relevan untuk HTTP/3 (QUIC), lihat butir berikut. Proyek tidak memakai WebSocket/Realtime Supabase saat ini, walaupun CSP mengizinkan `wss://*.supabase.co`.

### HTTP/1.1, HTTP/2, dan HTTP/3 (QUIC)

- **[Cloudflare]** HTTP/2 aktif bawaan di semua paket. HTTP/3 tersedia di paket Free, tetapi untuk custom domain perlu diaktifkan di zone (Speed > Settings > Protocol Optimization). HTTP/3 membantu jaringan sekolah yang sering hilang paket karena QUIC tidak terkena head-of-line blocking TCP.
- **[Vercel]** dan **[Supabase]**: jangan diasumsikan; cek langsung.
- Cara cek (tanpa mengubah apa pun):

  ```sh
  curl -sI --http2 https://si-stir-hebat-blue.vercel.app/ | head -1
  curl -sI https://si-stir-hebat-blue.vercel.app/ | grep -i alt-svc   # ada "h3" berarti HTTP/3 ditawarkan
  ```

### Forward proxy vs reverse proxy

- **Reverse proxy** ada di dua tempat dan keduanya dikelola penyedia: edge hosting di depan berkas statis, dan gateway API Supabase di depan Auth, PostgREST, dan Storage.
- **Forward proxy / NAT di sisi sekolah** adalah risiko nyata terbesar: satu kelas yang memakai Wi-Fi sekolah keluar lewat **satu IP publik yang sama**. Batas laju Auth Supabase dihitung per IP, sehingga 30 murid login bersamaan bisa memicu galat "too many requests". Langkah mitigasinya ada di [INFRA_SCALING_CACHE_DB.md](INFRA_SCALING_CACHE_DB.md), butir Supabase nomor 1. Ini juga alasan **jangan** uji beban login terhadap produksi.

### Content Delivery Network (CDN)

Aturan cache yang sudah terpasang:

| Path | Cache | Alasan |
| --- | --- | --- |
| `/assets/*` | `public, max-age=31536000, immutable` | nama berkas ber-hash; versi baru = nama baru |
| `/` dan rute SPA | revalidasi tiap permintaan | deploy baru langsung terlihat |
| `/sw.js` | `no-cache` | service worker baru cepat menyebar |
| Respons Supabase | **tidak pernah di-cache** di CDN maupun service worker | isinya bergantung akun dan RLS |

Lapisan cache ketiga adalah service worker (`public/sw.js`): menyimpan cangkang aplikasi agar halaman terbuka seketika dan tetap tampil saat koneksi sekolah putus, maksimal 150 aset.

### Load balancing Layer 4 vs Layer 7 dan algoritmanya

**Bukan urusan proyek ini.** SI STIR HEBAT tidak menjalankan server yang perlu diseimbangkan. Edge Vercel/Cloudflare dan infrastruktur Supabase melakukannya sendiri. Supavisor (pooler Supabase) adalah connection pooling ke PostgreSQL, bukan load balancer. Aplikasi memakai Data API lewat HTTPS, jadi tidak membuka koneksi Postgres langsung.

Topik ini baru relevan bila suatu saat ditambahkan backend sendiri (mis. Worker dengan logika atau Edge Function). Pada saat itu pun load balancing tetap ditangani platform.

### API gateway

Gateway API Supabase adalah satu-satunya gerbang data. Yang lewat di sana: publishable key (aman di browser), JWT sesi pengguna, dan permintaan ke PostgREST/RPC/Storage. Aturannya:

- Tidak ada kredensial rahasia (service role) di browser; `scripts/check-demo-bundle.mjs` dan `scripts/guard-env.mjs` menjaga build.
- Otorisasi akhir di RLS, bukan di menu yang disembunyikan.
- Daftar data selalu dibatasi `limit`/paging; mutasi yang bisa diulang memakai ID/revisi.

### Service discovery dan health check

- **Service discovery: tidak relevan.** Alamat layanan tetap: domain hosting dan URL project Supabase yang dibakar ke bundel saat build (`VITE_SUPABASE_URL`).
- **Health check yang ada saat ini:** CI `verify` (lint, typecheck, unit, build, browser) sebelum rilis, dan smoke test manual sesudah deploy. Tidak ada pemantauan otomatis untuk situs live.
- **Celah yang perlu dicatat:** `npx supabase projects list` pada 23 Desember menunjukkan status project produksi **`INACTIVE`**. Paket Free menjeda project setelah sekitar seminggu tanpa aktivitas; selama dijeda, login dan semua data gagal walaupun halaman tetap terbuka. Pemilik perlu memulihkan project di dashboard Supabase dan memutuskan paket (lihat butir "Paket" di dokumen kapasitas). Pemantau uptime eksternal sederhana pada endpoint Auth Supabase akan menangkap kondisi seperti ini lebih awal.

### Global traffic routing

- Jalur cangkang: anycast global, pengguna dilayani dari edge terdekat (untuk Indonesia biasanya Jakarta atau Singapura).
- Jalur data: **satu region**, `ap-southeast-1` (Singapura). Untuk satu sekolah di Indonesia ini pilihan yang tepat; latensi ke Singapura rendah. Read replica atau multi-region tidak diperlukan.

### Trafik bot dan penyalahgunaan

Cloudflare Turnstile sudah diizinkan di CSP (`challenges.cloudflare.com`) dan kodenya siap, tetapi **belum diaktifkan**. Mengaktifkannya adalah keputusan pemilik dan menjadi pelindung pertama formulir login terhadap tebakan kata sandi otomatis.

## Apa yang terjadi saat satu bagian mati

| Yang gagal | Dampak bagi pengguna | Yang sudah menahan |
| --- | --- | --- |
| Koneksi internet sekolah putus | Halaman tetap terbuka dari service worker; data baru tidak bisa dimuat atau disimpan | `public/sw.js` menyimpan cangkang |
| Deploy baru menghapus chunk lama | Tab yang masih terbuka meminta chunk yang sudah hilang | **[Cloudflare]** `worker/index.js` membalas 404 `no-store` untuk `/assets/*` yang hilang, sehingga HTML tidak tersimpan sebagai aset `immutable`; **[Vercel]** rewrite mengecualikan `/assets/` |
| Edge hosting bermasalah di satu lokasi | Anycast mengalihkan ke lokasi lain; tidak ada tindakan proyek | penyedia |
| Supabase down atau project dijeda | Beranda dan cangkang tetap terbuka; login dan semua data gagal | tidak ada fallback; tidak boleh ada cache data pribadi |
| Batas laju Auth tercapai (satu kelas, satu IP) | Sebagian murid gagal login sementara | menaikkan batas di dashboard Supabase |
| Deploy rusak | Situs menampilkan versi rusak | CI sebelum rilis; **[Cloudflare]** `npx wrangler rollback`, **[Vercel]** promote deployment sebelumnya |

## Teknologi yang terlibat

| Teknologi | Peran di proyek |
| --- | --- |
| Vercel | hosting dan CDN hari ini |
| Cloudflare Workers + Static Assets | hosting dan CDN sesudah D15 |
| Cloudflare Turnstile | CAPTCHA login (siap, belum aktif) |
| Supabase Auth, PostgREST, Storage | gateway dan layanan data |
| PostgreSQL 17 + RLS | otorisasi dan penyimpanan |
| Service worker | cache cangkang di browser |

## Pelajaran utama

Trafik SI STIR HEBAT terbelah dua: cangkang statis yang praktis tidak bisa kewalahan karena dilayani CDN dan cache browser, dan jalur data yang seluruhnya bergantung pada satu project Supabase di Singapura. Hampir semua risiko jaringan proyek ini ada di jalur kedua: project yang dijeda, batas laju Auth per IP Wi-Fi sekolah, dan belum adanya pemantauan uptime.

## Tindak lanjut (milik pemilik)

1. Pulihkan project Supabase produksi yang berstatus `INACTIVE` dan putuskan paket.
2. Naikkan batas laju Auth per IP sebelum dipakai satu kelas sekaligus.
3. Aktifkan Turnstile.
4. Saat D15 selesai: pindahkan domain ke zone Cloudflare bila memakai domain sendiri, aktifkan HTTP/3, perbarui bagian DNS dan Vercel di [INFRA_SCALING_CACHE_DB.md](INFRA_SCALING_CACHE_DB.md).
5. Pasang pemantau uptime eksternal untuk situs dan endpoint Auth.
