import { useLocation } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import AppLayout from '@/components/layout/AppLayout'
import NotificationBell from '@/features/requests/components/NotificationBell'
import { requestPaths } from '@/features/requests/paths'
import { useRequests } from '@/features/requests/requestsContext'
import { ownNotifications } from '@/features/requests/ticketRules'
import { customerWeatherPath, weatherNote } from '@/features/weather/paths'
import CustomerBottomNav from './CustomerBottomNav'

export default function CustomerWorkspaceLayout() {
  const { session } = useAuth()
  const { pathname } = useLocation()
  const { data, customerId, toast } = useRequests()
  return (
    <AppLayout
      portal="customer"
      toast={toast}
      headerActions={
        <NotificationBell
          notifications={ownNotifications(data, customerId)}
          pathOf={(item) =>
            item.kind === 'field' ? requestPaths.fieldTicket(item.code) : requestPaths.missionTicket(item.code)
          }
        />
      }
      bottomNav={<CustomerBottomNav />}
      note={
        session?.mode === 'api'
          ? pathname === customerWeatherPath
            ? weatherNote
            : 'Cánh đồng và phiếu là dữ liệu mẫu, chỉ lưu trên trình duyệt này và chưa gửi tới đội vận hành.'
          : 'Cánh đồng và phiếu là dữ liệu mẫu, chỉ lưu trên trình duyệt này.'
      }
    />
  )
}
