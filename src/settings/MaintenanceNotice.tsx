import Notice from '@/components/ui/Notice'
import { usePublicSettings } from './publicSettings'

/** Thông báo bảo trì Admin đang bật. Chỉ để báo tin, không khóa chức năng nào. */
export default function MaintenanceNotice() {
  const { maintenanceMessage } = usePublicSettings().settings
  if (!maintenanceMessage) return null
  return (
    <div role="status">
      <Notice tone="warning" title="Bảo trì hệ thống">
        {maintenanceMessage}
      </Notice>
    </div>
  )
}
