import { Download } from 'lucide-react'
import { promptInstall, useInstallState } from './install-prompt'
import { INSTALL_STEPS, detectPlatform } from './platform'
import '../../styles/features/device/Device.css'

const InstallButton = () => <button type="button" className="button device-install" onClick={() => void promptInstall()}>
  <Download size={18} aria-hidden="true" /> Pasang aplikasi
</button>

const InstallSteps = () => <ol className="device-steps">{INSTALL_STEPS[detectPlatform(navigator)].map(step => <li key={step}>{step}</li>)}</ol>

/** Cara memasang aplikasi di perangkat yang sedang dipakai: satu tombol bila browser mendukung, langkah manual bila tidak. */
export function InstallGuide() {
  const { prompt, installed } = useInstallState()
  if (installed) return <p className="device-note">Aplikasi sudah terpasang di perangkat ini. Buka dari ikonnya di layar utama atau daftar aplikasi.</p>
  return prompt ? <InstallButton /> : <InstallSteps />
}

/** Bentuk ringkas untuk menu ponsel. Tidak tampil bila aplikasi sudah terpasang. */
export function InstallMenuItem() {
  const { prompt, installed } = useInstallState()
  if (installed) return null
  if (prompt) return <InstallButton />
  return <details className="nav-drawer-install" onToggle={event => event.currentTarget.scrollIntoView({ block: 'nearest' })}>
    <summary><Download className="nav-icon" size={20} strokeWidth={2.2} aria-hidden="true" />Pasang aplikasi</summary>
    <InstallSteps />
  </details>
}
