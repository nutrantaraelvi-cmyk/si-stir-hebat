# Ringkasan proyek dan prompt desain SI STIR HEBAT, edisi proyek

Edisi 31 Desember 2026. Sumber: Ringkasan Proyek, Master Prompt Stitch, dan Hasil Desain, 29 Oktober 2026, dari pemilik. Teks aslinya memuat nama guru dan kepala sekolah, sehingga tidak disalin ke repo publik. Arti status ada di [README](README.md#cara-membaca-status).

## Yang berubah dari dokumen sumber

| Bagian | Semula | Sekarang | Dasar |
| --- | --- | --- | --- |
| 1 | Empat peran | Lima peran, ditambah administrator | PRD 3.1 |
| 1 | Murid mengisi checklist 7 kebiasaan | Wali mengisi, guru memvalidasi, murid membaca | D6 |
| 2 | Bintang dan pencapaian | Belum dibuat, tidak boleh menjadi peringkat | D6 |
| 2 | Notifikasi idealnya lewat WhatsApp | Hanya di aplikasi | D31 no. 32 |
| 3 | Murid memilih kelas 1-6, PJOK, PAI | Kelas mengikuti data sekolah | RLS |
| 4 | `#4C1D95`, Plus Jakarta Sans, Inter, Fredoka | `#5400c1`, Poppins | `src/styles/tokens.css` |
| 5 | Nama pengguna dan kata sandi | Email dan kata sandi | D10 |
| 5 | Nama asli di prompt | Data Contoh | D34 |

# 1. Ringkasan proyek

SI STIR HEBAT adalah aplikasi web sekolah berbasis peran untuk SDN 03 Wonosari. Isinya supervisi guru, administrasi pembelajaran, kehadiran, nilai, 7 Kebiasaan, dan hubungan dengan orang tua.

| Peran | Kegunaan utama |
| --- | --- |
| Kepala sekolah | Supervisi, keputusan modul ajar dan dokumen |
| Guru | Absensi, jurnal, modul ajar, materi, tugas, nilai |
| Murid | Jadwal, materi, tugas, nilai, melihat catatan kebiasaan |
| Orang tua/wali | Lapor tidak masuk, isi 7 Kebiasaan, pantau anak |
| Administrator | Akun, data master, jadwal |

Arah desain: ungu, lilac, biru muda, aksen pink dan kuning, huruf Poppins, garis tinta tebal, mobile-first, dan ringan.

# 2. Riset UX

## Masalah dan jawabannya di aplikasi

| Masalah | Jawaban |
| --- | --- |
| Supervisi di kertas sulit dilacak | Empat tahap dengan riwayat di `/supervisi` |
| Status perangkat ajar tidak jelas | Status Draf, Diajukan, Disetujui, Perlu revisi |
| Izin lewat WhatsApp guru mudah terlewat | `/laporan-ketidakhadiran` dengan konfirmasi guru |
| 7 Kebiasaan sulit dipantau | Isian harian wali dan rekap mingguan |
| Tindak lanjut supervisi terlupa | Target dan status. Pengingat otomatis belum ada (D29) |

## Tujuan

Empat tujuan pengguna di dokumen sumber tetap. Ukuran "orang tua melapor kurang dari satu menit" dipakai saat UAT dan **belum diukur**.

## Prioritas rilis

Pembagian fase di dokumen sumber mengikuti fitur. Yang berlaku sekarang mengikuti pengguna: fase guru mulai 5 Januari 2027, lalu wali dan murid (D19, D37). Semua modul inti sudah dibuat.

## Pertanyaan lapangan

| Pertanyaan | Jawaban |
| --- | --- |
| Instrumen supervisi apa yang dipakai? | Menunggu sekolah (D30) |
| Perangkat dan kualitas internet? | Belum didata, perlu dicek saat fase guru |
| Murid kelas 1-2 mengisi sendiri? | Tidak, wali yang mengisi untuk semua kelas (D6) |
| Siapa yang mengelola akun? | Dua administrator (D22, D39) |
| 7 Kebiasaan dinilai guru atau murid? | Wali mengisi, guru memvalidasi |
| Integrasi WhatsApp atau Dapodik? | WhatsApp hanya tautan. Dapodik tidak ada di cakupan |

# 3. Referensi aplikasi Kemendikdasmen

Pelajaran dari Platform Merdeka Mengajar dan Rumah Pendidikan tetap dipakai: alur bertahap, satu pintu masuk, dan halaman ringan. "Si Menulis" belum teridentifikasi dan tidak dipakai sebagai acuan. Isi bab ini belum diperiksa ulang ke sumber resminya untuk edisi ini.

Struktur halaman yang berlaku ada di [02-UI-UX.md](02-UI-UX.md) bagian 4.

# 4. Panduan desain

| Elemen | Ketentuan |
| --- | --- |
| Utama | Ungu `#5400c1`, saat disorot `#6a12e6` |
| Teks dan garis | Tinta `#1a0b3b` |
| Latar | Ungu dengan titik halus, kartu putih, krem `#fffbea` |
| Lembut | Lilac `#ece3ff`, biru `#E0F2FE`, pink `#ffd6ec` |
| Aksen | Kuning `#ffe03d`, pink `#e6007e`, dipakai sedikit |
| Status | Selalu dengan teks: hijau disetujui, biru informasi, cokelat perhatian, merah galat |
| Huruf | Poppins, isi minimal 16 px |
| Kartu | Sudut 20-28 px, garis tinta, bayangan keras `0 4px 0` |
| Sentuh | Minimal 44 px, tombol tidak bergeser saat ditekan |
| Gambar | Ilustrasi datar. Foto murid tidak dipakai tanpa izin tertulis wali |
| Lebar uji | 360, 390, dan 1280 px |

# 5. Master prompt desain

## Cara pakai

1. Prompt ini untuk mencari ide tampilan di Stitch atau alat sejenis. Kode tetap mengikuti komponen yang ada di `src/components/ui/`.
2. Tempel Master Prompt sekali, lalu satu prompt layar setiap kali.
3. Jangan memasukkan nama, foto, atau data murid, guru, dan wali yang nyata.
4. Halaman yang sudah selesai tidak diubah gayanya tanpa permintaan pemilik.

## Master Prompt

```text
Design a responsive web app UI called "SI STIR HEBAT" for SDN 03 Wonosari, a public
elementary school in Boalemo, Gorontalo, Indonesia. It is a role-based school information
system with five spaces: Administrator, Principal, Teacher, Student, and Parent.
All interface text must be in Bahasa Indonesia. Use sentence case.

VISUAL STYLE
Playful pop style that still feels trustworthy: deep purple page background with subtle dots,
white and cream cards, thick dark ink outlines, hard offset shadows (0 4px 0), large rounded
corners. Principal, teacher, and administrator spaces are calmer and denser. The student space
uses bigger icons and fewer words. No gradients behind text, no glass effects, no dark mode.

COLORS (strict)
- Brand purple #5400c1, hover #6a12e6
- Ink #1a0b3b for text and outlines, secondary text #3d2f5c, muted text #5a4d75
- Surfaces: white #ffffff, cream #fffbea, soft lilac #f3ecff and #ece3ff
- Soft blue #E0F2FE and #93C5FD, soft pink #ffd6ec and #F9A8D4
- Small accents only: yellow #ffe03d, hot pink #e6007e
- Status text on background: info #1D4ED8 on #DBEAFE, success #15803D on #DCFCE7,
  warning #92400E on #FEF3C7, danger #B91C1C on #FCE7F3
- Never use color as the only status signal. Always add a text label. Contrast WCAG AA.

TYPOGRAPHY
Poppins for everything. Body at least 16px, line height 1.5.

LAYOUT
- Mobile first at 360-390px, then desktop at 1280px.
- Below 1000px: bottom navigation with 4 items plus "Lainnya", one column, no horizontal scroll.
- From 1000px: left sidebar with a single-level menu. No breadcrumbs.
- Touch targets at least 44px. Tables become card lists on mobile.
- Buttons do not move or scale when pressed.

STATES (design all of them)
Loading, empty, error with a next step, access denied, saved after server confirmation.
Empty is different from zero: "Belum diisi" is not "Tidak hadir" and not 0.

DATA
Use only sample data labelled "Data Contoh": "Guru Contoh", "Murid Contoh", "Wali Contoh",
"Kelas 1 Contoh". Never invent real-looking student data, phone numbers, or addresses.

RULES THAT SHAPE THE UI
- Role cards on the login page only change the look. Access comes from the account.
- Parents fill in the 7 Kebiasaan checklist. Teachers validate it. Students only read it.
- No rankings, streak pressure, punishments, or comparisons between students.
- Only the principal approves modules and documents. The administrator does not.
- Nothing is deleted. Use "Nonaktifkan" or "Arsipkan".
```

## Prompt per layar

| No. | Layar | Rute | Status layar di aplikasi |
| --- | --- | --- | --- |
| 1 | Masuk | `/login` | Ada |
| 2 | Dashboard kepala sekolah | `/dashboard` | Ada, daftar tunggu belum ada |
| 3 | Supervisi | `/supervisi` | Ada |
| 4 | Dashboard guru | `/dashboard` | Ada, jadwal hari ini belum ada |
| 5 | 7 Kebiasaan untuk wali | `/kebiasaan` | Ada |
| 6 | 7 Kebiasaan untuk murid | `/kebiasaan` | Ada, hanya baca |
| 7 | Lapor tidak masuk | `/laporan-ketidakhadiran` | Ada |
| 8 | Beranda publik | `/` | Ada |
| 9 | Akun sekolah | `/akun-sekolah` | Ada |

**1. Masuk (ponsel)**

```text
Design the mobile login screen. Five compact role cards: Murid, Orang tua, Guru, Kepala sekolah,
Administrator. Choosing a role only changes the accent and illustration. The form is visible
without scrolling: Email, Kata sandi with a show/hide button, and "Masuk". Links below:
"Lupa kata sandi?" and "Buat akun baru". Show one neutral error that does not reveal whether
the email is registered.
```

**2. Dashboard kepala sekolah (desktop)**

```text
Design the principal dashboard at 1280px. The first section is "Menunggu keputusan": teaching
modules, documents, teacher attendance corrections, and data deletion requests, each with a
count and the oldest waiting date. Then a school summary (siswa aktif, guru aktif, kelas aktif)
and "Supervisi": next schedule and follow-ups past their target. No teacher ranking.
```

**3. Supervisi (desktop)**

```text
Design the supervision page with a 4-step stepper: Pra-Observasi, Observasi, Pasca-Observasi,
Tindak Lanjut. Active step: Observasi. Three aspects (Perencanaan, Pelaksanaan, Asesmen), each
with four labelled score buttons: 1 Perlu pembinaan intensif, 2 Mulai berkembang, 3 Berkembang
sesuai harapan, 4 Sangat baik. One notes field and the status "Draf observasi tersimpan
otomatis". Side panel: "Guru Contoh", class, schedule. Steps only move forward. Show the
confirmation dialog before "Terbitkan", because published results are locked.
```

**4. Dashboard guru (ponsel)**

```text
Design the teacher home on mobile. First card: today's lessons with "Isi absensi" and "Isi
jurnal mengajar". Then "Perlu perhatian": absence reports from parents and modules marked
"Perlu revisi". Then shortcuts: Materi, Tugas, Asesmen, 7 Kebiasaan, Komunikasi. Include an
offline banner for attendance: "Belum terkirim, akan dikirim saat koneksi kembali".
```

**5. 7 Kebiasaan untuk wali (ponsel)**

```text
Design the parent form for "7 Kebiasaan Anak Indonesia Hebat". Choose the child and the date.
The day header says "belum diisi" or "sudah diisi". Seven large toggle buttons: Bangun pagi,
Beribadah, Berolahraga, Makan sehat dan bergizi, Gemar belajar, Bermasyarakat, Tidur cepat.
If none is selected, the parent must tick "Belum ada kebiasaan yang dilakukan pada tanggal ini"
before saving, so an empty day is never mistaken for "not done". One optional note and the
button "Simpan catatan". Show the teacher validation status.
```

**6. 7 Kebiasaan untuk murid (ponsel)**

```text
Design the read-only student view of the weekly 7 Kebiasaan record. Big icons, short text that
addresses the child as "kamu". Show seven days with done, not done, and not filled in. Use one
encouraging sentence. No stars to collect, no ranking, no comparison with classmates.
```

**7. Lapor tidak masuk (ponsel)**

```text
Design the parent form "Laporan ketidakhadiran". Fields: child, date, reason as two buttons
(Sakit, Izin), a short explanation, and an optional PDF/JPG/PNG up to 5 MB. Then the history
list with statuses "Menunggu pemeriksaan guru", "Dikonfirmasi", "Ditolak" and the teacher's note.
```

**8. Beranda publik (desktop dan ponsel)**

```text
Design the public home page. Headline: "Ekosistem digital sekolah yang terintegrasi." Primary
button "Masuk ke aplikasi", secondary "Kenali ruang peran". Below: five role cards, then vision
and mission. Do not show student photos, names, or school statistics.
```

**9. Akun sekolah (desktop)**

```text
Design the administrator page for activating new accounts. A queue of accounts with verified
email. Step 1: record the identity check. Step 2: choose a role (Kepala sekolah, Guru, Murid,
Orang tua). The administrator role is not in the list. Show who verified it and when.
```

## Catatan penting

- Periksa kontras. Teks putih di atas lilac, biru muda, atau kuning biasanya gagal.
- Foto murid hanya dipakai dengan izin tertulis wali, dan tidak pernah dimasukkan ke alat desain luar.
- Hasil Stitch adalah gambar rancangan. Hak akses, status, dan pesan galat tetap mengikuti aplikasi.

# 6. Hasil

Dokumen sumber menautkan prototipe HTML tahap Observasi dengan delapan indikator. Prototipe itu tidak menjadi acuan lagi karena halaman `/supervisi` sudah berjalan dengan tiga aspek. Pengelompokan indikatornya bisa dipakai kembali sebagai contoh saat instrumen resmi sekolah diterima (D30).

## Langkah berikutnya

| Langkah di dokumen sumber | Keadaan |
| --- | --- |
| Konfirmasi "Si Menulis" | Terbuka, tidak menahan pekerjaan |
| Desain layar lain | Selesai di aplikasi, prompt di atas untuk perbaikan |
| Tiga tahap supervisi lainnya | Ada |
| Validasi dengan kepala sekolah dan guru | Berjalan lewat [PANDUAN_UAT.md](../PANDUAN_UAT.md) |
| Rencana bertahap | [GO_LIVE_2027-01.md](../GO_LIVE_2027-01.md) dan [BACKLOG_SETELAH_LAUNCH.md](../BACKLOG_SETELAH_LAUNCH.md) |
