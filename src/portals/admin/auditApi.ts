import { apiRequest } from '@/auth/api'
import { roleLabels, type AppRole } from '@/auth/model'
import { actionLabels, entityTypeLabels, listAuditEvents } from './adminPreview'

/** Một dòng nhật ký như GET /audit-events trả về (AUTH-05). */
export interface AuditRecord {
  id: string
  /** null: không gắn với tài khoản nào, ví dụ đăng nhập sai bằng email không tồn tại. */
  actorId: string | null
  actorEmail: string | null
  actorName: string | null
  actorRoles: AppRole[]
  entityType: string
  entityKey: string
  actionCode: string
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  reason: string | null
  occurredAt: string
}

export interface AuditFilter {
  search: string
  entityType: string
  actionCode: string
  /** Ngày theo giờ máy, dạng YYYY-MM-DD; rỗng là không lọc. */
  from: string
  to: string
  actorId?: string
  /** Việc tài khoản này làm và việc người khác làm trên tài khoản này. */
  involving?: string
}

export interface AuditPage {
  items: AuditRecord[]
  totalElements: number
  totalPages: number
}

export const emptyAuditFilter: AuditFilter = { search: '', entityType: '', actionCode: '', from: '', to: '' }

/** Nhãn loại đối tượng: mã của BE cộng mã của các màn cấu hình còn chạy dữ liệu tạm. */
export const auditEntityLabels: Record<string, string> = {
  USER_ACCOUNT: 'Tài khoản',
  CUSTOMER_PROFILE: 'Hồ sơ khách hàng',
  FARM: 'Trang trại',
  FIELD: 'Cánh đồng',
  UAV_PROFILE: 'UAV Profile',
  DRONE: 'Drone',
  TICKET: 'Phiếu yêu cầu',
  ...entityTypeLabels,
}

export const auditActionLabels: Record<string, string> = {
  LOGIN: 'Đăng nhập',
  LOGIN_FAILED: 'Đăng nhập thất bại',
  LOGOUT: 'Đăng xuất',
  CHANGE_PASSWORD: 'Tự đổi mật khẩu',
  ACTIVATE_ACCOUNT: 'Kích hoạt tài khoản',
  LOCK: 'Khóa',
  UNLOCK: 'Mở khóa',
  ASSIGN_ROLES: 'Đổi vai trò',
  RESET_PASSWORD: 'Đặt lại mật khẩu',
  ISSUE_ACTIVATION_LINK: 'Cấp link kích hoạt',
  REPLACE_BOUNDARY: 'Thay ranh giới',
  MIGRATE_MISSION_FIELDS: 'Chuyển dữ liệu phiếu',
  ...actionLabels,
}

/** Lý do BE ghi kèm, chủ yếu cho đăng nhập bị từ chối. */
export const auditReasonLabels: Record<string, string> = {
  BAD_CREDENTIALS: 'Sai email hoặc mật khẩu',
  ACCOUNT_DISABLED: 'Tài khoản đã bị khóa',
}

/** Nhãn cho các trường trong bảng so sánh trước/sau. */
export const auditFieldLabels: Record<string, string> = {
  email: 'Email',
  fullName: 'Họ và tên',
  roles: 'Vai trò',
  status: 'Trạng thái',
  customerProfile: 'Hồ sơ khách hàng',
  displayName: 'Tên khách hàng',
  phone: 'Số điện thoại',
  name: 'Tên',
  description: 'Mô tả',
  serial: 'Số serial',
  manufacturer: 'Hãng',
  modelName: 'Model',
  uavProfile: 'UAV Profile',
  dataStatus: 'Trạng thái dữ liệu',
  areaHa: 'Diện tích (ha)',
  perimeterM: 'Chu vi (m)',
  boundarySource: 'Nguồn ranh giới',
  areaSource: 'Nguồn diện tích',
  expiresAt: 'Hết hạn lúc',
  version: 'Phiên bản',
}

export const actionLabel = (code: string) => auditActionLabels[code] ?? code
export const entityLabel = (code: string) => auditEntityLabels[code] ?? code
export const reasonLabel = (reason: string | null) => (reason ? (auditReasonLabels[reason] ?? reason) : null)

/** Ai làm: tên, email, hoặc giải thích vì sao không có. */
export function actorLabel(record: Pick<AuditRecord, 'actorName' | 'actorEmail' | 'actionCode'>) {
  if (record.actorName) return record.actorName
  if (record.actorEmail) return record.actorEmail
  return record.actionCode === 'LOGIN_FAILED' ? 'Chưa đăng nhập' : 'Hệ thống'
}

export const actorRoleLabel = (roles: AppRole[]) => roles.map((role) => roleLabels[role] ?? role).join(', ')

/** Các trường đổi giữa before và after; sự kiện chỉ có after (tạo mới) thì liệt kê hết. */
export function recordChanges(record: Pick<AuditRecord, 'before' | 'after'>) {
  const keys = [...new Set([...Object.keys(record.before ?? {}), ...Object.keys(record.after ?? {})])]
  return keys
    .map((key) => ({ key, before: record.before?.[key], after: record.after?.[key] }))
    .filter((change) => JSON.stringify(change.before) !== JSON.stringify(change.after))
}

/** Ngày YYYY-MM-DD theo giờ máy thành mốc ISO đầu ngày hoặc cuối ngày. */
export function dayBoundary(day: string, edge: 'start' | 'end') {
  return new Date(`${day}T${edge === 'start' ? '00:00:00.000' : '23:59:59.999'}`).toISOString()
}

/** Đọc nhật ký. Chế độ demo không có máy chủ nên lấy các thao tác cấu hình đã làm trong phiên. */
export async function listAuditRecords(
  mode: string,
  token: string | undefined,
  filter: AuditFilter,
  page: number,
  size: number,
): Promise<AuditPage> {
  if (mode === 'demo') {
    const events = filter.involving || filter.actorId ? [] : await listAuditEvents(filter)
    const items: AuditRecord[] = events.map((event) => ({
      id: event.id,
      actorId: null,
      actorEmail: null,
      actorName: event.actor,
      actorRoles: [],
      entityType: event.entityType,
      entityKey: event.entityKey,
      actionCode: event.actionCode,
      before: event.before ?? null,
      after: event.after ?? null,
      reason: event.reason ?? null,
      occurredAt: event.occurredAt,
    }))
    return {
      items: items.slice(page * size, (page + 1) * size),
      totalElements: items.length,
      totalPages: Math.ceil(items.length / size),
    }
  }
  const params = new URLSearchParams({ search: filter.search.trim(), page: String(page), size: String(size) })
  if (filter.entityType) params.set('entityType', filter.entityType)
  if (filter.actionCode) params.set('actionCode', filter.actionCode)
  if (filter.from) params.set('from', dayBoundary(filter.from, 'start'))
  if (filter.to) params.set('to', dayBoundary(filter.to, 'end'))
  if (filter.actorId) params.set('actorId', filter.actorId)
  if (filter.involving) params.set('involving', filter.involving)
  return apiRequest<AuditPage>(`/audit-events?${params}`, token)
}
