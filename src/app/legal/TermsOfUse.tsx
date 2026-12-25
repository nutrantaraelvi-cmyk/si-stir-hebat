import { Link } from 'react-router-dom'
import { SCHOOL } from '../../config/school'
import { LegalPage } from './LegalPage'

export function TermsOfUse() {
  return <LegalPage id="terms-title" title="Syarat Penggunaan" related={{ to: '/privasi', label: 'Kebijakan Privasi' }}>
    <p>Dengan membuat akun dan memakai {SCHOOL.appName}, Anda menyetujui syarat berikut. Untuk murid, orang tua atau wali ikut menyetujui syarat ini atas nama anaknya.</p>

    <h2>1. Siapa yang boleh memakai aplikasi</h2>
    <p>Aplikasi ini hanya untuk guru, murid, orang tua atau wali murid, kepala sekolah, dan administrator {SCHOOL.name}. Akun yang didaftarkan sendiri belum dapat dipakai sampai sekolah memeriksa identitas Anda dan menetapkan peran.</p>

    <h2>2. Akun Anda</h2>
    <ul>
      <li>Isi nama dan email dengan benar.</li>
      <li>Jaga kerahasiaan kata sandi dan jangan meminjamkan akun kepada orang lain.</li>
      <li>Segera beri tahu administrator sekolah bila akun Anda dipakai orang lain tanpa izin.</li>
    </ul>

    <h2>3. Penggunaan yang tidak diperbolehkan</h2>
    <ul>
      <li>Mencoba membuka data yang bukan hak akses Anda.</li>
      <li>Mengunggah isi yang melanggar hukum, menghina, atau memuat data pribadi orang lain tanpa izin.</li>
      <li>Mengunggah foto atau karya anak yang tidak diperlukan untuk keperluan sekolah.</li>
      <li>Mengganggu, membebani, atau merusak layanan.</li>
    </ul>

    <h2>4. Isi dan data</h2>
    <p>Data sekolah, nilai, dan absensi adalah catatan sekolah. Pengguna bertanggung jawab atas isi yang ia unggah atau tulis. Pemrosesan data pribadi dijelaskan di <Link to="/privasi">Kebijakan Privasi</Link>.</p>

    <h2>5. Ketersediaan layanan</h2>
    <p>Sekolah berupaya menjaga aplikasi tetap tersedia, tetapi layanan dapat terhenti sementara untuk pemeliharaan atau karena gangguan di luar kendali sekolah.</p>

    <h2>6. Penonaktifan akun</h2>
    <p>Sekolah dapat menonaktifkan akun yang melanggar syarat ini atau yang tidak lagi terhubung dengan sekolah, misalnya karena murid sudah lulus atau pindah.</p>

    <h2>7. Perubahan syarat</h2>
    <p>Bila syarat ini berubah secara berarti, kami memperbarui tanggal versi di atas dan memberi tahu pengguna lewat pengumuman di aplikasi.</p>
  </LegalPage>
}
