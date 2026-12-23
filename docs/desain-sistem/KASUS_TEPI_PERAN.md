# Kemungkinan dan kasus tepi per peran

Bagian dari [desain sistem](README.md). Label status: **Ada**, **Celah**, **Keputusan**, **Usulan** (lihat [cara membaca](README.md#cara-membaca-status)). Kode kasus dipakai untuk merujuk dari tiket, UAT, atau diskusi.

## Pengunjung dan akun pending

| Kode | Situasi | Perilaku sistem | Status |
| --- | --- | --- | --- |
| P-01 | Email verifikasi tidak sampai (masuk spam, salah ketik email) | Akun tetap pending dan tidak muncul di antrean admin. Pengguna perlu daftar ulang dengan email benar | **Celah**: kode pendaftaran dan login tidak memiliki tombol "kirim ulang email verifikasi" (dicek 22 Desember) |
| P-02 | Pendaftar memilih peran "kepala sekolah" padahal guru | `requested_role` hanya petunjuk; admin menetapkan peran sebenarnya | **Ada** |
| P-03 | Orang asing atau akun spam mendaftar | Akun tinggal pending tanpa akses data. Tidak ada status "ditolak" | **Celah**: antrean bisa penuh (batas tampil 200). Usulan: RPC tolak atau arsipkan pendaftar |
| P-04 | Pendaftaran massal otomatis | CAPTCHA Turnstile sudah ada di kode tetapi belum aktif | **Keputusan** pemilik: aktifkan sesuai [CHECKLIST_PEMILIK](../CHECKLIST_PEMILIK.md) |
| P-05 | Wali tidak punya email atau tidak terbiasa memakai email | Login wajib email (D10). Tidak ada login nomor HP | **Keputusan**: biarkan admin membuatkan email, pakai email anggota keluarga, atau tambah login nomor HP (butuh penyedia SMS/WA) |
| P-06 | Lupa kata sandi | `/lupa-kata-sandi` mengirim tautan, `/kata-sandi` mengganti sandi | **Ada** (perlu UAT email nyata) |
| P-07 | Pengguna pending membuka `/absensi` lewat URL | Halaman terbuka tetapi data kosong karena RLS; pesan menjelaskan akses | **Ada** |

## Administrator

| Kode | Situasi | Perilaku sistem | Status |
| --- | --- | --- | --- |
| A-01 | Salah menetapkan peran (guru dijadikan wali) | Peran hanya bisa diubah dari `pending`. Tidak ada RPC ganti peran | **Celah** serius. Usulan: RPC `change_school_role` khusus admin, wajib alasan, mencabut tautan lama dan semua sesi, tercatat di `profile_role_changes` |
| A-02 | Menautkan akun wali ke anak yang salah | Admin mencabut relasi; event penautan tetap tersimpan | **Ada**. Wali sempat melihat data anak lain selama salah tautan; catat di audit sebagai insiden data anak |
| A-03 | Mencari akun dengan email yang beda satu huruf | `find_school_account` hanya mencocokkan email persis dan terverifikasi | **Ada** (sengaja, agar admin tidak bisa menjelajah profil) |
| A-04 | Murid didaftarkan ke dua kelas pada tahun yang sama | Indeks unik parsial menolak | **Ada** |
| A-05 | Admin ingin memperbaiki nilai atau absensi atas permintaan guru | Admin tidak punya hak tulis akademik | **Ada** (sengaja). Guru yang memperbaiki, atau kepala sekolah untuk koreksi absensi guru |
| A-06 | Admin satu-satunya sakit, keluar, atau lupa sandi dengan 2FA | Peran admin tidak bisa diberikan lewat aplikasi; harus lewat database oleh operator | **Keputusan**: tetapkan minimal dua admin dan prosedur darurat tertulis (siapa operator Supabase) |
| A-07 | Pengguna kehilangan HP berisi autentikator 2FA | Layar 2FA menyuruh menghubungi admin. Aplikasi tidak punya tombol reset 2FA untuk admin | **Celah**: reset hanya lewat dashboard Supabase. Usulan: Edge Function reset faktor dengan audit, atau prosedur operator tertulis |
| A-08 | Dua admin menyetujui usulan jadwal yang sama bersamaan | Usulan kedua ditolak dengan "Proposal already decided" | **Ada** |
| A-09 | Menerima usulan jadwal dari guru yang penugasannya sudah dicabut | RPC menolak | **Ada** |
| A-10 | Antrean pendaftar lebih dari 200 (awal tahun) | Hanya 200 teratas tampil | **Usulan**: paginasi atau pencarian di antrean |
| A-11 | Impor data murid dalam jumlah besar | Belum ada impor massal master | **Celah** (fase berikutnya di PRD) |
| A-12 | Menghapus murid yang salah input | Tidak ada hapus; nonaktifkan registri | **Ada**. Data salah tetap ada di histori; permintaan penghapusan lewat alur kepala sekolah |

## Kepala sekolah

| Kode | Situasi | Perilaku sistem | Status |
| --- | --- | --- | --- |
| K-01 | Ingin mengembalikan supervisi ke tahap sebelumnya | Trigger menolak mundur tahap atau loncat lebih dari satu tahap | **Ada** (sengaja). Salah isi diperbaiki di tahap yang sama sebelum lanjut |
| K-02 | Salah menerbitkan hasil supervisi | Setelah terbit, baris terkunci | **Celah**: tidak ada pembatalan terbit. Usulan: catatan koreksi sebagai event tambahan, bukan ubah baris |
| K-03 | Membaca draf asesmen guru sebelum terbit | Diizinkan oleh policy saat ini | **Keputusan** (PD-06 di [RBAC draf](../RBAC_RESMI_DRAFT.md)) |
| K-04 | Membaca draf umpan balik tugas | Ditolak; hanya penulis (D2) | **Ada** |
| K-05 | Memantau percakapan guru–wali karena ada keluhan | Tidak ada akses | **Keputusan** (PD-04): moderasi baca-saja dengan alasan tercatat, atau tetap tertutup |
| K-06 | Kepala sekolah berganti (mutasi) | Akun lama tetap `principal`; akun baru perlu peran `principal`. Tidak ada batas satu kepala sekolah | **Celah** terkait A-01. Usulan: prosedur serah terima, nonaktifkan akun lama |
| K-07 | Kepala sekolah merangkap mengajar | Satu akun satu peran | **Keputusan**, lihat [S-03](SKENARIO_LINTAS_PERAN.md#s-03-satu-orang-dua-peran) |
| K-08 | Banyak pengajuan menumpuk | Dashboard mendahulukan yang menunggu keputusan | **Ada**. **Usulan**: tenggat atau pengingat untuk pengajuan lebih dari 7 hari |
| K-09 | Dua kepala sekolah/wakil memutuskan dokumen yang sama bersamaan | Revisi basi menghasilkan galat `40001` | **Ada** |

## Guru

| Kode | Situasi | Perilaku sistem | Status |
| --- | --- | --- | --- |
| G-01 | Guru baru masuk tetapi tidak melihat kelas | Belum ditautkan ke registri atau belum punya penugasan | **Ada** (sengaja). Pesan di layar sebaiknya menyebut langkah ke admin |
| G-02 | Guru berhalangan, guru pengganti harus mengabsen | Hanya guru dengan penugasan aktif di kelas itu yang bisa mengisi | **Keputusan**: penugasan sementara oleh admin (dengan tanggal berakhir) atau peran wali kelas yang bisa mengisi semua mapel |
| G-03 | Membuka sesi absensi kelas yang sudah dibuka guru lain | Satu sesi per kelas per tanggal; guru kedua memakai sesi yang sama | **Ada** |
| G-04 | Murid baru masuk kelas setelah sesi dibuat | Roster sesi adalah snapshot; murid baru tidak ada di sesi hari itu | **Ada** (sengaja). Murid muncul di sesi berikutnya |
| G-05 | Dua guru mengubah status murid yang sama bersamaan | Revisi basi ditolak dengan `40001`, layar meminta muat ulang | **Ada** |
| G-06 | Koneksi putus saat mengisi absensi | Antrean offline menyimpan perubahan dan mengirim saat online | **Ada**, dengan syarat halaman sudah dibuka saat online. Daftar hadir tidak disimpan di perangkat |
| G-07 | Antrean offline tertahan lama, sementara guru lain sudah mengubah data | Kiriman dengan revisi lama ditolak | **Ada**. Perlu UAT: pastikan guru tahu perubahan mana yang gagal |
| G-08 | Mengimpor Excel yang sama dua kali karena respons hilang | Impor terikat ke satu sesi dan `request_id`; tidak membuat ganda | **Ada** |
| G-09 | Excel berisi murid di luar roster | Pratinjau menandai baris yang tidak cocok sebelum konfirmasi | **Ada** |
| G-10 | Laporan wali untuk tanggal yang belum punya sesi absensi | Persetujuan ditolak: "An attendance session and roster are required" | **Ada**. Guru harus membuka sesi tanggal itu dulu. Pesan galat perlu diterjemahkan ke bahasa guru |
| G-11 | Laporan wali untuk tanggal yang cocok dengan dua sesi | Ditolak sebagai ambigu | **Ada** |
| G-12 | Laporan wali untuk tanggal di masa depan (izin acara keluarga) | Belum bisa disetujui sampai sesi tanggal itu dibuat | **Usulan**: biarkan menunggu, beri penanda di daftar sesi saat sesi dibuat |
| G-13 | Lupa check-in atau check-out | Ajukan koreksi; berlaku setelah kepala sekolah setuju | **Ada** |
| G-14 | Menekan check-in dua kali karena sinyal lambat | `request_id` sama menghasilkan satu tindakan | **Ada** |
| G-15 | Salah nilai setelah asesmen terbit | Koreksi wajib alasan, tercatat di `assessment_result_events` | **Ada**. Wali yang sudah melihat nilai lama tidak diberi tahu otomatis; **Usulan** notifikasi koreksi nilai |
| G-16 | Nilai 0 dan nilai belum diisi | Dibedakan di layar dan ekspor | **Ada** |
| G-17 | Penugasan dicabut di tengah semester | Guru kehilangan akses kelas itu; materi, nilai, dan jurnal tetap ada | **Ada**. Draf yang belum terbit tidak bisa dibuka lagi oleh guru itu; **Keputusan** siapa pemilik barunya |
| G-18 | Modul ajar dikembalikan berkali-kali | Setiap transisi tercatat di `teaching_module_events` | **Ada** |
| G-19 | Unggah berkas terlalu besar atau format salah | Batas di Storage dan klien | Perlu dicek batas per bucket dan pesan di layar |
| G-20 | Wali mengirim pesan tengah malam | Notifikasi masuk; tidak ada jam tenang | **Usulan**: jam layanan komunikasi di profil sekolah |

## Murid

| Kode | Situasi | Perilaku sistem | Status |
| --- | --- | --- | --- |
| M-01 | Salah kirim jawaban tugas | Pengumpulan sekali, tanpa ubah | **Ada** (sengaja). **Keputusan**: izinkan kirim ulang sebelum tenggat? |
| M-02 | Terlambat mengumpulkan | Tenggat berupa tanggal; pengumpulan diterima sampai akhir hari tenggat (Asia/Jakarta), ditolak sesudahnya | **Ada**. **Keputusan**: perlu jalur "terlambat" yang ditandai? |
| M-03 | Murid kelas 1–2 belum lancar membaca | Bahasa sederhana dan ikon; wali mengisi kebiasaan | **Ada**. Tugas kelas rendah sebaiknya dikerjakan bersama wali |
| M-04 | Murid dan wali memakai satu HP keluarga | Dua akun bergantian di satu perangkat. Personalisasi disimpan per perangkat | **Celah**: risiko murid membuka akun wali yang belum keluar. Logout otomatis 30 menit membantu. **Usulan**: tombol ganti akun yang jelas |
| M-05 | Melihat nilai teman | RLS hanya mengembalikan hasil sendiri | **Ada** |
| M-06 | Membuka tugas kelas lain lewat URL | RLS mengembalikan kosong | **Ada** |
| M-07 | Pengajuan perubahan nama disetujui | Registri langsung diperbarui; snapshot nama di catatan lama tetap | **Ada** (sengaja menjaga histori) |
| M-08 | Murid naik kelas | Keanggotaan baru di tahun ajaran baru; tugas tahun lalu tidak tampil | Lihat [S-01](SKENARIO_LINTAS_PERAN.md#s-01-pergantian-tahun-ajaran-dan-kenaikan-kelas) |

## Orang tua/wali

| Kode | Situasi | Perilaku sistem | Status |
| --- | --- | --- | --- |
| W-01 | Login tetapi ruang orang tua kosong | Relasi anak belum diverifikasi admin | **Ada** (sengaja). Pesan menjelaskan bahwa hanya ananda yang sudah ditautkan sekolah yang tampil |
| W-02 | Punya dua atau lebih anak di sekolah | Pemilih ananda di ruang orang tua | **Ada** |
| W-03 | Ayah dan ibu sama-sama ingin akses | Dua akun wali, masing-masing ditautkan | **Ada** |
| W-04 | Perceraian atau hak asuh berubah | Admin mencabut relasi; wali kehilangan akses seketika | **Ada**. **Keputusan**: dokumen apa yang menjadi dasar pencabutan |
| W-05 | Mengisi kebiasaan untuk tanggal lalu | Pilih tanggal; pasangan murid/tanggal unik | **Ada**. **Keputusan**: batas mundur berapa hari |
| W-06 | Ayah dan ibu mengisi kebiasaan hari yang sama bersamaan | Revisi kedua ditolak `40001` | **Ada** |
| W-07 | Mengubah kebiasaan yang sudah divalidasi guru | Status kembali ke menunggu, jejak lama tersimpan | **Ada** |
| W-08 | Laporan ketidakhadiran ditolak guru | Laporan tertutup; wali mendapat notifikasi | **Ada**. Wali mengirim laporan baru bila perlu |
| W-08b | Laporan "ananda sakit" disetujui guru | Kini tercatat sesuai jenis pilihan wali (Sakit/Izin), dapat diganti guru | **Diperbaiki** di branch `ai/claude-laporan-wali-jenis`, belum di produksi, lihat [S-10](SKENARIO_LINTAS_PERAN.md#s-10-laporan-ketidakhadiran-dari-wali-sampai-rekap) |
| W-09 | Wali ingin mengoreksi laporan yang sudah dikirim | Tidak ada ubah atau hapus | **Ada** (sengaja). Hubungi guru lewat komunikasi |
| W-10 | Kehadiran lebih dari 30 catatan terakhir | Portal hanya mengembalikan 30 catatan per anak | **Keputusan**: cukup, atau tambah rekap bulanan |
| W-11 | Ingin membaca dokumen sekolah (misalnya kalender, RKT) | Tidak ada akses | **Keputusan** (PD-10) |
| W-12 | Membandingkan kebiasaan ananda dengan teman | Tidak ada peringkat atau perbandingan (D6) | **Ada** (sengaja) |
| W-13 | Anak pindah sekolah | Admin menonaktifkan registri dan melepas tautan | **Ada** sebagai prosedur operator, bukan otomatis |
