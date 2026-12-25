export function validateNewPassword(password: string, confirmation: string): string {
  if (password.length < 8) return 'Kata sandi harus berisi minimal 8 karakter.'
  if (password !== confirmation) return 'Konfirmasi kata sandi belum sama.'
  return ''
}

const sessionEnded = 'Sesi sudah berakhir. Minta tautan pemulihan baru.'
const failureMessages: Readonly<Record<string, string>> = {
  same_password: 'Kata sandi baru harus berbeda dari kata sandi yang sekarang.',
  weak_password: 'Kata sandi ini terlalu mudah ditebak atau pernah bocor. Pilih kata sandi lain.',
  insufficient_aal: 'Verifikasi dua langkah belum selesai. Muat ulang halaman ini, masukkan kode 6 angka, lalu simpan lagi.',
  over_request_rate_limit: 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.',
  session_expired: sessionEnded,
  session_not_found: sessionEnded,
  AuthSessionMissingError: sessionEnded,
  AuthRetryableFetchError: 'Koneksi bermasalah. Silakan coba lagi.',
}

/** Pesan untuk galat supabase.auth.updateUser({ password }), dari `code` atau `name`-nya. */
export function passwordChangeError(failure: { code?: unknown; name?: unknown }): string {
  return failureMessages[String(failure.code)] ?? failureMessages[String(failure.name)]
    ?? 'Kata sandi belum dapat diubah. Coba lagi. Bila tetap gagal, minta tautan pemulihan baru.'
}
