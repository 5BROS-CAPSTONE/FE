import { useAuth } from '@/auth/authContext'
import AppLayout from '@/components/layout/AppLayout'
import { staffPaths } from '@/features/manager/paths'
import { operatorPaths } from '@/features/operator/paths'
import NotificationBell from '@/features/requests/components/NotificationBell'
import { useRequests } from '@/features/requests/requestsContext'
import { staffNotifications } from '@/features/requests/ticketRules'
import type { AppNotification } from '@/features/requests/types'
import { useFleet } from '@/store/fleetContext'

export default function StaffWorkspaceLayout() {
  const { session } = useAuth()
  const { data, userName, toast } = useRequests()
  const fleet = useFleet()
  const roles = session?.user.roles ?? []
  const manager = roles.includes('MANAGER')
  const pathOf = (item: AppNotification) => {
    if (!manager) return item.log === undefined ? operatorPaths.flights : operatorPaths.flight(item.code, item.log)
    if (item.kind === 'field') return staffPaths.fieldTicket(item.code)
    return item.log === undefined ? staffPaths.missionTicket(item.code) : staffPaths.log(item.code, item.log)
  }
  return (
    <AppLayout
      portal="staff"
      toast={toast ?? fleet.toast}
      headerActions={
        (manager || roles.includes('OPERATOR')) && (
          <NotificationBell notifications={staffNotifications(data, userName)} pathOf={pathOf} />
        )
      }
      note="Phiếu, lịch bay, trạm, drone và pin là dữ liệu mẫu, chỉ lưu trên trình duyệt này."
    />
  )
}
