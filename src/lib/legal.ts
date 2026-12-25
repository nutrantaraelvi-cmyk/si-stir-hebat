// Versi Kebijakan Privasi dan Syarat Penggunaan yang disetujui saat mendaftar.
// Ubah tanggal ini setiap kali isi halaman /privasi atau /syarat berubah secara
// berarti. Database hanya menyimpan nilai berformat YYYY-MM-DD (migration
// 20261224110000_privacy_consent_and_client_errors).
export const PRIVACY_CONSENT_VERSION = '2026-12-24'

export type SignupMetadata = {
  full_name: string
  requested_role?: string
  privacy_consent_version: string
}

// Peran administrator tidak pernah diminta lewat pendaftaran mandiri.
export function signupMetadata(fullName: string, role: string): SignupMetadata {
  const base = { full_name: fullName, privacy_consent_version: PRIVACY_CONSENT_VERSION }
  return role === 'administrator' ? base : { ...base, requested_role: role }
}
