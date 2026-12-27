import { SCHOOL } from '../../config/school'
import { LegalPage } from './LegalPage'

// Setiap kalimat harus sesuai perilaku aplikasi: hak baca di docs/RBAC_MATRIX.md,
// masa simpan di keputusan D5 (docs/DECISIONS.md). Bila isinya berubah berarti,
// naikkan PRIVACY_CONSENT_VERSION di src/lib/legal.ts.
export function PrivacyPolicy() {
  return <LegalPage id="privacy-title" title="Kebijakan Privasi" related={{ to: '/syarat', label: 'Syarat Penggunaan' }}>
    <p>{SCHOOL.appName} adalah aplikasi administrasi dan pembelajaran milik {SCHOOL.name}, {SCHOOL.region}. Sekolah adalah pengendali data pribadi di aplikasi ini. Halaman ini menjelaskan data apa yang kami kumpulkan, untuk apa, siapa yang dapat melihatnya, berapa lama disimpan, dan hak Anda.</p>

    <h2>1. Data anak</h2>
    <p>Sebagian besar data di aplikasi ini adalah data anak. Undang-undang mewajibkan persetujuan orang tua atau wali sebelum data anak diproses. Persetujuan itu diminta sekolah secara langsung sebelum data murid dimasukkan, lalu dinyatakan sekali lagi di aplikasi saat orang tua atau wali mendaftar.</p>

    <h2>2. Data yang kami kumpulkan</h2>
    <ul>
      <li><strong>Akun:</strong> nama lengkap, email, peran yang diminta, serta versi dan waktu persetujuan atas kebijakan ini. Kata sandi disimpan dalam bentuk acak satu arah, sehingga sekolah tidak dapat membacanya. Pengecualiannya kata sandi awal atau pengganti yang dibuatkan sekolah: sekolah mengetahuinya sampai Anda menggantinya.</li>
      <li><strong>Data sekolah:</strong> nama dan nomor induk guru serta murid (NIP atau NISN), kelas, jadwal, dan hubungan orang tua atau wali dengan anak.</li>
      <li><strong>Kegiatan belajar:</strong> absensi, laporan ketidakhadiran termasuk keterangan sakit, tugas dan pengumpulannya, nilai, umpan balik, catatan 7 Kebiasaan, serta pesan antara guru dan orang tua atau wali.</li>
      <li><strong>Berkas:</strong> lampiran yang diunggah pengguna, misalnya materi, tugas, dokumen sekolah, dan bukti supervisi.</li>
      <li><strong>Catatan keamanan:</strong> waktu masuk dan keluar, perubahan peran, dan jejak perubahan data penting. Layanan autentikasi juga mencatat alamat IP dan jenis browser setiap sesi.</li>
      <li><strong>Laporan galat:</strong> bila aplikasi mengalami galat saat Anda masuk, sekolah menerima pesan galat, jejak teknisnya, halaman tempat galat terjadi, dan akun yang dipakai. Email, token, dan deret angka panjang seperti NISN atau nomor telepon disamarkan sebelum dikirim.</li>
      <li><strong>Di perangkat Anda:</strong> sesi masuk, pilihan tampilan, peran yang terakhir dipakai, berkas aplikasi agar halaman terbuka saat offline, dan absensi yang belum terkirim disimpan di browser. Keluarlah dari akun setelah memakai perangkat bersama. Pilihan tampilan dan peran terakhir tetap ada setelah Anda keluar. Absensi yang belum terkirim juga tetap ada sampai dikirim atau dihapus.</li>
    </ul>

    <h2>3. Tujuan penggunaan</h2>
    <p>Data dipakai hanya untuk menjalankan layanan sekolah: absensi, pembelajaran, penilaian, komunikasi sekolah dengan keluarga, supervisi akademik, dan pengamanan akun. Kami tidak menjual data, tidak memakainya untuk iklan, dan tidak memasang alat pelacak atau analitik pihak ketiga.</p>

    <h2>4. Siapa yang dapat melihat data</h2>
    <ul>
      <li><strong>Murid</strong> melihat data dirinya sendiri, materi, tugas, dan jadwal kelasnya, serta pengumuman.</li>
      <li><strong>Orang tua atau wali</strong> melihat data anak yang hubungannya sudah diverifikasi sekolah.</li>
      <li><strong>Guru</strong> melihat data murid di kelas dan mata pelajaran yang ia ampu.</li>
      <li><strong>Kepala sekolah</strong> melihat data guru dan murid, absensi, laporan ketidakhadiran, jurnal, nilai, umpan balik tugas yang sudah terbit, catatan 7 Kebiasaan, supervisi, dokumen sekolah, dan catatan keamanan.</li>
      <li><strong>Administrator sekolah</strong> mengelola akun dan data induk, serta melihat absensi, laporan ketidakhadiran, jurnal, nilai, umpan balik tugas yang sudah terbit, catatan 7 Kebiasaan, dokumen sekolah, catatan keamanan, dan laporan galat.</li>
    </ul>
    <p>Di aplikasi, percakapan guru dan orang tua atau wali hanya terbuka bagi pihak yang bercakap. Pembatasan akses ditegakkan di database, bukan hanya di tampilan. Petugas teknis yang ditunjuk sekolah dapat membuka database untuk pemeliharaan, pencadangan, dan pemulihan.</p>

    <h2>5. Penyedia layanan</h2>
    <ul>
      <li><strong>Supabase</strong> (database, akun, dan berkas), <strong>Cloudflare</strong> (hosting), dan penyedia email memproses data atas nama sekolah. Server mereka dapat berada di luar Indonesia.</li>
      <li><strong>Google Fonts</strong> menyediakan huruf tampilan, sehingga Google menerima alamat IP dan jenis browser Anda saat halaman dibuka.</li>
      <li><strong>Cloudflare Turnstile</strong>, bila pemeriksaan keamanan ditampilkan, memeriksa tanda teknis dari browser untuk membedakan manusia dan robot.</li>
    </ul>
    <p>Kami tidak membagikan data kepada pihak lain kecuali diwajibkan oleh hukum.</p>

    <h2>6. Berapa lama data disimpan</h2>
    <ul>
      <li><strong>Data murid, absensi, nilai, dan jurnal:</strong> selama murid terdaftar, ditambah 5 tahun ajaran.</li>
      <li><strong>Catatan keamanan dan jejak perubahan:</strong> 5 tahun.</li>
      <li><strong>Pesan guru dan orang tua atau wali, serta bukti supervisi:</strong> 1 tahun ajaran.</li>
      <li><strong>Laporan galat:</strong> hanya dapat dibuka selama 30 hari, lalu dihapus ketika laporan baru masuk.</li>
    </ul>
    <p>Setelah masa itu berakhir, sekolah menghapus data lewat prosedur yang disetujui kepala sekolah. Arsip yang menurut peraturan wajib disimpan sekolah dikecualikan.</p>

    <h2>7. Hak Anda</h2>
    <p>Sesuai Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi, Anda berhak:</p>
    <ul>
      <li>meminta akses dan salinan data pribadi Anda atau anak Anda;</li>
      <li>meminta perbaikan data yang keliru. Murid dapat mengajukannya lewat Ajukan perubahan data di halaman Akun;</li>
      <li>menarik persetujuan, mengakhiri pemrosesan, dan meminta penghapusan data;</li>
      <li>menunda atau membatasi pemrosesan data.</li>
    </ul>
    <p>Sampaikan permintaan kepada administrator {SCHOOL.name} di sekolah, atau lewat tombol WhatsApp sekolah bila tersedia di aplikasi. Sekolah menanggapi permintaan akses, perbaikan, dan penarikan persetujuan paling lambat 3 x 24 jam sesuai undang-undang.</p>

    <h2>8. Keamanan</h2>
    <p>Kami memakai koneksi terenkripsi (HTTPS), pembatasan akses per peran di database, keluar otomatis setelah 30 menit tidak aktif, verifikasi dua langkah yang dapat dinyalakan di halaman Akun, dan catatan audit. Tidak ada sistem yang sepenuhnya bebas risiko. Bila terjadi kegagalan pelindungan data, sekolah memberi tahu pengguna yang terdampak secara tertulis paling lambat 3 x 24 jam.</p>

    <h2>9. Perubahan kebijakan</h2>
    <p>Bila kebijakan ini berubah secara berarti, kami memperbarui tanggal versi di atas dan memberi tahu pengguna lewat pengumuman di aplikasi.</p>
  </LegalPage>
}
