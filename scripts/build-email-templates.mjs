// Membuat template email Supabase Auth berbahasa Indonesia dari identitas di
// src/config/school.ts. Hasil ditulis ke supabase/templates/ dan dirujuk
// supabase/config.toml (stack lokal). Produksi: tempel isi tiap berkas di
// Dashboard > Authentication > Email Templates (lihat docs/EMAIL_AUTH.md).
//
// Keamanan: template sengaja tidak memakai {{ .Data.* }}. Metadata pendaftaran
// diisi oleh siapa pun yang mendaftar, termasuk dengan alamat email orang lain,
// sehingga nama di metadata bisa dipakai menyisipkan teks penipuan ke email resmi sekolah.
//
// Pakai: node scripts/build-email-templates.mjs          (tulis berkas)
//        node scripts/build-email-templates.mjs --check  (gagal bila berkas basi)
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { SCHOOL } from '../src/config/school.ts'

const escape = value => String(value).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char])

const button = (label) => `<p style="margin:24px 0"><a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:${SCHOOL.brandColor};color:#ffffff;font-weight:600;text-decoration:none">${label}</a></p>
      <p style="margin:0 0 16px;color:#5b5670;font-size:13px">Bila tombol tidak bisa dibuka, salin alamat ini ke browser:<br><span style="word-break:break-all">{{ .ConfirmationURL }}</span></p>`

const layout = ({ heading, body }) => `<!doctype html>
<html lang="id">
  <body style="margin:0;padding:24px;background:#f5f3fa;font-family:Arial,Helvetica,sans-serif;color:#1a0b3b">
    <div style="max-width:520px;margin:0 auto;padding:28px;border-radius:12px;background:#ffffff">
      <p style="margin:0 0 4px;color:${SCHOOL.brandColor};font-size:13px;font-weight:700;letter-spacing:.04em">${escape(SCHOOL.appName)}</p>
      <p style="margin:0 0 20px;color:#5b5670;font-size:13px">${escape(SCHOOL.name)} · ${escape(SCHOOL.region)}</p>
      <h1 style="margin:0 0 16px;font-size:20px">${heading}</h1>
      ${body}
      <hr style="margin:24px 0;border:0;border-top:1px solid #e7e3f0">
      <p style="margin:0;color:#5b5670;font-size:12px">Email ini dikirim otomatis oleh ${escape(SCHOOL.appName)} dari ${escape(SCHOOL.name)}. Petugas sekolah tidak pernah meminta kata sandi atau kode verifikasi Anda. Jangan teruskan email ini kepada siapa pun.</p>
    </div>
  </body>
</html>
`

const ignore = '<p style="margin:0 0 16px">Bila Anda tidak merasa meminta ini, abaikan email ini. Akun Anda tetap aman.</p>'
const report = `<p style="margin:0 0 16px">Bila bukan Anda yang melakukannya, segera ganti kata sandi lewat menu <strong>Lupa kata sandi</strong> dan hubungi administrator ${escape(SCHOOL.name)}.</p>`

export const templates = [
  {
    key: 'template.confirmation', file: 'confirmation.html',
    subject: `Konfirmasi email akun ${SCHOOL.appName}`,
    heading: 'Konfirmasi alamat email',
    body: `<p style="margin:0 0 16px">Terima kasih sudah mendaftar di ${escape(SCHOOL.appName)}. Tekan tombol di bawah untuk mengonfirmasi alamat email ini.</p>
      <p style="margin:0 0 16px">Setelah itu, administrator sekolah akan mencocokkan identitas dan menetapkan peran akun Anda sebelum layanan sekolah dapat dibuka.</p>
      ${button('Konfirmasi email')}
      ${ignore}`,
  },
  {
    key: 'template.recovery', file: 'recovery.html',
    subject: `Atur ulang kata sandi ${SCHOOL.appName}`,
    heading: 'Atur ulang kata sandi',
    body: `<p style="margin:0 0 16px">Kami menerima permintaan untuk mengatur ulang kata sandi akun ini. Tautan berlaku satu kali dan akan kedaluwarsa.</p>
      ${button('Buat kata sandi baru')}
      ${ignore}`,
  },
  {
    key: 'template.invite', file: 'invite.html',
    subject: `Undangan akun ${SCHOOL.appName} dari ${SCHOOL.name}`,
    heading: 'Anda diundang bergabung',
    body: `<p style="margin:0 0 16px">${escape(SCHOOL.name)} membuatkan akun ${escape(SCHOOL.appName)} untuk alamat email ini. Tekan tombol di bawah, lalu buat kata sandi Anda sendiri.</p>
      ${button('Terima undangan')}
      ${ignore}`,
  },
  {
    key: 'template.email_change', file: 'email_change.html',
    subject: `Konfirmasi email baru akun ${SCHOOL.appName}`,
    heading: 'Konfirmasi perubahan email',
    body: `<p style="margin:0 0 16px">Ada permintaan mengganti email akun dari {{ .Email }} ke {{ .NewEmail }}. Tekan tombol di bawah untuk mengonfirmasi.</p>
      ${button('Konfirmasi email baru')}
      ${ignore}`,
  },
  {
    key: 'template.reauthentication', file: 'reauthentication.html',
    subject: `Kode verifikasi ${SCHOOL.appName}: {{ .Token }}`,
    heading: 'Kode verifikasi',
    body: `<p style="margin:0 0 16px">Masukkan kode berikut untuk melanjutkan tindakan pada akun Anda:</p>
      <p style="margin:0 0 16px;font-size:28px;font-weight:700;letter-spacing:.2em">{{ .Token }}</p>
      ${ignore}`,
  },
  {
    key: 'notification.password_changed', file: 'password_changed_notification.html',
    subject: `Kata sandi akun ${SCHOOL.appName} telah diganti`,
    heading: 'Kata sandi telah diganti',
    body: `<p style="margin:0 0 16px">Kata sandi akun ${escape(SCHOOL.appName)} Anda baru saja diganti.</p>
      ${report}`,
  },
  {
    key: 'notification.mfa_factor_enrolled', file: 'mfa_factor_enrolled_notification.html',
    subject: `Verifikasi dua langkah aktif di akun ${SCHOOL.appName}`,
    heading: 'Verifikasi dua langkah ditambahkan',
    body: `<p style="margin:0 0 16px">Metode verifikasi {{ .FactorType }} baru saja ditambahkan ke akun Anda. Mulai sekarang, setiap masuk akan meminta kode dari aplikasi autentikator.</p>
      ${report}`,
  },
  {
    key: 'notification.mfa_factor_unenrolled', file: 'mfa_factor_unenrolled_notification.html',
    subject: `Verifikasi dua langkah dilepas dari akun ${SCHOOL.appName}`,
    heading: 'Verifikasi dua langkah dilepas',
    body: `<p style="margin:0 0 16px">Metode verifikasi {{ .FactorType }} baru saja dilepas dari akun Anda.</p>
      ${report}`,
  },
]

export const render = template => layout(template)

const dir = new URL('../supabase/templates/', import.meta.url)

async function main(check) {
  await mkdir(dir, { recursive: true })
  const stale = []
  for (const template of templates) {
    const url = new URL(template.file, dir)
    const html = render(template)
    if (check) {
      const current = await readFile(url, 'utf8').catch(() => '')
      if (current.replace(/\r\n/g, '\n') !== html) stale.push(template.file)
    } else {
      await writeFile(url, html)
    }
  }
  if (stale.length) {
    process.exitCode = 1
    console.error(`Template email basi: ${stale.join(', ')}. Jalankan node scripts/build-email-templates.mjs`)
  }
}

if (process.argv[1]?.endsWith('build-email-templates.mjs')) {
  await main(process.argv.includes('--check'))
}
