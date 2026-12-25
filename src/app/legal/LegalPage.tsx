import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { SCHOOL } from '../../config/school'
import { PRIVACY_CONSENT_VERSION } from '../../lib/legal'
import { formatSchoolDate } from '../../utils/date'
import '../../styles/app/Legal.css'

type LegalPageProps = {
  id: string
  title: string
  related: { to: string; label: string }
  children: ReactNode
}

/** Kerangka bersama Kebijakan Privasi dan Syarat Penggunaan. */
export function LegalPage({ id, title, related, children }: LegalPageProps) {
  // Halaman ini biasanya dibuka dari footer, saat posisi gulir ada di dasar halaman.
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [])

  return <article className="legal-page" aria-labelledby={id}>
    <p className="legal-kicker">{SCHOOL.appName} · {SCHOOL.name}</p>
    <h1 id={id}>{title}</h1>
    <p className="legal-version">Versi {formatSchoolDate(PRIVACY_CONSENT_VERSION)}</p>
    {children}
    <nav className="legal-links" aria-label="Halaman terkait">
      <Link to={related.to}>{related.label}</Link>
      <Link to="/">Kembali ke beranda</Link>
    </nav>
  </article>
}
