import { Link } from 'react-router-dom'
import { ArrowUpRight, Bell, CalendarDays, CalendarHeart, ClipboardCheck, ClipboardList, Eye, FileText, KeyRound, Megaphone, NotebookPen, School, ScrollText, Settings, Sparkles, Trash2, UserCheck, UserRound } from 'lucide-react'
import { canReadAnnouncements } from '../../lib/announcements'
import { canDecideDeletionRequests, canReadAbsenceReports, canReadAttendance, canReadAuditLog, canReadHabits, canReadJournals, canReadNotifications, canReadSchedules, canReadSchoolDocuments, canReadSupervision, canReadTeacherAttendance, canReadTeachingModules, canReadSchoolCalendar, canReadSchoolSettings } from '../../utils/permissions'
import { canReadMasterData } from '../../features/school/master'
import { type ServiceLink, PortalServiceGroups, type PortalServiceGroup } from './services'
import { PersonalizedShortcuts } from './PersonalizedShortcuts'
import '../../styles/app/dashboard/PrincipalWorkspace.css'

export function PrincipalWorkspace() {
  const oversight: ServiceLink[] = [
    ...(canReadSupervision('principal') ? [{ to: '/supervisi', icon: Eye, title: 'Supervisi akademik', detail: 'Susun jadwal, lakukan observasi, dan pantau tindak lanjut.' }] : []),
    ...(canReadTeachingModules('principal') ? [{ to: '/modul-ajar', icon: FileText, title: 'Peninjauan modul ajar', detail: 'Tinjau modul yang diajukan guru dan berikan keputusan.' }] : []),
    ...(canReadSchoolDocuments('principal') ? [{ to: '/dokumen', icon: ClipboardCheck, title: 'Dokumen sekolah', detail: 'Periksa dan tindak lanjuti dokumen yang menunggu peninjauan.' }] : []),
    ...(canDecideDeletionRequests('principal') ? [{ to: '/penghapusan-data', icon: Trash2, title: 'Penghapusan data', detail: 'Putuskan permintaan penghapusan data yang dicatat admin.' }] : []),
  ]
  const monitoring: ServiceLink[] = [
    ...(canReadAttendance('principal') ? [{ to: '/absensi', icon: UserCheck, title: 'Kehadiran siswa', detail: 'Pantau catatan absensi kelas yang tersedia.' }] : []),
    ...(canReadTeacherAttendance('principal') ? [{ to: '/absensi-guru', icon: ClipboardCheck, title: 'Kehadiran guru', detail: 'Pantau presensi dan tinjau usulan koreksi.' }] : []),
    ...(canReadSchedules('principal') ? [{ to: '/jadwal', icon: CalendarDays, title: 'Jadwal pelajaran', detail: 'Tinjau jadwal sekolah dan usulan perubahan.' }] : []),
    ...(canReadAbsenceReports('principal') ? [{ to: '/laporan-ketidakhadiran', icon: ClipboardList, title: 'Laporan ketidakhadiran', detail: 'Pantau laporan wali; verifikasi dilakukan oleh guru kelas.' }] : []),
    ...(canReadJournals('principal') ? [{ to: '/jurnal', icon: NotebookPen, title: 'Jurnal mengajar', detail: 'Baca catatan pembelajaran yang ditulis guru.' }] : []),
    ...(canReadHabits('principal') ? [{ to: '/kebiasaan', icon: Sparkles, title: '7 Kebiasaan', detail: 'Pantau rekap kebiasaan murid tanpa peringkat.' }] : []),
    ...(canReadMasterData('school_settings', 'principal') ? [{ to: '/sekolah', icon: School, title: 'Data sekolah', detail: 'Lihat tahun ajaran, kelas, guru, dan murid.' }] : []),
    ...(canReadSchoolSettings('principal') ? [{ to: '/pengaturan-sekolah', icon: Settings, title: 'Pengaturan sekolah', detail: 'Lihat KKM, daftar pilihan, dan masa simpan data.' }] : []),
    ...(canReadAuditLog('principal') ? [{ to: '/audit', icon: ScrollText, title: 'Audit log', detail: 'Periksa jejak perubahan, termasuk tindakan admin.' }] : []),
  ]
  const updates: ServiceLink[] = [
    ...(canReadAnnouncements('principal') ? [{ to: '/pengumuman', icon: Megaphone, title: 'Pengumuman sekolah', detail: 'Kelola dan sampaikan informasi sekolah.' }] : []),
    ...(canReadSchoolCalendar('principal') ? [{ to: '/kalender', icon: CalendarHeart, title: 'Kalender sekolah', detail: 'Lihat hari besar, libur, dan kegiatan.' }] : []),
    ...(canReadNotifications('principal') ? [{ to: '/notifikasi', icon: Bell, title: 'Notifikasi', detail: 'Periksa pembaruan layanan sekolah.' }] : []),
  ]
  const account: ServiceLink[] = [
    { to: '/akun', icon: UserRound, title: 'Profil saya', detail: 'Periksa identitas dan peran akun.' },
    { to: '/kata-sandi', icon: KeyRound, title: 'Keamanan akun', detail: 'Perbarui kata sandi akun sekolah.' },
  ]
  const groups: PortalServiceGroup[] = [
    { id: 'principal-leadership-title', number: '01', title: 'Kepemimpinan pembelajaran', detail: 'Lakukan supervisi dan tinjau perangkat pendidik.', services: oversight },
    { id: 'principal-monitoring-title', number: '02', title: 'Pemantauan sekolah', detail: 'Pantau kehadiran, jadwal, dan laporan yang tersedia.', services: monitoring },
    { id: 'principal-updates-title', number: '03', title: 'Informasi sekolah', detail: 'Sampaikan kabar dan ikuti pembaruan layanan.', services: updates },
    { id: 'principal-account-title', number: '04', title: 'Akun', detail: 'Atur profil dan keamanan akun.', services: account },
  ]
  return <div className="portal-workspace portal-workspace--principal">
    <section className="portal-welcome portal-welcome--principal" data-reveal aria-labelledby="principal-welcome-title">
      <div className="portal-welcome-copy"><h2 id="principal-welcome-title">Pantau supervisi dan tindak lanjutnya</h2><p>Ringkasan supervisi dan layanan sekolah membantu Bapak/Ibu menetapkan langkah berikutnya.</p><div className="portal-welcome-actions">
        {canReadSupervision('principal') && <Link className="portal-primary-action" to="/supervisi"><Eye size={18} aria-hidden="true"/> Buka supervisi</Link>}
        {canReadTeachingModules('principal') && <Link className="portal-secondary-action" to="/modul-ajar">Tinjau modul ajar <ArrowUpRight size={16} aria-hidden="true"/></Link>}
      </div></div>
    </section>
    <PersonalizedShortcuts services={groups.flatMap(group => group.services)} defaults={['/supervisi', '/modul-ajar', '/absensi-guru', '/dokumen']}/>
    <PortalServiceGroups groups={groups} audience="principal"/>
  </div>
}
