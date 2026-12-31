# RBAC SI STIR HEBAT, edisi proyek

Edisi 31 Desember 2026. Sumber: [RBAC Matrix, cakupan informasi](../references/RBAC_matriks.md). Arti status ada di [README](README.md#cara-membaca-status).

Dokumen sumber menjelaskan cakupan, tetapi belum berisi tabel peran dan izin. Tabel itu ada di sini dalam bentuk ringkas. Yang mengikat adalah [RBAC_MATRIX.md](../RBAC_MATRIX.md), yang disusun langsung dari aturan database.

## Yang berubah dari dokumen sumber

| Bagian | Semula | Sekarang | Dasar |
| --- | --- | --- | --- |
| 2.2 | Admin mengelola role dan permission | Admin menetapkan peran. Izin tiap peran tetap di migration, tidak bisa diubah dari aplikasi | `assign_school_role` |
| 2.2 | Kepala sekolah mengelola administrasi | Kepala sekolah memutuskan, data master diubah admin | D31 no. 23, [RBAC_MATRIX.md](../RBAC_MATRIX.md) |
| 2.3 | Notifikasi dan pengumuman menurut peran, kelas, dan kategori | Notifikasi otomatis per peristiwa, pengumuman untuk semua | Kode, belum diputuskan |
| 2.4 | Enam jenis hak V, C, U, D, A, E | Hak D tidak diberikan. Ditambah P (terbitkan) | Migration |

# 2.1 Gambaran umum

Setiap akun memegang satu peran. Hak ditentukan oleh peran, penugasan guru, dan hubungan wali dengan anak. Batasnya ditegakkan di database lewat RLS, izin kolom, trigger, dan RPC. Menu yang tersembunyi hanya untuk kenyamanan.

# 2.2 Cakupan pengguna

| Peran | Berwenang | Tidak berwenang |
| --- | --- | --- |
| Administrator | Aktivasi akun, data master, penautan, jadwal, pengumuman, pengajuan penghapusan data | Menyetujui modul ajar atau dokumen, membaca supervisi, membaca percakapan |
| Kepala sekolah | Supervisi, keputusan modul ajar, dokumen, koreksi absensi guru, dan penghapusan data | Mengubah data master, mengaktifkan akun, membaca percakapan |
| Guru | Absensi, jurnal, modul ajar, materi, tugas, nilai, validasi kebiasaan, laporan wali untuk kelasnya | Data kelas lain, supervisi guru lain |
| Murid | Melihat data sendiri, mengirim tugas, mengajukan perubahan data | Data murid lain, nilai yang belum terbit |
| Orang tua/wali | Melihat data anak, mengisi 7 Kebiasaan, melapor tidak masuk, berkirim pesan dengan guru | Anak yang belum diverifikasi, nilai yang belum terbit |

Akun `pending` hanya bisa membuka profilnya. Peran administrator tidak bisa diberikan dari aplikasi, hanya lewat prosedur pemilik (D22). Tenaga kependidikan belum punya peran sendiri.

# 2.3 Cakupan modul

Legenda: **V** lihat, **C** buat, **U** ubah, **A** putuskan, **P** terbitkan, **E** ekspor. "Diri", "kelas", dan "anak" menunjukkan batas data.

| Modul | Admin | Kepala sekolah | Guru | Murid | Wali |
| --- | --- | --- | --- | --- | --- |
| 1. Pengguna | V, U peran, tautan | | | | |
| 2. Data sekolah | V, C, U, E | V, E | V kelas | V diri | V data umum |
| 3a. Modul ajar | V setelah diajukan | V, A | V, C, U diri | | |
| 3b. Materi dan tugas | V kecuali draf | V kecuali draf | V, C, U, P diri | V terbit, C jawaban | V terbit |
| 4. Supervisi | | V, C, U, P, E | V diri setelah terbit | | |
| 5. Asesmen | V, E | V, E | V, C, U, P, E kelas | V, E diri terbit | V, E anak terbit |
| 6. Jurnal | V, E | V, E | V, C, E kelas | | |
| 7. Dokumen sekolah | V, U metadata | V, A | V, C, U diri | | |
| 8a. Absensi siswa | V, E | V, E | V, C, U, E kelas | V, E diri | V anak |
| 8b. Absensi guru | V | V, A koreksi | V, C diri | | |
| 9a. Laporan ketidakhadiran | V | V | V, A kelas | | V, C anak |
| 9b. 7 Kebiasaan | V | V | V, A kelas | V diri | V, C, U anak |
| 9c. Pesan | | | V, C penugasan | | V, C anak |
| 10a. Pengumuman | V, C, U, P | V, C, U, P | V | V | V |
| 10b. Notifikasi | V diri | V diri | V diri | V diri | V diri |
| 11. Laporan | Lihat huruf E | Lihat huruf E | Lihat huruf E | Lihat huruf E | Lihat huruf E |
| 12a. Audit | V | V | | | |
| 12b. Penghapusan data | V, C, catat pelaksanaan | V, A | | | |
| Jadwal | V, C, U, A usulan | V | V, C usulan | V kelas | V kelas anak |
| Perubahan data murid | V, A | V riwayat | | V, C diri | |

Admin dan kepala sekolah saat ini masih bisa membaca asesmen yang belum terbit. Keputusan D31 no. 22 membatasinya ke yang sudah terbit. Migration-nya **Belum ada**.

# 2.4 Jenis hak akses

| Kode | Hak | Catatan proyek |
| --- | --- | --- |
| V, C, U | Lihat, buat, ubah | Sama dengan dokumen sumber |
| D | Hapus | Tidak diberikan untuk data sekolah. Diganti nonaktif, arsip, atau permintaan penghapusan. Berkas yang belum final bisa dilepas pemiliknya |
| A | Putuskan | Dipegang kepala sekolah untuk urusan akademik, guru untuk laporan wali dan kebiasaan, admin untuk data dan jadwal |
| P | Terbitkan | Ditambahkan karena melihat data berbeda dari membukanya untuk orang lain |
| E | Ekspor | Mengikuti hak lihat |

# 2.5 Pembatasan akses data

| Pembatasan | Status | Dijaga dengan |
| --- | --- | --- |
| Identitas pengguna | Ada | `profiles.id` sama dengan akun yang masuk |
| Kelas | Ada | `class_enrollments`, `teacher_assignments` |
| Penugasan | Ada | `teacher_assignments` yang aktif. Penugasan dicabut, akses tertutup |
| Hubungan wali dan anak | Ada | `parent_student_relationships` yang terverifikasi |
| Jabatan | Ada | `profiles.role` |
| Kepemilikan dokumen | Ada | Penulis dokumen dan status dokumen |

# 2.6 Keamanan dan pengendalian informasi

| Mekanisme | Status | Keterangan |
| --- | --- | --- |
| Authentication | Ada | Email dan kata sandi, verifikasi dua langkah wajib untuk admin dan kepala sekolah lewat checklist (D24) |
| Authorization | Ada | RLS dan RPC |
| Row Level Security | Ada | Semua tabel `public` |
| Data validation | Ada | Di layar dan di database |
| Audit logging | Ada | `/audit` |
| Session management | Ada | Keluar otomatis 30 menit, pencabutan sesi oleh admin |
| Access control | Ada | |
| Document protection | Ada | Bucket privat dan URL sementara |

# 2.7 Batasan cakupan

Enam batasan dokumen sumber tetap. Yang paling sering ditanyakan: **administrator tidak otomatis memegang kewenangan kepala sekolah**. Karena itu kepala sekolah yang juga menjadi administrator cadangan memakai dua akun (D39).

Perubahan hak akses dilakukan lewat migration baru, diuji untuk peran yang berhak dan yang ditolak, lalu dicatat di [RBAC_MATRIX.md](../RBAC_MATRIX.md).

# 2.8 Hasil yang diharapkan

Tidak berubah. Pengesahan matriks oleh sekolah masih berupa draf di [RBAC_RESMI_DRAFT.md](../RBAC_RESMI_DRAFT.md) dan **Menunggu sekolah**.
