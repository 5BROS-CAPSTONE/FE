import { accountActionCodes, operationEntityTypes } from '@/portals/admin/auditApi'
import ActivityLog, { type QuickFilter } from './ActivityLogView'

const quick: QuickFilter[] = [
  { label: 'Tất cả' },
  { label: 'Phiếu', entityType: 'TICKET' },
  { label: 'Cánh đồng', entityType: 'FIELD' },
  { label: 'Drone', entityType: 'DRONE' },
  { label: 'Pin', entityType: 'BATTERY' },
  { label: 'Lượt bay', entityType: 'FLIGHT_RECORD' },
]
const hiddenActions = [...accountActionCodes, 'MARK_READ']

/** Nhật ký cho Manager: máy chủ chỉ trả phần nghiệp vụ, không có đăng nhập và tài khoản. */
export default function ActivityLogPage() {
  return (
    <ActivityLog
      subtitle="Ai đã làm gì, lúc nào trên phiếu, cánh đồng, drone và pin."
      quick={quick}
      entityTypes={operationEntityTypes}
      hiddenActions={hiddenActions}
      searchHint="Tên người làm, mã phiếu, cánh đồng, serial…"
      demoNotice="Chế độ demo không có máy chủ ghi nhật ký. Đăng nhập tài khoản thật để xem."
      emptyText="Khi có người thao tác trên phiếu, cánh đồng, drone hoặc pin thì sẽ hiện ở đây."
    />
  )
}
