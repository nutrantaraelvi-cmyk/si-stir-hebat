import { useState } from 'react'
import { Link, NavLink, useParams } from 'react-router-dom'
import { useOwnRole } from '../../components/auth/use-own-role'
import { EmptyState, ErrorNotice, LoadingState } from '../../components/ui/Feedback'
import { PageHeader } from '../../components/ui/PageHeader'
import { canManageSchoolSettings, canReadSchoolSettings } from '../../utils/permissions'
import { KkmPanel } from './KkmPanel'
import { ReferenceListPanel, documentTypeSource, statusSource } from './ReferenceListPanel'
import { RetentionPanel } from './RetentionPanel'
import '../../styles/features/school-settings/SchoolSettings.css'

const tabs = { kkm: 'KKM', 'status-absensi': 'Status absensi guru', 'jenis-dokumen': 'Jenis dokumen guru', 'masa-simpan': 'Masa simpan data' }
type Tab = keyof typeof tabs

export function SchoolSettings() {
  const { tab = 'kkm' } = useParams()
  const [attempt, setAttempt] = useState(0)
  const role = useOwnRole(attempt)
  if (role.state === 'loading') return <section className="workspace"><LoadingState /></section>
  if (role.state === 'error') return <section className="workspace"><ErrorNotice onRetry={() => setAttempt(value => value + 1)}>Peran akun belum dapat dimuat.</ErrorNotice></section>
  if (!canReadSchoolSettings(role.role)) return <section className="workspace settings-page">
    <PageHeader title="Pengaturan sekolah" />
    <EmptyState>Halaman ini untuk administrator dan kepala sekolah.</EmptyState>
  </section>
  if (!Object.hasOwn(tabs, tab)) return <section className="workspace settings-page">
    <PageHeader title="Pengaturan tidak ditemukan" />
    <Link to="/pengaturan-sekolah">Kembali ke pengaturan sekolah</Link>
  </section>
  const canManage = canManageSchoolSettings(role.role)
  return <section className="workspace settings-page">
    <PageHeader title="Pengaturan sekolah" description={canManage ? 'Aturan yang berlaku untuk seluruh sekolah.' : 'Aturan yang berlaku untuk seluruh sekolah. Perubahan dilakukan oleh administrator.'} />
    <nav className="settings-tabs" aria-label="Jenis pengaturan">
      {Object.entries(tabs).map(([key, label]) => <NavLink key={key} to={`/pengaturan-sekolah/${key}`} className={key === tab ? 'active' : undefined} aria-current={key === tab ? 'page' : undefined}>{label}</NavLink>)}
    </nav>
    <h2>{tabs[tab as Tab]}</h2>
    <SettingsPanel key={tab} tab={tab as Tab} canManage={canManage} />
  </section>
}

function SettingsPanel({ tab, canManage }: { tab: Tab; canManage: boolean }) {
  if (tab === 'kkm') return <KkmPanel canManage={canManage} />
  if (tab === 'masa-simpan') return <RetentionPanel canManage={canManage} />
  return <ReferenceListPanel source={tab === 'status-absensi' ? statusSource : documentTypeSource} canManage={canManage} />
}
