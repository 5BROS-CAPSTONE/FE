import { useLocation } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import AppLayout from '@/components/layout/AppLayout'
import { expertPaths } from '@/features/expert/paths'
import { technicianNotifications } from '@/features/fleet/technicianItems'
import { staffPaths } from '@/features/manager/paths'
import { operatorPaths } from '@/features/operator/paths'
import NotificationBell from '@/features/requests/components/NotificationBell'
import { useRequests } from '@/features/requests/requestsContext'
import { staffNotifications } from '@/features/requests/ticketRules'
import type { AppNotification } from '@/features/requests/types'
import { staffWeatherPath, weatherNote } from '@/features/weather/paths'
import { useNow } from '@/features/operator/useNow'
import { useFleet } from '@/store/fleetContext'
import { staffCounts } from './staffCounts'

const remoteNote =
  'Phiếu, cánh đồng, đội drone và pin lấy từ máy chủ. Lịch bay chưa nối; chính sách an toàn, rà soát DSS vẫn là dữ liệu mẫu.'

export default function StaffWorkspaceLayout() {
  const { session, can } = useAuth()
  const { data, userName, toast, remote } = useRequests()
  const fleet = useFleet()
  const { pathname } = useLocation()
  const now = useNow()
  const roles = session?.user.roles ?? []
  const manager = roles.includes('MANAGER')
  const expert = roles.includes('EXPERT')
  const technician = roles.includes('TECHNICIAN')
  const notifications = [
    ...staffNotifications(data, userName),
    ...(technician ? technicianNotifications(fleet.data, now, can) : []),
  ]
  const pathOf = (item: AppNotification) => {
    if (item.to) return item.to
    if (item.kind === 'override') return staffPaths.override(item.code)
    if (expert) return expertPaths.ticket(item.code)
    if (!manager) return item.log === undefined ? operatorPaths.flights : operatorPaths.flight(item.code, item.log)
    if (item.kind === 'field') return staffPaths.fieldTicket(item.code)
    return item.log === undefined ? staffPaths.missionTicket(item.code) : staffPaths.log(item.code, item.log)
  }
  return (
    <AppLayout
      portal="staff"
      toast={toast ?? fleet.toast}
      counts={staffCounts({ roles, data, me: userName, fleet: fleet.data, now, can })}
      headerActions={
        (manager || expert || technician || roles.includes('OPERATOR')) && (
          <NotificationBell notifications={notifications} pathOf={pathOf} />
        )
      }
      note={
        session?.mode === 'api' && pathname === staffWeatherPath
          ? weatherNote
          : session?.mode === 'api'
            ? remote
              ? remoteNote
              : 'Đội drone và pin lấy từ máy chủ. Phiếu, lịch bay và chính sách an toàn vẫn dùng dữ liệu mẫu.'
            : 'Phiếu, lịch bay, đội drone và chính sách an toàn là dữ liệu mẫu, chỉ lưu trên trình duyệt này.'
      }
    />
  )
}
