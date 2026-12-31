import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/ui/PageHeader'
import { EmptyState, ErrorNotice, LoadingState } from '../../components/ui/Feedback'
import { supabase } from '../../lib/supabase'
import { aktifkanAkun, batalkanVerifikasi, daftarAkunMenunggu, PENDING_ACCOUNTS_LIMIT, roleLabels, verifikasiIdentitas, type AssignableRole, type LinkPrefill, type PendingAccount } from './accounts-api'
import '../../styles/features/school/SchoolAccounts.css'
import { formatSchoolDate } from '../../utils/date'

const roleOptions = Object.entries(roleLabels) as [AssignableRole, string][]
const identityChecks: Record<AssignableRole, string[]> = {
  student: ['Nama sama dengan data murid di sekolah.', 'Pemilik akun benar murid tersebut (ditanyakan langsung atau lewat wali kelas).'],
  parent: ['Nama sama dengan data orang tua/wali murid di sekolah.', 'Pemilik akun benar orang tua/wali murid (dikonfirmasi lewat telepon, tatap muka, atau wali kelas).'],
  teacher: ['Nama sama dengan data guru di sekolah.', 'Pemilik akun benar guru tersebut (dikonfirmasi langsung).'],
  principal: ['Nama sama dengan data kepala sekolah.', 'Pemilik akun benar kepala sekolah (dikonfirmasi langsung).'],
}
const linkTargets: Partial<Record<AssignableRole, string>> = { teacher: 'Tautkan ke data guru', student: 'Tautkan ke data murid', parent: 'Tautkan ke data anak' }
const dateLabel = (value: string) => formatSchoolDate(value, {})

function AccountReview({ account, busy, onVerify, onReset, onActivate, onClose }: {
  account: PendingAccount
  busy: boolean
  onVerify: (role: AssignableRole) => void
  onReset: () => void
  onActivate: (role: AssignableRole) => void
  onClose: () => void
}) {
  const [role, setRole] = useState<AssignableRole | ''>(account.verified_role ?? account.requested_role ?? '')
  const [checked, setChecked] = useState<boolean[]>([])
  const [activationChecked, setActivationChecked] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => { headingRef.current?.focus() }, [account.profile_id, account.verified_role])
  const verified = account.verified_role
  const checks = role ? identityChecks[role] : []
  const allChecked = checks.length > 0 && checks.every((_, index) => checked[index])

  return <section className="confirm-panel account-review" aria-labelledby="account-review-title">
    <h2 id="account-review-title" ref={headingRef} tabIndex={-1}>Verifikasi {account.full_name || account.email}</h2>
    <p>Email: <strong>{account.email}</strong><br />Mendaftar sebagai: <strong>{account.requested_role ? roleLabels[account.requested_role] : 'Tidak disebutkan'}</strong><br />Terdaftar: <strong>{dateLabel(account.created_at)}</strong></p>
    <ol className="account-steps">
      <li aria-current={!verified ? 'step' : undefined} className={verified ? 'done' : 'active'}>Langkah 1: Cocokkan identitas</li>
      <li aria-current={verified ? 'step' : undefined} className={verified ? 'active' : ''}>Langkah 2: Aktifkan akun</li>
    </ol>
    {!verified ? <>
      <label htmlFor="review-role">Peran yang dicocokkan</label>
      <select id="review-role" value={role} disabled={busy} onChange={event => { setRole(event.target.value as AssignableRole | ''); setChecked([]) }}>
        <option value="">Pilih peran</option>{roleOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      {account.requested_role && role && role !== account.requested_role && <p className="help">Peran ini berbeda dari yang dipilih pendaftar. Pastikan sudah dikonfirmasi dengan pemilik akun.</p>}
      {checks.length > 0 && <fieldset><legend>Periksa identitas</legend>{checks.map((text, index) => <label key={text}><input type="checkbox" checked={Boolean(checked[index])} disabled={busy} onChange={event => setChecked(current => { const next = [...current]; next[index] = event.target.checked; return next })} /> {text}</label>)}</fieldset>}
      <div className="actions"><button className="button" type="button" disabled={!role || !allChecked || busy} onClick={() => role && onVerify(role)}>Identitas cocok, lanjut ke langkah 2</button><button className="button secondary" type="button" disabled={busy} onClick={onClose}>Tutup</button></div>
    </> : <>
      <p className="status">Identitas sudah dicocokkan sebagai <strong>{roleLabels[verified]}</strong>{account.verified_at ? ` pada ${dateLabel(account.verified_at)}` : ''}.</p>
      <label><input type="checkbox" checked={activationChecked} disabled={busy} onChange={event => setActivationChecked(event.target.checked)} /> Saya yakin mengaktifkan akun ini sebagai {roleLabels[verified]}. Pemilik akun akan langsung dapat memakai layanan {roleLabels[verified]}.</label>
      <div className="actions"><button className="button" type="button" disabled={!activationChecked || busy} onClick={() => onActivate(verified)}>Aktifkan akun</button><button className="button secondary" type="button" disabled={busy} onClick={onReset}>Batalkan verifikasi</button><button className="button secondary" type="button" disabled={busy} onClick={onClose}>Tutup</button></div>
    </>}
  </section>
}

export function SchoolAccounts() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [accounts, setAccounts] = useState<PendingAccount[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [activated, setActivated] = useState<LinkPrefill | null>(null)
  const selectedId = searchParams.get('akun')
  const selected = accounts.find(account => account.profile_id === selectedId) ?? null
  const visibleAccounts = accounts.filter(account => `${account.full_name} ${account.email}`.toLocaleLowerCase('id-ID').includes(query.trim().toLocaleLowerCase('id-ID')))

  const select = useCallback((id: string | null) => setSearchParams(current => {
    const next = new URLSearchParams(current)
    if (id) next.set('akun', id); else next.delete('akun')
    return next
  }, { replace: true }), [setSearchParams])

  useEffect(() => {
    const client = supabase
    if (!client) {
      setError('Fitur ini memerlukan koneksi Supabase yang dikonfigurasi.')
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    setError('')
    daftarAkunMenunggu(client)
      .then(page => { if (active) { setAccounts(page.accounts); setHasMore(page.hasMore) } })
      .catch(() => { if (active) { setError('Daftar akun menunggu gagal dimuat. Pastikan migration terbaru sudah diterapkan dan akun Anda administrator.'); setAccounts([]); setHasMore(false) } })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [attempt])

  async function run(action: () => Promise<void>, success: string, failure: string, close = false, next: LinkPrefill | null = null) {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    setActivated(null)
    try {
      await action()
      setMessage(success)
      setActivated(next)
      if (close) select(null)
      setAttempt(value => value + 1)
    } catch {
      setError(failure)
    } finally {
      setBusy(false)
    }
  }

  const client = supabase
  return <section className="board workspace">
    <PageHeader title="Akun sekolah" description="Verifikasi pendaftar dalam dua langkah sebelum layanan dibuka." />
    <p className="status">Langkah 1: cocokkan identitas pendaftar dengan data sekolah. Langkah 2: aktifkan akun dengan peran yang sudah dicocokkan. Akun tidak dapat memakai layanan sebelum kedua langkah selesai.</p>
    <div className="actions"><label htmlFor="account-search">Cari nama atau email</label><input id="account-search" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Nama atau email" /><button type="button" className="refresh-button" disabled={loading || busy} onClick={() => setAttempt(value => value + 1)}>Muat ulang daftar</button></div>
    {message && <p className="status" role="status">{message}</p>}
    {activated && <p className="actions account-link-next">Langkah berikutnya: tautkan akun ini ke data sekolah agar layanannya terbuka. <Link className="button" to="/tautan-akun" state={activated}>{linkTargets[activated.kind]}</Link></p>}
    {error && <ErrorNotice onRetry={() => setAttempt(value => value + 1)}>{error}</ErrorNotice>}
    {hasMore && <p className="help" role="status">Menampilkan {PENDING_ACCOUNTS_LIMIT} akun terlama. Masih ada pendaftar lain yang belum tampil dan belum ikut dicari. Selesaikan verifikasi akun di daftar ini, lalu muat ulang daftar.</p>}
    {loading && !accounts.length ? <LoadingState/> : !accounts.length ? (!error && <EmptyState>Belum ada akun terverifikasi yang menunggu penetapan peran. Jika akun belum muncul, minta pemiliknya membuka email verifikasi, lalu muat ulang daftar.</EmptyState>) : !visibleAccounts.length ? <EmptyState>{hasMore ? `Tidak ada akun yang cocok di ${PENDING_ACCOUNTS_LIMIT} akun terlama. Akun yang dicari mungkin belum tampil; selesaikan akun di daftar ini lalu muat ulang.` : 'Tidak ada akun yang cocok. Periksa kata pencarian atau hapus pencarian.'}</EmptyState> : <>
      <p className="help">Peran Administrator tidak dapat diberikan dari halaman ini.</p>
      <div className="table-scroll" role="region" aria-label="Daftar akun menunggu" tabIndex={0}>
        <table><caption>Akun menunggu verifikasi sekolah</caption><thead><tr><th scope="col">Nama</th><th scope="col">Email terverifikasi</th><th scope="col">Terdaftar</th><th scope="col">Mendaftar sebagai</th><th scope="col">Status</th><th scope="col">Tindakan</th></tr></thead>
          <tbody>{visibleAccounts.map(account => <tr key={account.profile_id}>
            <td>{account.full_name || 'Nama belum diisi'}</td><td>{account.email}</td><td>{dateLabel(account.created_at)}</td>
            <td>{account.requested_role ? roleLabels[account.requested_role] : 'Tidak disebutkan'}</td>
            <td>{account.verified_role ? <span className="badge published">Identitas cocok: {roleLabels[account.verified_role]}</span> : <span className="badge">Menunggu langkah 1</span>}</td>
            <td><button className="button" type="button" disabled={busy} aria-label={`${account.verified_role ? 'Aktifkan' : 'Verifikasi'} ${account.email}`} onClick={() => select(account.profile_id)}>{account.verified_role ? 'Lanjut langkah 2' : 'Verifikasi'}</button></td>
          </tr>)}</tbody>
        </table>
      </div>
    </>}
    {selected && client && <AccountReview key={`${selected.profile_id}:${selected.verified_role ?? ''}`} account={selected} busy={busy}
      onClose={() => select(null)}
      onVerify={role => void run(() => verifikasiIdentitas(client, selected.profile_id, role), `Langkah 1 selesai: identitas ${selected.email} cocok sebagai ${roleLabels[role]}. Lanjutkan ke langkah 2.`, 'Verifikasi identitas belum tersimpan. Akun mungkin sudah ditangani admin lain; muat ulang daftar.')}
      onReset={() => void run(() => batalkanVerifikasi(client, selected.profile_id), `Verifikasi ${selected.email} dibatalkan. Ulangi langkah 1.`, 'Verifikasi belum dapat dibatalkan. Silakan coba lagi.')}
      onActivate={role => void run(() => aktifkanAkun(client, selected.profile_id, role), `Akun ${selected.email} aktif sebagai ${roleLabels[role]}. Pemilik akun mendapat notifikasi.`, 'Akun belum dapat diaktifkan. Akun mungkin sudah ditangani admin lain; muat ulang daftar.', true, role === 'principal' ? null : { email: selected.email, kind: role })} />}
  </section>
}
