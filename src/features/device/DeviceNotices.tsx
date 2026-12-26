import { useEffect, useState } from 'react'
import { RefreshCw, WifiOff } from 'lucide-react'
import { useApplyDisplayPreferences } from './display-preferences'
import { reloadToLatest, savePagesForOffline } from './service-worker'
import { useNewVersion } from './use-new-version'
import { useOnline } from './use-online'
import '../../styles/features/device/Device.css'

// Cukup lama agar tidak berebut jaringan dengan data halaman pertama.
const SAVE_PAGES_AFTER_MS = 15_000

/** Pemberitahuan koneksi putus dan versi baru, menempel di atas isi halaman. */
export function DeviceNotices({ signedIn }: { signedIn: boolean }) {
  const online = useOnline()
  const { available, postpone } = useNewVersion()
  const [reloading, setReloading] = useState(false)
  const [unfinished, setUnfinished] = useState(false)
  useApplyDisplayPreferences()

  useEffect(() => {
    if (!signedIn || !online) return
    const timer = window.setTimeout(savePagesForOffline, SAVE_PAGES_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [signedIn, online])

  async function reload() {
    setReloading(true)
    setUnfinished(false)
    if (await reloadToLatest()) return
    setReloading(false)
    setUnfinished(true)
  }

  if (!online) return <div className="device-notice" role="alert">
    <WifiOff size={20} aria-hidden="true" />
    <p><strong>Perangkat sedang offline.</strong> {signedIn ? 'Menu dan data terbaru muncul lagi setelah tersambung.' : 'Sambungkan internet untuk masuk.'}</p>
  </div>
  if (!available) return null
  return <div className="device-notice" role="status">
    <RefreshCw size={20} aria-hidden="true" />
    {unfinished
      ? <p><strong>Versi baru belum selesai diunduh.</strong> Periksa internet, lalu coba lagi.</p>
      : <p><strong>Versi baru sudah tersedia.</strong> Simpan pekerjaan Anda, lalu muat ulang.</p>}
    <div className="device-notice-actions">
      <button type="button" className="button" disabled={reloading} onClick={() => void reload()}>{reloading ? 'Memuat…' : 'Muat ulang'}</button>
      <button type="button" className="text-button" disabled={reloading} onClick={postpone}>Nanti</button>
    </div>
  </div>
}
