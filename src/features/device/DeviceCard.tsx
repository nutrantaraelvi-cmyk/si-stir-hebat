import { MonitorSmartphone } from 'lucide-react'
import { InstallGuide } from './InstallGuide'

/** Kartu "Perangkat ini" di halaman Akun. */
export function DeviceCard() {
  return <section className="account-card device-card" aria-labelledby="device-title">
    <div className="account-card-heading">
      <span className="account-card-icon" aria-hidden="true"><MonitorSmartphone /></span>
      <div>
        <h2 id="device-title">Perangkat ini</h2>
        <p>Pasang aplikasi agar terbuka satu layar penuh dari ikonnya, tanpa mengetik alamat.</p>
      </div>
    </div>
    <InstallGuide />
  </section>
}
