import type { SupabaseClient } from '@supabase/supabase-js'
import { SCHOOL } from '../../config/school.ts'

// Verifikasi dua langkah (2FA) memakai aplikasi autentikator (TOTP) bawaan
// Supabase Auth. Kode rahasia tidak pernah disimpan aplikasi ini: QR hanya
// ditampilkan sekali saat aktivasi, lalu dibuang dari memori.

// Nama yang tampil di aplikasi autentikator; menyebut sekolah agar mudah dikenali.
export const FRIENDLY_NAME = `${SCHOOL.appName} ${SCHOOL.name}`
export const CODE_PATTERN = /^\d{6}$/

export type TotpFactor = { id: string; createdAt: string }
export type Enrollment = { factorId: string; qrCode: string; secret: string }

export function normalizeCode(raw: string) {
  return raw.replace(/\D/g, '').slice(0, 6)
}

export async function listVerifiedTotp(client: SupabaseClient): Promise<TotpFactor[]> {
  const { data, error } = await client.auth.mfa.listFactors()
  if (error) throw error
  return data.totp.map(factor => ({ id: factor.id, createdAt: factor.created_at }))
}

// Faktor yang belum terverifikasi (aktivasi yang ditinggal di tengah jalan)
// dihapus dulu karena nama faktor harus unik per akun.
export async function startEnrollment(client: SupabaseClient): Promise<Enrollment> {
  const { data: factors, error: listError } = await client.auth.mfa.listFactors()
  if (listError) throw listError
  for (const stale of factors.all.filter(factor => factor.factor_type === 'totp' && factor.status !== 'verified')) {
    const { error } = await client.auth.mfa.unenroll({ factorId: stale.id })
    if (error) throw error
  }
  const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: FRIENDLY_NAME, issuer: FRIENDLY_NAME })
  if (error) throw error
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret }
}

export async function verifyCode(client: SupabaseClient, factorId: string, code: string) {
  const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code })
  if (error) throw error
}

export async function removeFactor(client: SupabaseClient, factorId: string) {
  const { error } = await client.auth.mfa.unenroll({ factorId })
  if (error) throw error
}

// true bila akun punya 2FA aktif tetapi sesi ini baru lolos kata sandi.
export async function needsSecondStep(client: SupabaseClient) {
  const { data, error } = await client.auth.mfa.getAuthenticatorAssuranceLevel()
  if (error) throw error
  return data.currentLevel === 'aal1' && data.nextLevel === 'aal2'
}

export function friendlyMfaError(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  if (message.includes('invalid') || message.includes('expired')) return 'Kode salah atau sudah kedaluwarsa. Masukkan kode terbaru dari aplikasi autentikator.'
  if (message.includes('aal2')) return 'Masuk ulang dengan kode autentikator sebelum mengubah pengaturan ini.'
  if (message.includes('disabled') || message.includes('not enabled')) return 'Verifikasi dua langkah belum diaktifkan oleh pengelola sistem.'
  if (message.includes('rate') || message.includes('too many')) return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.'
  return 'Belum berhasil. Periksa koneksi lalu coba lagi.'
}
