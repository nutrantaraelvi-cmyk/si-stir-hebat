import type { SupabaseClient } from '@supabase/supabase-js'

export type Notification = {
  id: string
  recipient_profile_id: string
  category: 'announcement' | 'absence_report' | 'supervision' | 'assessment' | 'document' | 'teaching_module' | 'communication' | 'learning' | 'teacher_attendance' | 'schedule' | 'account' | 'habit' | 'system'
  priority: 'normal' | 'important' | 'urgent'
  title: string
  body: string
  read_at: string | null
  created_at: string
  reference_type: 'announcement' | 'absence_report' | 'supervision' | 'document' | 'teaching_module' | 'communication' | 'assessment' | 'class_material' | 'task_feedback' | 'teacher_attendance_correction' | 'schedule_proposal' | 'account' | 'habit_record' | 'student_data_change' | 'deletion_request' | null
  reference_id: string | null
  event_key: string
}

const columns = 'id,recipient_profile_id,category,priority,title,body,read_at,created_at,reference_type,reference_id,event_key'

export function validateNotificationPage(page: number): void {
  if (!Number.isSafeInteger(page) || page < 0 || page > 10000) throw new Error('Halaman notifikasi tidak valid.')
}

export async function daftarNotifikasi(client: SupabaseClient, page = 0): Promise<{ items: Notification[]; hasMore: boolean }> {
  validateNotificationPage(page)
  const { data, error } = await client.from('notifications').select(columns).order('created_at', { ascending: false }).order('id', { ascending: false }).range(page * 25, page * 25 + 25)
  if (error) throw error
  const rows = (data ?? []) as Notification[]
  return { items: rows.slice(0, 25), hasMore: rows.length > 25 }
}

export async function tandaiNotifikasiDibaca(client: SupabaseClient, id: string): Promise<Notification> {
  if (!id.trim()) throw new Error('Identitas notifikasi tidak valid.')
  const { data, error } = await client.rpc('mark_notification_read', { target_id: id })
  if (error) throw error
  return data as Notification
}

// Jumlah belum dibaca milik akun aktif. Dihitung di server (RLS berlaku) tanpa
// mengunduh daftar notifikasi ke browser.
export async function hitungNotifikasiBelumDibaca(client: SupabaseClient): Promise<number> {
  const { data, error } = await client.rpc('count_unread_notifications')
  if (error) throw error
  const total = Number(data)
  if (!Number.isSafeInteger(total) || total < 0) throw new Error('Jumlah notifikasi tidak valid.')
  return total
}

// Sinyal di dalam aplikasi agar penghitung di navigasi memuat ulang setelah
// status baca berhasil disimpan.
export const notificationsChangedEvent = 'si-stir:notifications-changed'
export function umumkanNotifikasiBerubah() {
  window.dispatchEvent(new Event(notificationsChangedEvent))
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Tautan tujuan dari notifikasi. Tujuan memeriksa izin terkini saat dibuka.
export function tautanNotifikasi(item: Pick<Notification, 'reference_type' | 'reference_id' | 'recipient_profile_id' | 'category'>): { to: string; label: string } | null {
  if (!item.reference_id) return null
  if (item.reference_type === 'assessment' && uuidPattern.test(item.reference_id)) {
    return { to: `/asesmen?asesmen=${encodeURIComponent(item.reference_id)}`, label: 'Lihat asesmen' }
  }
  if (item.category === 'habit' && item.reference_type === 'habit_record') {
    return { to: '/kebiasaan', label: 'Buka 7 Kebiasaan' }
  }
  if (item.category === 'account' && item.reference_type === 'student_data_change' && uuidPattern.test(item.reference_id)) {
    return { to: '/perubahan-data', label: 'Buka perubahan data' }
  }
  if (item.category === 'system' && item.reference_type === 'deletion_request' && uuidPattern.test(item.reference_id)) {
    return { to: '/penghapusan-data', label: 'Buka permintaan penghapusan' }
  }
  if (item.category === 'account' && item.reference_type === 'account' && item.recipient_profile_id !== item.reference_id) {
    return { to: `/akun-sekolah?akun=${encodeURIComponent(item.reference_id)}`, label: 'Verifikasi pendaftar' }
  }
  return null
}

export function isAssessmentId(value: string | null): value is string {
  return Boolean(value && uuidPattern.test(value))
}
