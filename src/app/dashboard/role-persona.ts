import { Backpack, Compass, HandHeart, NotebookPen, ServerCog, type LucideIcon } from 'lucide-react'

// Karakter tiap ruang peran: lambang, sifat, dan gaya bahasa.
// Satu sumber untuk semua teks pembuka dashboard supaya tiap ruang konsisten
// dengan panduannya (docs/PANDUAN_PERSONA_RUANG.md). Ini hanya tampilan:
// hak akses tetap ditegakkan oleh RLS dan fungsi izin.

export type PersonaRole = 'student' | 'teacher' | 'parent' | 'principal' | 'administrator'

export type RolePersona = {
  /** Nama karakter ruang, tampil sebagai label lambang. */
  character: string
  /** Lambang ruang; berbeda dari ikon layanan agar tidak tertukar. */
  icon: LucideIcon
  /** Tiga sifat yang menjelaskan cara ruang ini "berbicara". */
  traits: [string, string, string]
  /** Sapaan pada judul halaman, diikuti nama pengguna. */
  hello: string
  /** Subjudul di bawah sapaan. */
  lead: string
  /** Kartu ruang peran. */
  spaceTitle: string
  spaceBody: string
  spaceAction: string
  /** Catatan kecil pada ilustrasi pembuka ruang. */
  motto: string
  /** Panel pintasan. */
  shortcuts: { title: string; toggle: string; intro: string; empty: string }
  /** Catatan di bawah sapaan: hari sekolah (Senin-Sabtu) dan hari libur (Minggu). */
  dayNote: { school: string; holiday: string }
}

const formalShortcuts = {
  title: 'Pintasan saya',
  toggle: 'Atur pintasan',
  empty: 'untuk menyematkan layanan yang sering Anda buka.',
}

export const rolePersonas: Record<PersonaRole, RolePersona> = {
  // Murid SD: kalimat pendek, "kamu", ajakan positif, tanpa istilah administrasi.
  student: {
    character: 'Si Penjelajah',
    icon: Backpack,
    traits: ['Ceria', 'Ingin tahu', 'Berani mencoba'],
    hello: 'Hai',
    lead: 'Selamat datang di ruang belajarmu. Pilih kegiatan yang ingin kamu lanjutkan.',
    spaceTitle: 'Ruang Murid',
    spaceBody: 'Materi, tugas, jadwal, dan catatan belajarmu ada di satu tempat.',
    spaceAction: 'Lihat kegiatan belajar',
    motto: 'Ayo belajar',
    dayNote: {
      school: 'Cek jadwal hari ini dan tugas yang belum kamu kumpulkan, ya.',
      holiday: 'Hari ini libur sekolah. Istirahat yang cukup, lalu baca lagi materi favoritmu.',
    },
    shortcuts: {
      title: 'Pintasanku',
      toggle: 'Atur pintasanku',
      intro: 'Pilih kegiatan favoritmu supaya selalu ada di atas. Pilihan ini hanya tersimpan di perangkat ini.',
      empty: 'untuk memilih kegiatan yang sering kamu buka.',
    },
  },
  // Guru: rekan sejawat, "Anda", kata kerja tindakan, menghargai waktu mengajar.
  teacher: {
    character: 'Si Penggerak',
    icon: NotebookPen,
    traits: ['Tekun', 'Kreatif', 'Peduli murid'],
    hello: 'Halo',
    lead: 'Selamat datang di ruang kerja guru. Kelola kegiatan mengajar dan kelas Anda di sini.',
    spaceTitle: 'Ruang Guru',
    spaceBody: 'Siapkan materi dan perangkat ajar, lalu lanjutkan kegiatan kelas sesuai penugasan Anda.',
    spaceAction: 'Buka ruang guru',
    motto: 'Ruang untuk berkarya',
    dayNote: {
      school: 'Mulai dari absensi kelas, lalu lanjutkan materi dan penilaian Anda.',
      holiday: 'Hari ini libur sekolah. Anda tetap dapat menyiapkan materi untuk pekan depan.',
    },
    shortcuts: { ...formalShortcuts, intro: 'Layanan mengajar yang paling sering Anda pakai tampil paling atas. Pilihan ini hanya tersimpan di perangkat ini.' },
  },
  // Orang tua/wali: hangat dan menenangkan, sapaan "Bapak/Ibu", anak disebut "ananda".
  parent: {
    character: 'Si Pendamping',
    icon: HandHeart,
    traits: ['Hangat', 'Sabar', 'Dekat dengan sekolah'],
    hello: 'Halo',
    lead: 'Bapak/Ibu dapat mengikuti kabar ananda dan layanan keluarga dari sini.',
    spaceTitle: 'Ruang Orang Tua',
    spaceBody: 'Dampingi belajar ananda dan tetap terhubung dengan guru serta sekolah.',
    spaceAction: 'Buka ruang keluarga',
    motto: 'Dekat dan peduli',
    dayNote: {
      school: 'Bapak/Ibu dapat melihat kehadiran ananda dan kabar terbaru dari sekolah.',
      holiday: 'Hari ini libur sekolah. Bapak/Ibu dapat menemani ananda membaca dan mengisi 7 Kebiasaan.',
    },
    shortcuts: { ...formalShortcuts, empty: 'untuk menyematkan layanan yang sering Bapak/Ibu buka.', intro: 'Layanan pilihan Bapak/Ibu tampil paling atas. Pilihan ini hanya tersimpan di perangkat ini.' },
  },
  // Kepala sekolah: formal, ringkas, berorientasi keputusan dan tindak lanjut.
  principal: {
    character: 'Si Nakhoda',
    icon: Compass,
    traits: ['Bijak', 'Visioner', 'Tegas menindaklanjuti'],
    hello: 'Halo',
    lead: 'Pantau supervisi dan layanan sekolah, lalu tetapkan tindak lanjut sesuai kewenangan.',
    spaceTitle: 'Ruang Kepala Sekolah',
    spaceBody: 'Ringkasan supervisi, perangkat ajar yang menunggu keputusan, dan kondisi layanan sekolah.',
    spaceAction: 'Buka ruang kepsek',
    motto: 'Arahkan dengan bijak',
    dayNote: {
      school: 'Tinjau sesi supervisi dan modul ajar yang menunggu keputusan Bapak/Ibu.',
      holiday: 'Hari ini libur sekolah. Ringkasan supervisi tetap dapat Bapak/Ibu tinjau kapan saja.',
    },
    shortcuts: { ...formalShortcuts, intro: 'Hal yang perlu Bapak/Ibu pantau tampil paling atas. Pilihan ini hanya tersimpan di perangkat ini.', empty: 'untuk menyematkan layanan yang sering Bapak/Ibu pantau.' },
  },
  // Administrator: lugas, teliti, menyebut status dan objek data dengan tepat.
  administrator: {
    character: 'Si Penjaga Sistem',
    icon: ServerCog,
    traits: ['Teliti', 'Sigap', 'Rapi'],
    hello: 'Halo',
    lead: 'Kelola data dasar, akun, dan layanan sekolah. Periksa status sebelum mengubah data.',
    spaceTitle: 'Ruang Admin',
    spaceBody: 'Kelola data dasar, periksa tautan akun, dan pantau layanan sekolah dari satu tempat.',
    spaceAction: 'Buka pusat kendali',
    motto: 'Data rapi, sekolah tenang',
    dayNote: {
      school: 'Periksa akun yang menunggu verifikasi sebelum Anda mengubah data lain.',
      holiday: 'Hari ini libur sekolah. Waktu yang tepat bagi Anda untuk merapikan data dasar.',
    },
    shortcuts: { ...formalShortcuts, intro: 'Tugas pengelolaan yang sering Anda kerjakan tampil paling atas. Pilihan ini hanya tersimpan di perangkat ini.' },
  },
}

export const personaFor = (role?: string | null): RolePersona | null =>
  role && Object.hasOwn(rolePersonas, role) ? rolePersonas[role as PersonaRole] : null
