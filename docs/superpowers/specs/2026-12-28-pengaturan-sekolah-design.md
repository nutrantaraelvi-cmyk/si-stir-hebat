# Kalender sekolah dan Pengaturan sekolah

Disetujui pemilik 28 Desember 2026. Branch `ai/claude-pengaturan-sekolah`, di atas branch launch `459c3d1`. Tidak menahan launch 5 Januari.

## Tujuan

Lima tabel konfigurasi (`grading_settings`, `school_calendar_events`, `teacher_attendance_status_types`, `teacher_document_types`, `retention_policies`) sudah ada di database tetapi tidak punya layar.

## Keputusan

| Hal | Keputusan |
| --- | --- |
| `/kalender` | Dibaca kelima peran, per bulan. Administrator menambah, mengubah, menghapus (dengan konfirmasi). |
| `/pengaturan-sekolah/:tab` | Administrator mengubah, kepala sekolah membaca, peran lain ditolak. Tab: KKM, status absensi guru, jenis dokumen guru, masa simpan data. |
| KKM | Dibaca dari database oleh hasil asesmen, rekap, CSV, Excel, dan PDF. Berlaku juga untuk label nilai lama; layar mengingatkan sebelum disimpan. Baris kosong memakai 75 (nilai bawaan tabel). Gagal membaca berarti galat muat, bukan diam-diam 75. |
| Status dan jenis dokumen | Tambah, ubah nama, nonaktifkan. Tanpa hapus. Layar menyebut bahwa daftar belum dipakai formulir lain. |
| Masa simpan | Mengubah kebijakan tertulis. Layar menyebut bahwa tidak ada data yang terhapus otomatis. |
| Hapus agenda | RPC `delete_school_calendar_event`, bukan hak DELETE, karena `rls_invariants.sql` melarang hapus langsung dari klien. |

## Pendekatan lain yang tidak dipilih

- **Layar tanpa migration:** salah ketik pada kalender dan daftar tidak bisa diperbaiki.
- **Tab tambahan di Data sekolah:** sudah sembilan tab, dan formulir umumnya tidak mendukung hapus.

## Di luar cakupan

Memakai status absensi dan jenis dokumen di formulir lain, menandai hari libur di absensi, penghapusan data otomatis, dan pencatatan perubahan pengaturan di log audit.

## Tahapan

1. Migration `20261228090000_school_settings_editing` dan tes hak akses per peran.
2. KKM dari database: `statusKetuntasan` membandingkan bilangan bulat supaya nilai tepat KKM selalu tuntas, lalu semua pemakainya menerima KKM.
3. Halaman Kalender sekolah.
4. Halaman Pengaturan sekolah.
5. Rute, menu, kartu layanan, tes browser, dan dokumen.
