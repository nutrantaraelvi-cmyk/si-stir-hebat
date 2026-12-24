// Identitas sekolah: satu sumber untuk semua teks statis (header, beranda,
// login, PDF, autentikator 2FA, judul halaman). Data yang dapat diubah
// administrator tanpa rilis (nama resmi, nomor WhatsApp) tetap di tabel
// `school_settings`. Bila berkas ini diubah, sesuaikan juga index.html dan
// public/manifest.webmanifest; tests/school-identity.test.mjs memeriksanya.

export const SCHOOL = {
  /** Nama aplikasi. */
  appName: 'SI STIR HEBAT',
  /** Nama aplikasi dipecah untuk logo teks di header (bagian kedua ditebalkan). */
  appNameParts: ['SI STIR', 'HEBAT'] as const,
  /** Nama sekolah. */
  name: 'SDN 03 Wonosari',
  /** Wilayah sekolah. */
  region: 'Boalemo, Gorontalo',
  /** Semboyan pendek di footer. */
  motto: 'Tumbuh Bersama',
  /** Ajakan penutup di beranda. */
  slogan: 'Bersama wujudkan anak Indonesia hebat',
  /** Deskripsi untuk meta description dan manifest. */
  description: 'Portal informasi dan administrasi SDN 03 Wonosari untuk guru, murid, orang tua, dan pengelola sekolah.',
  /** Visi aplikasi di beranda. */
  vision: 'Membangun ekosistem digital sekolah yang terintegrasi untuk mendukung supervisi berkualitas, pembelajaran yang terorganisasi, perkembangan karakter peserta didik, serta kolaborasi antara sekolah dan keluarga.',
  /** Warna utama; sama dengan --brand di src/styles/tokens.css. */
  brandColor: '#5400c1',
} as const

/** Judul dokumen, mis. "SI STIR HEBAT | SDN 03 Wonosari". */
export const documentTitle = `${SCHOOL.appName} | ${SCHOOL.name}`
