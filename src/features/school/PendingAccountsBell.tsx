import { Bell } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { daftarAkunMenunggu, roleLabels, type PendingAccount } from './accounts-api'
import '../../styles/features/school/PendingAccountsBell.css'

// Tombol notifikasi administrator: pendaftar yang menunggu verifikasi dua langkah.
export function PendingAccountsBell() {
  const location = useLocation()
  const [accounts, setAccounts] = useState<PendingAccount[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    const load = () => daftarAkunMenunggu(client).then(page => { if (active) { setAccounts(page.accounts); setHasMore(page.hasMore) } }, () => { if (active) { setAccounts(null); setHasMore(false) } })
    void load()
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load() }, 60_000)
    return () => { active = false; window.clearInterval(timer) }
  }, [location.pathname, location.search])

  useEffect(() => { setOpen(false) }, [location.key])

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false) }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey) }
  }, [open])

  const count = accounts?.length ?? 0
  const label = hasMore ? `Notifikasi pendaftar: ${count} akun atau lebih menunggu verifikasi` : count ? `Notifikasi pendaftar: ${count} akun menunggu verifikasi` : 'Notifikasi pendaftar: tidak ada akun menunggu'
  return <div className="account-bell" ref={rootRef}>
    <button type="button" className="account-bell-button" aria-label={label} aria-expanded={open} aria-controls={open ? 'account-bell-panel' : undefined} onClick={() => setOpen(value => !value)}>
      <Bell aria-hidden="true" size={22} />
      {count > 0 && <span className="account-bell-count" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
    </button>
    {open && <div className="account-bell-panel" id="account-bell-panel" role="region" aria-label="Pendaftar menunggu verifikasi">
      <h2>Pendaftar baru</h2>
      {accounts === null ? <p>Daftar pendaftar belum dapat dimuat.</p> : !count ? <p>Tidak ada akun yang menunggu verifikasi.</p> : <ul>
        {accounts.slice(0, 5).map(account => <li key={account.profile_id}>
          <Link to={`/akun-sekolah?akun=${encodeURIComponent(account.profile_id)}`}>
            <strong>{account.full_name || account.email}</strong>
            <span>{account.requested_role ? `Mendaftar sebagai ${roleLabels[account.requested_role]}` : 'Peran belum disebutkan'} · {account.verified_role ? 'Siap langkah 2' : 'Menunggu langkah 1'}</span>
          </Link>
        </li>)}
      </ul>}
      <Link className="account-bell-all" to="/akun-sekolah">Buka verifikasi akun</Link>
    </div>}
  </div>
}
