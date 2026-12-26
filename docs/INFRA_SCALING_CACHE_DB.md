# Kesiapan trafik: DNS, cache, load balancing, dan kapasitas (target 100.000 pengunjung)

Diperbarui 26 Desember 2026: lapisan cache, load balancing, dan hosting Cloudflare (D15). Hasil ukur bertanggal 2 Desember di bawah berasal dari situs Vercel.

## Ringkasan

SI STIR HEBAT tidak punya server sendiri yang bisa "down". Aplikasinya terdiri dari dua bagian:

| Bagian | Dilayani oleh | Siap 100.000 pengunjung? |
| --- | --- | --- |
| Halaman dan berkas aplikasi (HTML, JS, CSS) | Cloudflare Workers (D15), sebelumnya Vercel | **Ya.** Berkas statis dilayani dari edge cache, bukan dari server. |
| Login dan data sekolah | Supabase (`rsvoodhdxyrrprqogwop`): Auth + PostgREST + PostgreSQL | **Tergantung paket dan batas Auth.** Inilah satu-satunya titik yang bisa kewalahan. |

Beranda (`/`) statis dan tidak menyentuh database, sehingga 100.000 orang yang sekadar membuka situs hanya membebani CDN. Database baru bekerja ketika orang **login** dan membuka halaman berdata.

## Lapisan cache

| Lapisan | Yang disimpan | Umur | Diganti saat |
| --- | --- | --- | --- |
| CDN Cloudflare | HTML, JS, CSS, ikon | `/assets/*` satu tahun (`immutable`, nama ber-hash); HTML selalu diperiksa ulang | Setiap rilis |
| Service worker (`public/sw.js`) | Cangkang, semua halaman aplikasi, dan font | Sampai rilis berikutnya | Versi baru diambil di latar belakang |
| Cache kueri di memori (`src/lib/api/cache.ts`) | Peran akun, kelas, tahun ajaran, mata pelajaran, penugasan, kontak sekolah | 5 menit | Keluar, ganti akun, naik lewat 2FA, data sekolah diubah, penyimpanan ditolak, atau pengguna menekan coba lagi |

- Data murid tidak masuk lapisan mana pun. Yang menunggu di perangkat hanya perubahan absensi yang belum terkirim.
- Cache kueri hanya mempercepat tampilan. Hak akses tetap diputuskan RLS pada setiap permintaan data.
- Jawaban kosong dan peran `pending` tidak disimpan, supaya akun yang baru disetujui atau penugasan yang baru dibuat langsung terlihat.
- **Jangan** pasang cache CDN untuk respons Supabase (Data API/RPC): isinya bergantung pada akun dan RLS.

## Load balancing

**Di produksi tidak perlu dipasang sendiri.** Cloudflare membagi permintaan berkas ke lokasi-lokasinya, dan setiap permintaan data membawa JWT sendiri sehingga tidak terikat pada satu server. Database tetap satu project Supabase; bila berat, naikkan compute (lihat di bawah), bukan membagi beban.

**Untuk menguji build produksi, atau melayani aplikasi dari komputer sekolah,** ada server sendiri:

```powershell
npm run build
npm run server
npm run server -- --port 4180 --replicas 3
npm run server -- --host 0.0.0.0 --cert sekolah.pem --key sekolah-key.pem
```

- Satu penyeimbang membagi permintaan ke 2 atau 3 salinan aplikasi. Permintaan diberikan ke salinan yang paling longgar.
- Salinan yang mati, menggantung lebih dari 5 detik, atau menjawab 5xx langsung digantikan salinan lain dalam permintaan yang sama. Salinan yang mati dijalankan lagi otomatis. Yang terus gagal makin jarang dicoba: 2, 4, 8 detik, dan seterusnya sampai 60 detik.
- Aturan header dan rute memakai berkas yang sama dengan produksi (`_headers` dan `worker/index.js`). Bedanya, server ini mengirim berkas tanpa kompresi, sedangkan Cloudflare mengompresnya.
- Perangkat lain di jaringan sekolah hanya dilayani lewat HTTPS. Tanpa HTTPS, browser mematikan mode offline dan pemasangan aplikasi.
- Masuk dan data sekolah tetap lewat Supabase, jadi server ini tidak membuat aplikasi berjalan tanpa internet.

Hasil uji beban 26 Desember 2026 (penguji dan server di satu laptop, jadi ini batas bawah):

| Keadaan | Permintaan per detik | Waktu jawab p99 |
| --- | --- | --- |
| 1 salinan | 1.504 | 86,7 ms |
| 3 salinan | 1.777 | 53,9 ms |
| 3 salinan, dua dimatikan paksa di tengah beban | 12.266 permintaan, semuanya dijawab 200 | tidak diukur |

Kecepatannya hanya naik 18%, karena satu salinan pun sudah jauh di atas perkiraan puncak sekolah (sekitar 10 permintaan per detik). Manfaat utamanya ketahanan: aplikasi tetap dilayani saat satu proses mati.

## Yang sudah terpasang dan terverifikasi (2 Desember, situs Vercel)

- `/` dan rute SPA: `Cache-Control: public, max-age=0, must-revalidate`, `X-Vercel-Cache: HIT`. HTML dilayani dari edge dan tetap mengambil versi baru setiap deploy.
- `/assets/*` (nama ber-hash): `public, max-age=31536000, immutable`, dikompresi Brotli, `HIT` di edge. Kunjungan ulang tidak mengunduh ulang.
- `/sw.js`: `no-cache`. Service worker menyimpan cangkang aplikasi di browser, tidak pernah menyimpan respons Supabase.
- Unduhan awal ±225 KB (gzip) + font Google. Modul PDF (±520 KB) hanya dimuat saat membuat rapor.
- Kueri: semua FK berindeks, RLS aktif di 57 tabel, daftar dibatasi `limit`/paging.
- **Baru (2 Desember):** penghitung notifikasi belum dibaca tidak lagi memanggil database di setiap pindah halaman, fokus jendela, dan ganti tab (sebelumnya fokus + kembali ke tab memicu dua panggilan sekaligus). Kini paling sering sekali per 30 detik, kecuali setelah notifikasi dibaca di aplikasi.

## DNS

Bagian ini berlaku untuk alamat Vercel lama. Domain sekolah di Cloudflare mengikuti D16 dan [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md).

Sebelum pindah, aplikasi memakai `si-stir-hebat-blue.vercel.app`. DNS-nya milik Vercel (anycast global), jadi **tidak ada yang perlu disetel**.

Bila sekolah memakai domain sendiri (mis. `sistirhebat.sch.id`):

1. Vercel → Project `si-stir-hebat` → Settings → Domains → Add, masukkan domain.
2. Di pengelola DNS domain, buat record **persis** seperti yang ditampilkan Vercel (biasanya `A` untuk domain utama dan `CNAME` untuk subdomain `www`). Pakai TTL 3600.
3. Bila memakai Cloudflare, set record ke **DNS only (awan abu-abu)**, bukan proxied. Vercel sudah menjadi CDN; menumpuk dua CDN membuat SSL dan cache bermasalah.
4. Setelah domain aktif: tambahkan domain baru ke Supabase Auth → URL Configuration (Site URL dan redirect `/login`, `/kata-sandi`), lalu uji login. Tanpa langkah ini, tautan reset kata sandi akan rusak.

## Supabase: yang harus dicek pemilik (dashboard, perlu login pemilik)

Urut dari risiko terbesar:

1. **Batas laju Auth per IP** (Authentication → Rate Limits). Murid satu sekolah biasanya keluar lewat **satu IP Wi-Fi yang sama**, sehingga batas "per IP" bisa habis saat satu kelas login bersamaan dan muncul galat "too many requests". Naikkan batas sign-in/sign-up dan token refresh sesuai jumlah pengguna serentak.
2. **SMTP sendiri** (Authentication → SMTP). Pengirim email bawaan Supabase hanya untuk uji coba dan sangat terbatas jumlahnya per jam. Pendaftaran dan reset kata sandi massal butuh SMTP sendiri (mis. Resend, Brevo, atau email sekolah).
3. **Paket.** Paket Free: project dijeda setelah tidak aktif seminggu, kuota egress dan ukuran database kecil, tanpa backup harian. Untuk produksi sekolah, **Pro** disarankan (backup harian, tanpa jeda, kuota lebih besar, compute bisa dinaikkan).
4. **Compute.** Mulai dari compute bawaan paket. Naikkan hanya bila Reports → Database menunjukkan CPU > 70% terus-menerus atau koneksi mendekati batas. Read replica belum diperlukan untuk satu sekolah.
5. **Pantau** Reports (API, Auth, Database) dan Advisors setelah ada data nyata. Indeks yang kini tercatat "unused" baru boleh dievaluasi setelah ada trafik.

## Cloudflare Workers

- Permintaan berkas statis gratis dan tidak dibatasi. Yang dihitung hanya permintaan yang masuk ke kode Worker, 100.000 per hari di paket gratis ([biaya](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [batas](https://developers.cloudflare.com/workers/platform/limits/)).
- Di proyek ini Worker hanya dipanggil untuk aset lama yang sudah hilang dan navigasi dari Safari sebelum 16.4, jadi batas itu jauh dari tercapai.

## Vercel (sampai dilepas, D15)

- Paket Hobby mencakup ±100 GB transfer per bulan. Perkiraan kasar: 100.000 kunjungan pertama × ±0,3 MB ≈ 30 GB; kunjungan ulang hampir nol karena cache browser. Cukup, kecuali trafik terus-menerus sebesar itu setiap bulan.
- Hobby ditujukan untuk penggunaan non-komersial. Bila sekolah/pihak ketiga mengoperasikannya secara resmi, pertimbangkan Pro.
- Tidak ada fungsi serverless di project ini, jadi tidak ada batas eksekusi yang bisa habis.

## Uji beban (opsional, dengan izin pemilik)

- Uji hanya bagian statis (`/`, `/assets/*`) terhadap URL preview, bukan produksi. Bagian ini praktis tidak terbatas.
- **Jangan** menguji beban login/API terhadap Supabase produksi: itu memicu batas laju Auth untuk pengguna sungguhan. Bila perlu, uji di project staging terpisah.
