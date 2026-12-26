// Menentukan panduan pasang aplikasi untuk perangkat yang sedang dipakai.
export type Platform = 'ios' | 'android' | 'mac-safari' | 'desktop' | 'in-app'

// Browser bawaan Facebook, Instagram, dan sejenisnya tidak bisa memasang aplikasi web.
const IN_APP = /\bFBAN|\bFBAV|\bFB_IAB|\bInstagram\b|\bLine\/|\bMicroMessenger\b|\bTikTok|\bmusical_ly|; wv\)/i

export function detectPlatform({ userAgent, maxTouchPoints }: { userAgent: string; maxTouchPoints: number }): Platform {
  if (IN_APP.test(userAgent)) return 'in-app'
  // iPadOS memperkenalkan diri sebagai Mac; Mac sungguhan tidak punya layar sentuh.
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return 'ios'
  if (/Android/.test(userAgent)) return 'android'
  if (/Macintosh.*Version\/[\d.]+ Safari/.test(userAgent)) return 'mac-safari'
  return 'desktop'
}

// Nama tombol mengikuti panduan resmi Apple dan Google berbahasa Indonesia (Desember 2026).
export const INSTALL_STEPS: Readonly<Record<Platform, readonly string[]>> = {
  ios: [
    'Buka halaman ini di Safari.',
    'Ketuk “Bagikan”, yaitu kotak dengan panah ke atas. Jika tidak terlihat, ketuk dulu tombol menu di dekat alamat situs.',
    'Gulir daftar pilihannya, lalu ketuk “Tambah ke Layar Utama”.',
    'Jika ada pilihan “Buka sebagai App Web”, nyalakan. Setelah itu ketuk “Tambah”.',
  ],
  android: [
    'Buka halaman ini di Chrome, Edge, atau Samsung Internet.',
    'Ketuk tombol menu browser, yaitu tiga titik atau tiga garis.',
    'Pilih “Instal dan buat pintasan”. Di sebagian HP tulisannya “Instal aplikasi” atau “Tambahkan ke layar utama”.',
    'Ketuk “Instal”, lalu ikuti petunjuk di layar.',
  ],
  'mac-safari': [
    'Di bilah menu Safari, klik “File”.',
    'Pilih “Tambahkan ke Dock”, lalu klik “Tambahkan”.',
  ],
  desktop: [
    'Buka halaman ini di Chrome atau Edge.',
    'Klik ikon “Instal” di ujung kanan bilah alamat.',
    'Jika ikonnya tidak ada, buka menu browser lalu cari pilihan “Instal halaman sebagai aplikasi”.',
  ],
  'in-app': [
    'Halaman ini sedang terbuka di dalam aplikasi lain, jadi belum bisa dipasang.',
    'Buka menu aplikasi itu, lalu pilih buka di browser. Pakai Safari di iPhone atau Chrome di Android.',
    'Setelah terbuka di browser, buka lagi panduan ini untuk memasangnya.',
  ],
}
