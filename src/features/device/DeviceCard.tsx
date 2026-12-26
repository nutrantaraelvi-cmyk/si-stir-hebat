import { MonitorSmartphone } from 'lucide-react'
import { DisplayOptions } from './DisplayOptions'
import { InstallGuide } from './InstallGuide'

/** Kartu "Perangkat ini" di halaman Akun. */
export function DeviceCard() {
  return <section className="account-card device-card" aria-labelledby="device-title">
    <div className="account-card-heading">
      <span className="account-card-icon" aria-hidden="true"><MonitorSmartphone /></span>
      <div>
        <h2 id="device-title">Perangkat ini</h2>
        <p>Pasang aplikasi di layar utama dan atur tampilannya.</p>
      </div>
    </div>
    <InstallGuide />
    <DisplayOptions />
  </section>
}
