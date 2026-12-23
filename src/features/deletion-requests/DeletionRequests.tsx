import { useAuth } from '../../components/auth/auth-context'
import { useOwnRole } from '../../components/auth/use-own-role'
import { EmptyState, ErrorNotice, LoadingState } from '../../components/ui/Feedback'
import { PageHeader } from '../../components/ui/PageHeader'
import { canCreateDeletionRequests, canDecideDeletionRequests } from '../../utils/permissions'
import { AdminDeletionRequests } from './AdminDeletionRequests'
import { PrincipalDeletionDecisions } from './PrincipalDeletionDecisions'
import '../../styles/features/deletion-requests/DeletionRequests.css'

export function DeletionRequests() {
  const { session } = useAuth()
  const role = useOwnRole()
  if (!session) return null
  if (role.state === 'loading') return <section className="workspace"><LoadingState /></section>
  if (role.state === 'error') return <section className="workspace"><ErrorNotice>Peran akun belum dapat dimuat.</ErrorNotice></section>
  if (canDecideDeletionRequests(role.role)) return <PrincipalDeletionDecisions />
  if (canCreateDeletionRequests(role.role)) return <AdminDeletionRequests />
  return <section className="workspace deletion-page">
    <PageHeader title="Permintaan penghapusan data" />
    <EmptyState>Halaman ini untuk administrator yang mencatat permintaan dan kepala sekolah yang memutuskannya.</EmptyState>
  </section>
}
