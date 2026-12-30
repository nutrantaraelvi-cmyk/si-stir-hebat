# Indeks dokumen SI STIR HEBAT

Mulai dari tiga berkas pertama. Dokumen bertanggal yang sudah tidak berlaku ada di [`archive/`](archive/). Isinya tetap menjadi riwayat, bukan acuan kerja.

## Wajib dibaca

| Dokumen | Isi |
| --- | --- |
| [PROJECT_STATUS.md](PROJECT_STATUS.md) | Kondisi terkini: yang sudah terverifikasi, yang belum, gate rilis |
| [dokumentasi.md](../dokumentasi.md) | Struktur aplikasi, pembagian agen, jadwal pengembangan, dan alur perawatan |
| [DECISIONS.md](DECISIONS.md) | Keputusan pemilik (D1–D8 dan seterusnya); mengalahkan dokumen acuan |
| [AI_COORDINATION.md](AI_COORDINATION.md) | Aturan kerja bersama antar-agen dan klaim area aktif |

## Produk dan acuan

- [references/](references/README.md): tujuh dokumen acuan (PRD, RBAC, Database, API, UI/UX, Implementasi, SAD) beserta hierarki otoritas.
- [PRD_OPERASIONAL.md](PRD_OPERASIONAL.md), [RBAC_MATRIX.md](RBAC_MATRIX.md) (dari policy RLS aktual), [RBAC_RESMI_DRAFT.md](RBAC_RESMI_DRAFT.md).
- [API_CONTRACT.md](API_CONTRACT.md): kontrak API per modul.
- [MANUAL_PENGGUNA.md](MANUAL_PENGGUNA.md): panduan per peran, termasuk memasang aplikasi di HP, tablet, laptop, dan PC.

## Arsitektur dan keamanan

- [PETA_SYSTEM_DESIGN.md](PETA_SYSTEM_DESIGN.md): mulai dari sini. 40 topik system design, status masing-masing di proyek ini, dan urutan kekurangan yang harus ditutup.
- [desain-sistem/](desain-sistem/README.md): desain sistem, alur per peran, kasus tepi, dan skenario lintas peran beserta daftar keputusan terbuka.
- [ARSITEKTUR_APLIKASI.md](ARSITEKTUR_APLIKASI.md), [ARSITEKTUR_DATABASE.md](ARSITEKTUR_DATABASE.md), [AUDIT_ARSITEKTUR.md](AUDIT_ARSITEKTUR.md).
- [ARSITEKTUR_AUTH.md](ARSITEKTUR_AUTH.md): login, sesi, 2FA, dan siklus hidup akun, beserta usulan gerbang sesi. Pemetaan kontrolnya ada di [KEAMANAN_IDENTITAS.md](KEAMANAN_IDENTITAS.md).
- [SECURITY_REVIEW.md](SECURITY_REVIEW.md), [AUDIT_KEAMANAN.md](AUDIT_KEAMANAN.md), [AUDIT_DATA_ANAK.md](AUDIT_DATA_ANAK.md), [AUDIT_PERFORMA.md](AUDIT_PERFORMA.md).
- [INFRA_SCALING_CACHE_DB.md](INFRA_SCALING_CACHE_DB.md): lapisan cache, load balancing, server lokal (`npm run server`), dan kapasitas.
- [KETAHANAN_SISTEM.md](KETAHANAN_SISTEM.md): batas waktu, pengulangan, dan yang tetap jalan saat internet atau server putus.

## Operasional, rilis, dan database hosted

- [RUNBOOK_STAGING_DAN_MIGRASI.md](RUNBOOK_STAGING_DAN_MIGRASI.md): backup, uji restore, staging, dan penerapan migration hosted.
- [HOSTED_MIGRATION_RECONCILIATION_2026-11-22.md](HOSTED_MIGRATION_RECONCILIATION_2026-11-22.md): bukti perbedaan skema hosted.
- [AKTIVASI_DAN_RILIS.md](AKTIVASI_DAN_RILIS.md), [CI_RUNBOOK.md](CI_RUNBOOK.md), [ARSITEKTUR_CICD.md](ARSITEKTUR_CICD.md), [RUNBOOK_OPERASIONAL.md](RUNBOOK_OPERASIONAL.md), [PEMELIHARAAN.md](PEMELIHARAAN.md), [CHECKLIST_PEMILIK.md](CHECKLIST_PEMILIK.md).
- **Launch 5 Januari 2027:** [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md) (urutan langkah pemilik), [EMAIL_AUTH.md](EMAIL_AUTH.md) (template email Auth dan SMTP), [BUAT_AKUN_MASSAL.md](BUAT_AKUN_MASSAL.md) (akun guru dari CSV), [TEMPLAT_PERSETUJUAN_ORANG_TUA.md](TEMPLAT_PERSETUJUAN_ORANG_TUA.md) (surat persetujuan data murid).
- **Sesudah launch:** [BACKLOG_SETELAH_LAUNCH.md](BACKLOG_SETELAH_LAUNCH.md) (urutan dan lingkup pekerjaan).
- Retensi: [PROSEDUR_RETENSI_OPERATOR.md](PROSEDUR_RETENSI_OPERATOR.md), [DRAFT_RETENSI_DATA_ANAK.md](DRAFT_RETENSI_DATA_ANAK.md).
- Data awal: [PONDASI_DAN_PENGISIAN_SEKOLAH.md](PONDASI_DAN_PENGISIAN_SEKOLAH.md).

## Uji dan kualitas

- [PANDUAN_UAT.md](PANDUAN_UAT.md), [UAT_CHECKLIST.md](UAT_CHECKLIST.md), [QA_COVERAGE.md](QA_COVERAGE.md).
- Desain: [DESIGN_READ.md](DESIGN_READ.md), [UI_REFERENSI_NOTES.md](UI_REFERENSI_NOTES.md).

## Log

- [IMPLEMENTATION_LOG.md](IMPLEMENTATION_LOG.md): log perubahan per tanggal (terbaru di atas).
- [logs/](logs/), [qa-logs/](qa-logs/): bukti mentah run tes.
