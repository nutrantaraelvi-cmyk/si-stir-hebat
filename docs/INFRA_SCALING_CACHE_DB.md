# Kesiapan trafik: DNS, cache, dan kapasitas (target 100.000 pengunjung)

Diperbarui 2 Desember 2026 (menggantikan catatan 22 November yang masih merujuk project lama `ysworvoaqqwppwcrnmqk`).

## Ringkasan

SI STIR HEBAT tidak punya server sendiri yang bisa "down". Aplikasinya terdiri dari dua bagian:

| Bagian | Dilayani oleh | Siap 100.000 pengunjung? |
| --- | --- | --- |
| Halaman dan berkas aplikasi (HTML, JS, CSS) | CDN global Vercel | **Ya.** Berkas statis dilayani dari edge cache, bukan dari server. |
| Login dan data sekolah | Supabase (`rsvoodhdxyrrprqogwop`): Auth + PostgREST + PostgreSQL | **Tergantung paket dan batas Auth.** Inilah satu-satunya titik yang bisa kewalahan. |

Beranda (`/`) statis dan tidak menyentuh database, sehingga 100.000 orang yang sekadar membuka situs hanya membebani CDN. Database baru bekerja ketika orang **login** dan membuka halaman berdata.

## Yang sudah terpasang dan terverifikasi (2 Desember, situs live)

- `/` dan rute SPA: `Cache-Control: public, max-age=0, must-revalidate`, `X-Vercel-Cache: HIT`. HTML dilayani dari edge dan tetap mengambil versi baru setiap deploy.
- `/assets/*` (nama ber-hash): `public, max-age=31536000, immutable`, dikompresi Brotli, `HIT` di edge. Kunjungan ulang tidak mengunduh ulang.
- `/sw.js`: `no-cache`. Service worker menyimpan cangkang aplikasi di browser, tidak pernah menyimpan respons Supabase.
- Unduhan awal ±225 KB (gzip) + font Google. Modul PDF (±520 KB) hanya dimuat saat membuat rapor.
- Kueri: semua FK berindeks, RLS aktif di 57 tabel, daftar dibatasi `limit`/paging.
- **Baru (2 Desember):** penghitung notifikasi belum dibaca tidak lagi memanggil database di setiap pindah halaman, fokus jendela, dan ganti tab (sebelumnya fokus + kembali ke tab memicu dua panggilan sekaligus). Kini paling sering sekali per 30 detik, kecuali setelah notifikasi dibaca di aplikasi.

**Jangan** pasang cache CDN untuk respons Supabase (Data API/RPC): isinya bergantung pada akun dan RLS.

## DNS

Saat ini aplikasi memakai `si-stir-hebat-blue.vercel.app`. DNS-nya milik Vercel (anycast global), jadi **tidak ada yang perlu disetel**.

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

## Vercel

- Paket Hobby mencakup ±100 GB transfer per bulan. Perkiraan kasar: 100.000 kunjungan pertama × ±0,3 MB ≈ 30 GB; kunjungan ulang hampir nol karena cache browser. Cukup, kecuali trafik terus-menerus sebesar itu setiap bulan.
- Hobby ditujukan untuk penggunaan non-komersial. Bila sekolah/pihak ketiga mengoperasikannya secara resmi, pertimbangkan Pro.
- Tidak ada fungsi serverless di project ini, jadi tidak ada batas eksekusi yang bisa habis.

## Uji beban (opsional, dengan izin pemilik)

- Uji hanya bagian statis (`/`, `/assets/*`) terhadap URL preview, bukan produksi. Bagian ini praktis tidak terbatas.
- **Jangan** menguji beban login/API terhadap Supabase produksi: itu memicu batas laju Auth untuk pengguna sungguhan. Bila perlu, uji di project staging terpisah.
