import { useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { schoolRoleLabels } from '../lib/school'
import { isPending } from '../utils/permissions'

export type ProfileData = { id: string; full_name: string; role: string }

export function Profile({ userId, onProfile }: { userId: string; onProfile?: (profile: ProfileData) => void }) {
  const [profile, setProfile] = useState<ProfileData | null>(null)
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [attempt, setAttempt] = useState(0)
  // Pemberitahuan ke induk tidak boleh memicu pemuatan ulang profil.
  const notify = useRef(onProfile)
  useEffect(() => { notify.current = onProfile })

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')

    const client = supabase
    const load = async () => {
      if (!client) {
        if (active) setLoading(false)
        return
      }
      try {
        const { data, error: failure } = await client.from('profiles').select('id, full_name, role').eq('id', userId).maybeSingle()
        if (failure) throw failure
        if (active) {
          setProfile(data)
          setName(data?.full_name ?? '')
          if (data) notify.current?.(data)
          if (!data) setError('Profil belum tersedia. Hubungi administrator sekolah.')
        }
      } catch {
        if (active) setError('Profil tidak dapat dimuat. Coba lagi atau hubungi administrator untuk memeriksa database.')
      } finally { if (active) setLoading(false) }
    }
    void load()
    return () => { active = false }
  }, [userId, attempt])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const fullName = name.trim()
    if (!fullName || fullName.length > 120) { setError('Isi nama antara 1 dan 120 karakter.'); return }
    if (fullName === profile?.full_name) { setError(''); setMessage('Tidak ada perubahan nama.'); return }
    setSaving(true)
    setError('')
    setMessage('')

    const client = supabase
    if (!client) {
      setError('Konfigurasi Supabase belum tersedia. Periksa pengaturan sekolah.')
      setSaving(false)
      return
    }
    try {
      const { data, error: failure } = await client.from('profiles').update({ full_name: fullName }).eq('id', userId).select('id, full_name, role').single()
      if (failure) throw failure
      setProfile(data)
      setName(data.full_name)
      notify.current?.(data)
      setMessage('Nama berhasil disimpan.')
    } catch { setError('Nama belum berhasil disimpan. Silakan coba lagi.') }
    finally { setSaving(false) }
  }

  if (loading) return <p role="status">Memuat profil…</p>
  return <div>
    {error && <p className="error" role="alert">{error}</p>}
    {!profile ? <button className="button" onClick={() => setAttempt(value => value + 1)}>Coba muat profil</button> : <>
      <div className="status">Peran: <strong>{schoolRoleLabels[profile.role] ?? 'Belum tersedia'}</strong>{isPending(profile.role) && <p>Administrator perlu menetapkan peran Anda sebelum layanan sekolah dapat digunakan.</p>}</div>
      <form onSubmit={save}>
        <label htmlFor="full-name">Nama lengkap</label>
        <input id="full-name" aria-describedby="full-name-help" autoComplete="name" required maxLength={120} value={name} disabled={saving} onChange={event => { setName(event.target.value); setMessage('') }} />
        <small id="full-name-help" className="account-field-help">Nama ini tampil di layanan sekolah. Maksimal 120 karakter.</small>
        <button className="button" disabled={saving} type="submit">{saving ? 'Menyimpan…' : 'Simpan nama'}</button>
        {message && <p role="status">{message}</p>}
      </form>
    </>}
  </div>
}
