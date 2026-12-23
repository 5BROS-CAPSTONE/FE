import { useAuth } from '@/auth/authContext'
import AppLayout from '@/components/layout/AppLayout'
import { useRequests } from '@/features/requests/requestsContext'
import CustomerBottomNav from './CustomerBottomNav'
import NotificationBell from './NotificationBell'

export default function CustomerWorkspaceLayout() {
  const { session } = useAuth()
  const { toast } = useRequests()
  return (
    <AppLayout
      portal="customer"
      toast={toast}
      headerActions={<NotificationBell />}
      bottomNav={<CustomerBottomNav />}
      note={
        session?.mode === 'api'
          ? 'Cánh đồng và phiếu là dữ liệu mẫu, chỉ lưu trên trình duyệt này và chưa gửi tới đội vận hành.'
          : 'Cánh đồng và phiếu là dữ liệu mẫu, chỉ lưu trên trình duyệt này.'
      }
    />
  )
}
