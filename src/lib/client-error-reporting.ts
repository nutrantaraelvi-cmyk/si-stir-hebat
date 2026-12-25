import { createErrorReporter, installGlobalErrorReporting, type ClientErrorReport } from './error-reporting'
import { supabase } from './supabase'

// Hanya akun yang login yang dapat melapor (RPC menolak anon), jadi permintaan
// tidak dikirim tanpa sesi. Mode demo tidak memiliki klien Supabase.
async function sendToSupabase(report: ClientErrorReport): Promise<void> {
  const client = supabase
  if (!client) throw new Error('Supabase belum dikonfigurasi')
  const { data } = await client.auth.getSession()
  if (!data.session) throw new Error('Tanpa sesi')
  const { error } = await client.rpc('report_client_error', report)
  if (error) throw error
}

export const reportClientError = createErrorReporter({ send: sendToSupabase })

export function startClientErrorReporting(): () => void {
  if (typeof window === 'undefined') return () => undefined
  return installGlobalErrorReporting(window, reportClientError, () => window.location.href)
}
