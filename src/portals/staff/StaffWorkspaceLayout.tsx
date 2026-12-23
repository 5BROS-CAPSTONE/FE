import { useAuth } from '@/auth/authContext'
import AppLayout from '@/components/layout/AppLayout'
import { staffPaths } from '@/features/manager/paths'
import NotificationBell from '@/features/requests/components/NotificationBell'
import { useRequests } from '@/features/requests/requestsContext'
import { staffNotifications } from '@/features/requests/ticketRules'
import { useFleet } from '@/store/fleetContext'

export default function StaffWorkspaceLayout() {
  const { session } = useAuth()
  const { data, userName, toast } = useRequests()
  const fleet = useFleet()
  return (
    <AppLayout
      portal="staff"
      toast={toast ?? fleet.toast}
      headerActions={
        session?.user.roles.includes('MANAGER') && (
          <NotificationBell
            notifications={staffNotifications(data, userName)}
            pathOf={(item) =>
              item.kind === 'field'
                ? staffPaths.fieldTicket(item.code)
                : item.log === undefined
                  ? staffPaths.missionTicket(item.code)
                  : staffPaths.log(item.code, item.log)
            }
          />
        )
      }
      note="Phiếu, cánh đồng, lịch bay và trạm là dữ liệu mẫu, chỉ lưu trên trình duyệt này."
    />
  )
}
