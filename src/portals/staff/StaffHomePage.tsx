import { useAuth } from '@/auth/authContext'
import { roleLabels } from '@/auth/model'
import { navigationFor } from '@/app/navigation'
import WorkspaceLinks from '@/components/layout/WorkspaceLinks'
import { PageIntro } from '@/features/operations/OperationUi'
import TicketGate from '@/features/requests/components/TicketGate'
import ManagerHomePage from '@/features/manager/pages/ManagerHomePage'
import ExpertHomePage from '@/features/expert/pages/ExpertHomePage'
import OperatorHomePage from '@/features/operator/pages/OperatorHomePage'
import TechnicianHomePage from '@/features/fleet/pages/TechnicianHomePage'
import Icon from '@/components/ui/Icon'
import RecentActivity from './RecentActivity'
export default function StaffHomePage() {
  const { session, can } = useAuth()
  if (session?.user.roles.includes('MANAGER'))
    return (
      <TicketGate>
        <ManagerHomePage
          activity={session.mode === 'api' && can('audit:read-operations') ? <RecentActivity /> : undefined}
        />
      </TicketGate>
    )
  if (session?.user.roles.includes('OPERATOR')) return <OperatorHomePage />
  if (session?.user.roles.includes('EXPERT'))
    return (
      <TicketGate>
        <ExpertHomePage />
      </TicketGate>
    )
  if (session?.user.roles.includes('TECHNICIAN')) return <TechnicianHomePage />
  return (
    <>
      <section className="workspace-welcome">
        <p className="site-eyebrow">
          <span className="status-dot" />
          OPERATIONS WORKSPACE
        </p>
        <h1>Xin chào, {session?.user.fullName}.</h1>
        <p>Một khởi đầu sẵn sàng. Một ngày vận hành hiệu quả.</p>
        <span className="role-badge">{session?.user.roles.map((role) => roleLabels[role] ?? role).join(' · ')}</span>
        <div className="workspace-welcome-icon">
          <Icon name="flight" size={45} />
        </div>
      </section>
      <PageIntro
        title="Không gian làm việc"
        description="Các công cụ được sắp xếp theo vai trò và quyền truy cập của bạn."
      />
      <WorkspaceLinks items={navigationFor('staff', session)} />
    </>
  )
}
