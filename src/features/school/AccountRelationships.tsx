import { useEffect, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../../components/auth/auth-context'
import { supabase } from '../../lib/supabase'
import { isAdministrator } from '../../utils/permissions'
import { cariAkunSekolah, type LinkKind, type LinkPrefill } from './accounts-api'
import '../../styles/features/school/AccountRelationships.css'

const kinds = { teacher: 'Guru', student: 'Siswa', parent: 'Wali siswa' }
const kindRoleLabels = { teacher: 'guru', student: 'siswa', parent: 'wali siswa' }
const accountRoleLabels: Record<string, string> = { pending: 'belum aktif', administrator: 'administrator', principal: 'kepala sekolah', teacher: 'guru', student: 'siswa', parent: 'wali siswa' }
type Kind = LinkKind
type Relationship = {
  kind: Kind
  registryId: string
  registryName: string
  profileId: string
  accountName: string
  accountEmail: string
  accountRole: string
  active: boolean
  reason: string
}

const isKind = (value: unknown): value is Kind => typeof value === 'string' && Object.hasOwn(kinds, value)
function readPrefill(state: unknown): LinkPrefill | null {
  const value = state as Partial<LinkPrefill> | null
  return value && typeof value.email === 'string' && isKind(value.kind) ? { email: value.email, kind: value.kind } : null
}

export function AccountRelationships() {
  const { session } = useAuth()
  const prefill = readPrefill(useLocation().state)
  return session && <RelationshipForm key={session.user.id} userId={session.user.id} prefill={prefill} />
}

function RelationshipForm({ userId, prefill }: { userId: string; prefill: LinkPrefill | null }) {
  const [access, setAccess] = useState<'loading' | 'allowed' | 'denied' | 'error'>('loading')
  const [kind, setKind] = useState<Kind>(prefill?.kind ?? 'teacher')
  const [code, setCode] = useState('')
  const [email, setEmail] = useState(prefill?.email ?? '')
  const [reason, setReason] = useState('')
  const [active, setActive] = useState(true)
  const [pending, setPending] = useState<Relationship | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    const client = supabase
    if (!client) {
      setAccess('denied')
      return
    }
    let mounted = true
    const load = async () => {
      try {
        const result = await client.from('profiles').select('role').eq('id', userId).maybeSingle()
        if (mounted) setAccess(result.error ? 'error' : isAdministrator(result.data?.role ?? null) ? 'allowed' : 'denied')
      } catch {
        if (mounted) setAccess('error')
      }
    }
    void load()
    return () => { mounted = false }
  }, [userId])

  async function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || busy || access !== 'allowed') return
    setMessage('')
    setError('')
    const registryCode = code.trim().toUpperCase()
    const accountEmail = email.trim()
    const note = reason.trim()
    if (!/^[A-Z0-9_-]{1,30}$/.test(registryCode) || !/^[^\s@]+@[^\s@]+$/.test(accountEmail) || note.length < 5 || note.length > 300) {
      setError('Isi kode registri, email akun yang valid, dan alasan sepanjang 5–300 karakter.')
      return
    }
    setBusy(true)
    try {
      // Profil akun lain tidak terbaca lewat RLS; cari lewat RPC khusus admin.
      // Kecocokan peran tetap diputuskan server oleh set_account_relationship (23514).
      const account = await cariAkunSekolah(supabase, accountEmail)
      if (!account) {
        setError('Akun dengan email ini tidak ditemukan atau emailnya belum diverifikasi. Periksa ejaan email.')
        return
      }

      const { data, error: failure } = await supabase.from(kind === 'teacher' ? 'teachers' : 'students')
        .select('id,name,is_active').eq('code', registryCode).maybeSingle()
      if (failure) throw failure
      if (!data || (active && !data.is_active)) {
        setError('Kode registri tidak ditemukan atau catatannya sudah tidak aktif.')
        return
      }
      setPending({
        kind, registryId: data.id, registryName: data.name, active, reason: note,
        profileId: account.profile_id, accountName: account.full_name, accountEmail: account.email, accountRole: account.role,
      })
    } catch {
      setError('Data akun atau registri gagal dimuat. Silakan coba lagi.')
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!supabase || busy || !pending || access !== 'allowed') return
    setBusy(true)
    setError('')
    try {
      const { data, error: failure } = await supabase.rpc('set_account_relationship', {
        relationship_kind: pending.kind,
        registry_id: pending.registryId,
        profile_id: pending.profileId,
        active: pending.active,
        reason: pending.reason,
      })
      if (failure) {
        setError(failure.code === '23514' || failure.code === '23505'
          ? `Tautan ditolak: akun harus aktif sebagai ${kindRoleLabels[pending.kind]} dan data registri tidak boleh tertaut ke akun lain. Periksa kembali data verifikasi.`
          : 'Perubahan gagal disimpan. Silakan coba lagi.')
        return
      }
      setMessage(data ? 'Perubahan tersimpan dan tercatat.' : 'Tautan sudah sesuai. Tidak ada perubahan.')
      setPending(null)
      setEmail('')
      setReason('')
    } catch {
      setError('Hasil penyimpanan belum diketahui. Coba lagi untuk memastikan.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="workspace account-relationships">
    <h1>Tautan akun sekolah</h1>
    {access === 'loading' && <p role="status">Memeriksa izin…</p>}
    {access === 'error' && <p role="alert">Izin gagal dimuat. Silakan muat ulang halaman.</p>}
    {access === 'denied' && <p>Halaman ini tersedia untuk administrator sekolah.</p>}
    {access === 'allowed' && <>
      <p>Cocokkan identitas melalui prosedur sekolah sebelum mengaitkan akun guru, siswa, atau wali. Gunakan email yang dipakai pemilik akun untuk masuk.</p>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      <form className="announcement-editor" onSubmit={review}>
        <fieldset disabled={busy || Boolean(pending)}>
          <legend>Data tautan</legend>
          <label htmlFor="relationship-kind">Jenis tautan</label>
          <select id="relationship-kind" value={kind} onChange={event => setKind(event.target.value as Kind)}>
            {Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <label htmlFor="relationship-action">Tindakan</label>
          <select id="relationship-action" value={active ? 'link' : 'unlink'} onChange={event => setActive(event.target.value === 'link')}>
            <option value="link">Kaitkan akun</option>
            <option value="unlink">Cabut tautan</option>
          </select>
          <label htmlFor="relationship-code">Kode {kind === 'teacher' ? 'guru' : 'siswa'}</label>
          <input id="relationship-code" value={code} onChange={event => setCode(event.target.value)} required maxLength={30} />
          <label htmlFor="relationship-email">Email akun</label>
          <input id="relationship-email" type="email" autoComplete="off" value={email} onChange={event => setEmail(event.target.value)} required maxLength={254} />
          <label htmlFor="relationship-reason">Alasan verifikasi atau pencabutan</label>
          <textarea id="relationship-reason" value={reason} onChange={event => setReason(event.target.value)} required minLength={5} maxLength={300} />
          <button className="button" type="submit">{busy ? 'Memeriksa…' : 'Tinjau tautan'}</button>
        </fieldset>
      </form>
      {pending && <div className="confirm-panel" role="alertdialog" aria-labelledby="relationship-confirm">
        <h2 id="relationship-confirm">{pending.active ? 'Kaitkan akun ini?' : 'Cabut tautan ini?'}</h2>
        <dl className="relationship-summary">
          <dt>Data {kindRoleLabels[pending.kind]}</dt><dd>{pending.registryName}</dd>
          <dt>Nama akun</dt><dd>{pending.accountName || 'Nama belum diisi'}</dd>
          <dt>Email akun</dt><dd>{pending.accountEmail}</dd>
          <dt>Peran akun</dt><dd>{accountRoleLabels[pending.accountRole] ?? pending.accountRole}</dd>
        </dl>
        {pending.active && pending.accountRole !== pending.kind && <p className="help">Peran akun ini bukan {kindRoleLabels[pending.kind]}. Sistem akan menolak tautan; aktifkan akun dengan peran yang benar lebih dahulu.</p>}
        <button className="button" type="button" disabled={busy} onClick={() => void save()}>{busy ? 'Menyimpan…' : 'Ya, simpan'}</button>
        <button className="button secondary" type="button" disabled={busy} onClick={() => { setPending(null); setError('') }}>Kembali</button>
      </div>}
    </>}
  </section>
}
