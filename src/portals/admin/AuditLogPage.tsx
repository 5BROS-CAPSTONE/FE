import { useEffect, useState } from 'react'
import { useAuth } from '@/auth/authContext'
import ActivityLog, { type QuickFilter } from '@/portals/staff/ActivityLogView'
import { listAllAccounts } from './accountsApi'
import { auditEntityLabels } from './auditApi'

const quick: QuickFilter[] = [
  { label: 'Tất cả' },
  { label: 'Đăng nhập', actionCode: 'LOGIN' },
  { label: 'Đăng nhập thất bại', actionCode: 'LOGIN_FAILED' },
  { label: 'Bị chặn quyền', actionCode: 'ACCESS_DENIED' },
  { label: 'Tài khoản', entityType: 'USER_ACCOUNT' },
  { label: 'Quyền của vai trò', entityType: 'ROLE' },
  { label: 'Cấu hình hệ thống', entityType: 'SYSTEM_SETTING' },
  { label: 'Phiếu', entityType: 'TICKET' },
  { label: 'Cánh đồng', entityType: 'FIELD' },
  { label: 'Drone', entityType: 'DRONE' },
  { label: 'Pin', entityType: 'BATTERY' },
  { label: 'Lượt bay', entityType: 'FLIGHT_RECORD' },
]
const entityTypes = Object.keys(auditEntityLabels)
const accountPath = (id: string) => `/admin/tai-khoan/${id}`

/** Nhật ký cho Admin: mọi vai trò, gồm cả đăng nhập, tài khoản, phân quyền và cấu hình. */
export default function AuditLogPage() {
  const { session, can } = useAuth()
  const token = session?.accessToken
  const mode = session?.mode ?? 'demo'
  const seesAccounts = can('user:read')
  const [people, setPeople] = useState<{ id: string; name: string }[]>([])

  useEffect(() => {
    if (!seesAccounts) return
    let active = true
    listAllAccounts(mode, token).then(
      ({ items }) => {
        if (active) setPeople(items.map(({ id, fullName, email }) => ({ id, name: fullName || email })))
      },
      // Không có danh sách tài khoản thì nhật ký vẫn đọc được, chỉ thiếu vài cái tên.
      () => undefined,
    )
    return () => {
      active = false
    }
  }, [seesAccounts, mode, token])

  return (
    <ActivityLog
      subtitle="Mọi việc của mọi vai trò, gồm cả đăng nhập, tài khoản và phân quyền. Chỉ xem, không sửa hay xoá được."
      quick={quick}
      entityTypes={entityTypes}
      searchHint="Tên hoặc email người làm, lý do…"
      demoNotice="Chế độ demo không có máy chủ ghi nhật ký, nên ở đây chỉ có các thao tác cấu hình bạn làm trong phiên này."
      demoRecords
      emptyText="Đăng nhập, thay đổi tài khoản, phiếu, cánh đồng và đội bay của mọi vai trò đều được ghi ở đây."
      people={people}
      lookup
      accountPath={seesAccounts ? accountPath : undefined}
    />
  )
}
