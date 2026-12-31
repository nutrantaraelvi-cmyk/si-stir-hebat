import { createClient } from '@supabase/supabase-js'
import { isConfigured, publicSupabaseConfig } from './config.ts'
import { buatFetchDenganTimeout } from './api/timeout.ts'

// Setiap permintaan (REST, RPC, Auth, Storage) punya batas waktu agar tidak menggantung di jaringan buruk.
const fetchDenganTimeout = buatFetchDenganTimeout((input, init) => fetch(input, init))

export const supabase = isConfigured && publicSupabaseConfig
  ? createClient(publicSupabaseConfig.url, publicSupabaseConfig.key, { global: { fetch: fetchDenganTimeout } })
  : null
