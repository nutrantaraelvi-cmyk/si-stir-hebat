# Panduan persona ruang peran

Setiap peran punya ruang sendiri di dashboard, dengan karakter, lambang, dan gaya bahasa yang berbeda. Sumber kode satu-satunya adalah [`src/app/dashboard/role-persona.ts`](../src/app/dashboard/role-persona.ts). Teks pembuka, kartu ruang, dan panel pintasan membaca dari berkas itu. Jika menambah teks baru di sebuah ruang, ikuti aturan nada di bawah.

Persona hanya mengatur tampilan. Hak akses tetap ditegakkan oleh RLS dan fungsi di `src/utils/permissions.ts`.

## Ringkasan

| Ruang | Karakter | Lambang (lucide) | Sifat | Sapaan | Aksen |
| --- | --- | --- | --- | --- | --- |
| Murid | Si Penjelajah | `Backpack` | Ceria, Ingin tahu, Berani mencoba | *kamu*, *-mu* | pink `#be185d` di atas lilac/pink muda |
| Guru | Si Penggerak | `NotebookPen` | Tekun, Kreatif, Peduli murid | *Anda* | ungu `--brand-accent` |
| Orang tua/wali | Si Pendamping | `HandHeart` | Hangat, Sabar, Dekat dengan sekolah | *Bapak/Ibu*; anak disebut *ananda* | biru `#1d4ed8` di atas biru muda |
| Kepala sekolah | Si Nakhoda | `Compass` | Bijak, Visioner, Tegas menindaklanjuti | *Bapak/Ibu* | ungu tua `--brand` |
| Administrator | Si Penjaga Sistem | `ServerCog` | Teliti, Sigap, Rapi | *Anda* | indigo `#3730a3` |

Lambang ruang sengaja berbeda dari ikon layanan (misalnya `HeartHandshake` tetap untuk 7 Kebiasaan) agar tidak tertukar.

## Gaya bahasa per ruang

**Murid (SD kelas 1–6).** Kalimat pendek, sekitar 12 kata atau kurang. Pakai *kamu*/*-mu*, ajakan positif (*Yuk*, *Ayo*), dan kata kerja konkret (*Buka*, *Lihat*, *Ketuk*). Hindari istilah administrasi seperti *verifikasi*, *entitas*, atau *tautan akun*. Contoh: "Lihat tugasku", "Ketuk kebiasaan yang sudah kamu lakukan hari ini."

**Guru.** Nada rekan sejawat: profesional dan menghargai waktu mengajar. Pakai *Anda*, jangan *-mu*. Mulai dengan kata kerja tindakan (*Catat*, *Siapkan*, *Tinjau*). Sebut kelas sebagai "kelas yang Anda ampu". Contoh: "Catat kehadiran siswa pada kelas yang Anda ampu."

**Orang tua/wali.** Hangat, menenangkan, dan jelas soal privasi. Sapa dengan *Bapak/Ibu* dan sebut anak *ananda*. Jelaskan bahwa yang tampil hanya anak yang sudah ditautkan sekolah. Contoh: "Kirim pemberitahuan jika ananda berhalangan hadir."

**Kepala sekolah.** Formal, ringkas, dan berorientasi keputusan. Sapa dengan *Bapak/Ibu*. Utamakan kata *pantau*, *tinjau*, *tetapkan*, *tindak lanjut*, dan tampilkan hal yang menunggu keputusan lebih dulu. Contoh: "Tinjau modul yang diajukan guru dan berikan keputusan."

**Administrator.** Lugas, teliti, dan netral. Pakai *Anda*. Sebut objek data dan statusnya dengan tepat, dan ingatkan untuk memeriksa sebelum mengubah. Tanpa basa-basi. Contoh: "Tetapkan peran akun yang sudah memverifikasi email."

## Aturan bersama

- Bahasa Indonesia baku yang sederhana dan sopan (UI/UX Blueprint §12), huruf kapital hanya di awal kalimat. Label tidak ditulis kapital semua.
- Satu tindakan memakai nama yang sama di seluruh alur, misalnya tombol "Kirim laporan" menghasilkan pesan "Laporan terkirim".
- Pesan galat menjelaskan apa yang terjadi dan langkah perbaikannya, tanpa kode teknis mentah.
- Sapaan waktu ("Selamat pagi") memakai zona Asia/Jakarta (`personalization.ts`).
- Warna bukan satu-satunya pembeda ruang: lambang dan nama karakter selalu tampil bersama warnanya.

## Referensi

- Internal: `docs/references/UI_UX_Blueprint_SI_STIR_HEBAT.md` §3.1 (penyajian berdasarkan peran), §6 (isi dashboard per peran), §12 (bahasa sederhana, ikon mudah dikenali untuk siswa SD); `PROJECT_CONTEXT.md` (palet ungu tua/lilac/biru muda/pink, gaya profesional-playful).
- Eksternal:
  - Prinsip *voice tetap, tone menyesuaikan audiens*: [UW Solstice Voice & Tone](https://depts.washington.edu/ux/solstice/content/voice-tone).
  - Sapaan langsung untuk pelajar: [Excelsior editorial voice](https://lc.excelsior.edu/course-development-hub/editorial-style-guide/voice/).
  - Pemisahan audiens pendidik dan orang tua: [Common Sense copy rules](https://common-sense.gitbooks.io/commonkit/content/copyRules.html).
  - Register *kamu*/*Anda*/*Bapak-Ibu*: [Wikibooks Indonesian formal speech](https://en.wikibooks.org/wiki/Indonesian/Lessons/Formal_speech), [Melbourne Asia Review](https://melbourneasiareview.edu.au/learning-how-to-say-you-in-indonesian-why-its-time-to-embrace-its-complexity/), [Microsoft Indonesian Style Guide](https://download.microsoft.com/download/c/2/8/c2804555-f6ed-4db9-9e3b-ddf754159bd3/ind-idn-StyleGuide.pdf).
  - Pola pengalaman terpisah murid/keluarga/guru: [ClassDojo](https://www.commonsense.org/education/website/classdojo), [Seesaw dan alat K-5](https://screenwiseapp.com/guides/top-must-have-software-for-k-5-classrooms).
