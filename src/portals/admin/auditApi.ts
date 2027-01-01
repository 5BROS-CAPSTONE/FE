import { apiRequest } from '@/auth/api'
import { roleLabels, type AppRole } from '@/auth/model'
import { capabilityLabels } from '@/features/fleet/labels'
import {
  actionLabels,
  departureModeLabels,
  entityTypeLabels,
  listAuditEvents,
  requiredFieldOptions,
} from './adminPreview'
import { permissionLabels } from './roleInfo'

/** Một dòng nhật ký như GET /audit-events trả về (AUTH-05). */
export interface AuditRecord {
  id: string
  /** null: không gắn với tài khoản nào, ví dụ đăng nhập sai bằng email không tồn tại. */
  actorId: string | null
  actorEmail: string | null
  actorName: string | null
  /** Vai trò lúc thao tác; trống với dòng ghi trước khi BE lưu trường này. */
  actorRole?: AppRole | null
  /** Vai trò hiện tại của tài khoản. */
  actorRoles: AppRole[]
  /** Phiếu mà việc này thuộc về, kể cả khi đối tượng là lượt bay hay tài liệu của phiếu. */
  ticketId?: string | null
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
  /** Vai trò lúc thao tác. */
  actorRole?: AppRole | ''
  actorId?: string
  /** Việc tài khoản này làm và việc người khác làm trên tài khoản này. */
  involving?: string
  /** Mọi việc thuộc phiếu này. */
  ticketId?: string
  /** Đúng một đối tượng, theo mã máy. */
  entityKey?: string
}

/** Loại đối tượng người chỉ có quyền audit:read-operations xem được; khớp AuditCodes.Entity.OPERATIONS bên BE. */
export const operationEntityTypes = [
  'FARM',
  'FIELD',
  'UAV_PROFILE',
  'DRONE',
  'BATTERY',
  'BATTERY_IMPORT',
  'FLIGHT_RECORD',
  'TICKET',
  'MISSION_TYPE',
  'OPERATING_CONFIG',
]

/** Hành động chỉ xảy ra trên tài khoản, nên không đưa vào bộ lọc của người chỉ xem phần nghiệp vụ. */
export const accountActionCodes = [
  'ACCESS_DENIED',
  'LOGIN',
  'LOGIN_FAILED',
  'LOGOUT',
  'CHANGE_PASSWORD',
  'ACTIVATE_ACCOUNT',
  'LOCK',
  'UNLOCK',
  'ASSIGN_ROLES',
  'RESET_PASSWORD',
  'ISSUE_ACTIVATION_LINK',
  'CONSENT_GIVEN',
  'CONSENT_DECLINED',
]

export interface AuditPage {
  items: AuditRecord[]
  totalElements: number
  totalPages: number
}

export const emptyAuditFilter: AuditFilter = {
  search: '',
  entityType: '',
  actionCode: '',
  from: '',
  to: '',
  actorRole: '',
}

/** Nhãn loại đối tượng: mã của BE cộng mã của các màn cấu hình còn chạy dữ liệu tạm. */
export const auditEntityLabels: Record<string, string> = {
  USER_ACCOUNT: 'Tài khoản',
  CUSTOMER_PROFILE: 'Hồ sơ khách hàng',
  FARM: 'Trang trại',
  FIELD: 'Cánh đồng',
  UAV_PROFILE: 'UAV Profile',
  DRONE: 'Drone',
  BATTERY: 'Pin',
  BATTERY_IMPORT: 'File đo độ chai pin',
  FLIGHT_RECORD: 'Lượt bay',
  TICKET: 'Phiếu yêu cầu',
  NOTIFICATION: 'Thông báo',
  SYSTEM_SETTING: 'Cấu hình hệ thống',
  ROLE: 'Quyền của vai trò',
  API: 'Chức năng bị từ chối',
  ...entityTypeLabels,
}

export const auditActionLabels: Record<string, string> = {
  LOGIN: 'Đăng nhập',
  LOGIN_FAILED: 'Đăng nhập thất bại',
  LOGOUT: 'Đăng xuất',
  ACCESS_DENIED: 'Bị từ chối quyền',
  CHANGE_PASSWORD: 'Tự đổi mật khẩu',
  ACTIVATE_ACCOUNT: 'Kích hoạt tài khoản',
  LOCK: 'Khóa',
  UNLOCK: 'Mở khóa',
  ASSIGN_ROLES: 'Đổi vai trò',
  RESET_PASSWORD: 'Đặt lại mật khẩu',
  ISSUE_ACTIVATION_LINK: 'Cấp link kích hoạt',
  REPLACE_BOUNDARY: 'Thay ranh giới',
  DEACTIVATE_FIELD: 'Ngưng cánh đồng',
  FIELD_PROPOSAL_SAVED: 'Lưu đề xuất cánh đồng',
  MIGRATE_MISSION_FIELDS: 'Chuyển dữ liệu phiếu',
  SUBMIT: 'Gửi phiếu',
  START_REVIEW: 'Bắt đầu xem xét',
  REQUEST_INFORMATION: 'Yêu cầu bổ sung thông tin',
  PROVIDE_INFORMATION: 'Bổ sung thông tin',
  ACCEPT: 'Tiếp nhận phiếu',
  REJECT: 'Từ chối phiếu',
  ASSIGN: 'Giao phiếu',
  RECALL: 'Thu hồi giao xử lý',
  RETURN_TO_MANAGER: 'Expert trả phiếu về Manager',
  PROPOSE_CHANGE: 'Đề xuất thay đổi',
  ACCEPT_CHANGE: 'Đồng ý thay đổi',
  REQUEST_CHANGES: 'Yêu cầu chỉnh lại đề xuất',
  RESOLVE: 'Trả kết quả',
  CLOSE: 'Đóng phiếu',
  REOPEN: 'Mở lại phiếu',
  START_REWORK: 'Bắt đầu làm lại',
  CANCEL: 'Hủy',
  REQUEST_CANCELLATION: 'Xin hủy phiếu',
  APPROVE_CANCELLATION: 'Duyệt yêu cầu hủy',
  REJECT_CANCELLATION: 'Từ chối yêu cầu hủy',
  MARK_READ: 'Đọc thông báo',
  COMMENT: 'Bình luận',
  UPLOAD_DOCUMENT: 'Tải tài liệu lên',
  REMOVE_DOCUMENT: 'Gỡ tài liệu',
  DOWNLOAD_DOCUMENT: 'Mở tài liệu',
  CONSENT_GIVEN: 'Đồng ý cung cấp thông tin',
  CONSENT_DECLINED: 'Không đồng ý cung cấp thông tin',
  DRONE_STATUS_CHANGE: 'Đổi trạng thái drone',
  MAINTENANCE_START: 'Bắt đầu bảo trì',
  MAINTENANCE_CLOSE: 'Kết thúc bảo trì',
  BATTERY_INSTALL: 'Gắn pin vào drone',
  BATTERY_REPLACE: 'Thay pin trên drone',
  BATTERY_DETACH: 'Tháo pin khỏi drone',
  RECORD_SOH: 'Ghi độ chai pin',
  IMPORT_SOH: 'Nhập độ chai pin từ file',
  RECORD_PREFLIGHT_SOC: 'Ghi mức pin trước bay',
  ...actionLabels,
}

/** Lý do BE ghi kèm, chủ yếu cho đăng nhập bị từ chối. */
export const auditReasonLabels: Record<string, string> = {
  BAD_CREDENTIALS: 'Sai email hoặc mật khẩu',
  ACCOUNT_DISABLED: 'Tài khoản đã bị khóa',
  ACCESS_DENIED: 'Vai trò không có quyền này',
  TICKET_NOT_RESPONSIBLE: 'Không phải Manager đã tiếp nhận phiếu',
  TICKET_NOT_ASSIGNED: 'Phiếu không được giao cho người này',
  TICKET_ACCESS_DENIED: 'Không có quyền trên phiếu này',
  TICKET_NOT_OWNED: 'Phiếu không thuộc khách hàng này',
  RECORD_NOT_ASSIGNED: 'Lượt bay không được phân công cho người này',
  BOOTSTRAP_ADMIN: 'Hệ thống tạo tài khoản quản trị đầu tiên',
  TOO_MANY_LOGIN_ATTEMPTS: 'Tạm chặn vì sai mật khẩu quá nhiều lần',
}

/** Nhãn cho các trường trong bảng so sánh trước/sau. */
export const auditFieldLabels: Record<string, string> = {
  email: 'Email',
  fullName: 'Họ và tên',
  roles: 'Vai trò',
  permissions: 'Quyền (chỉ phần thay đổi)',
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
  code: 'Mã phiếu',
  kind: 'Loại phiếu',
  assignedManagerId: 'Quản lý phụ trách',
  currentAssigneeId: 'Người đang xử lý',
  resolutionOutcome: 'Kết quả xử lý',
  savedField: 'Có lưu thông tin cánh đồng',
  savedMission: 'Có lưu yêu cầu nhiệm vụ',
  commentId: 'Mã bình luận',
  attachmentId: 'Mã tài liệu',
  consentItems: 'Thông tin được hỏi',
  fileCount: 'Số file',
  sizeBytes: 'Dung lượng (byte)',
  organizationName: 'Tên đơn vị',
  contactPhone: 'Số điện thoại liên hệ',
  contactEmail: 'Email liên hệ',
  sessionHours: 'Thời gian giữ đăng nhập (giờ)',
  loginMaxFailures: 'Số lần sai mật khẩu cho phép',
  loginBlockMinutes: 'Thời gian chặn (phút)',
  activationLinkHours: 'Hạn của link kích hoạt (giờ)',
  pdfMaxMb: 'Dung lượng tối đa mỗi file PDF (MB)',
  maintenanceEnabled: 'Thông báo bảo trì',
  maintenanceMessage: 'Nội dung thông báo bảo trì',
  requiredFields: 'Khách phải khai thêm',
  departureModes: 'Nơi xuất phát',
  defaultDepartureMode: 'Nơi xuất phát mặc định',
  operatingParameters: 'Thông số bay',
  capabilities: 'Drone cần làm được',
  active: 'Đang dùng',
  weatherTtlMinutes: 'Hạn dùng dữ liệu thời tiết (phút)',
  socTtlMinutes: 'Hạn dùng số đo mức pin (phút)',
  sohMaxAgeDays: 'Hạn dùng số đo độ chai pin (ngày)',
  energyReservePercent: 'Pin luôn chừa lại (%)',
  chargeRatePercentPerMinute: 'Mỗi phút sạc giả lập được (%)',
  chargeTargetPercent: 'Sạc giả lập dừng ở mức (%)',
  id: 'Mã',
  slot: 'Vị trí lắp',
  uavModel: 'Model UAV',
  uavProfileId: 'UAV Profile',
  droneId: 'Mã drone',
  droneName: 'Drone',
  batteryId: 'Mã pin',
  batteries: 'Danh sách pin',
  installedBatteries: 'Pin đang gắn',
  requiredCount: 'Số pin cần có',
  installedAt: 'Gắn lúc',
  nominalCapacityAh: 'Dung lượng danh định (Ah)',
  firstUsedOn: 'Ngày dùng đầu tiên',
  stateOfHealth: 'Độ chai pin (SoH, %)',
  sohPercent: 'Độ chai pin (SoH, %)',
  sohMeasuredAt: 'Ngày đo độ chai pin',
  sohExpired: 'Số đo độ chai pin đã quá hạn',
  effectiveSohChanged: 'Độ chai pin đang dùng có đổi',
  reading: 'Số đo',
  percent: 'Giá trị (%)',
  socPercent: 'Mức pin (%)',
  measuredAt: 'Đo lúc',
  measuredBy: 'Người đo',
  source: 'Nguồn',
  createdAt: 'Tạo lúc',
  createdBy: 'Người tạo',
  batchId: 'Mã lần nhập',
  totalRows: 'Số dòng trong file',
  savedRows: 'Số dòng đã lưu',
  errors: 'Lỗi',
  reasonCode: 'Nguyên nhân',
  startedOn: 'Ngày bắt đầu',
  endedOn: 'Ngày kết thúc',
  openedBy: 'Người mở',
  closedBy: 'Người đóng',
  notes: 'Ghi chú',
  closeReason: 'Lý do chưa hoàn thành',
  requiredBatteryCountAtClose: 'Số pin cần có lúc đóng',
  installedBatteryCountAtClose: 'Số pin đang gắn lúc đóng',
  parts: 'Phụ tùng',
  partNumber: 'Mã phụ tùng',
  quantity: 'Số lượng',
  planVersion: 'Phiên bản kế hoạch',
  preflightCheckId: 'Mã lần kiểm tra trước bay',
}

/** Nhãn cho mã nằm trong giá trị trước/sau, để người đọc không phải thấy mã máy. */
export const auditValueLabels: Record<string, string> = {
  ...departureModeLabels,
  ...Object.fromEntries(requiredFieldOptions.map((option) => [option.key, option.label])),
  ...capabilityLabels,
  ...permissionLabels,
  AVAILABLE: 'Sẵn sàng',
  IN_MISSION: 'Đang làm nhiệm vụ',
  UNAVAILABLE: 'Không khả dụng',
  RETIRED: 'Ngưng sử dụng',
  UNASSIGNED: 'Chưa gán',
  INSTALLED: 'Đang gắn',
  OPEN: 'Đang bảo trì',
  COMPLETED: 'Hoàn thành',
  INCOMPLETE: 'Chưa hoàn thành',
  MAINTENANCE: 'Bảo trì',
  MAINTENANCE_COMPLETED: 'Bảo trì xong',
  NO_BATTERIES: 'Chưa gắn đủ pin',
  REOPENED: 'Mở lại',
  OTHER: 'Khác',
  INITIAL: 'Khởi tạo',
  MANUAL: 'Nhập tay',
  IMPORT: 'Nhập từ file',
  FILE: 'File',
  FIELD_ADDRESS: 'Địa chỉ cánh đồng',
  FIELD_LOCATION: 'Vị trí và ranh giới cánh đồng',
  FULL_NAME: 'Họ và tên',
  DISPLAY_NAME: 'Tên khách hàng',
  PHONE: 'Số điện thoại',
}

export const actionLabel = (code: string) => auditActionLabels[code] ?? code
export const entityLabel = (code: string) => auditEntityLabels[code] ?? code
export const reasonLabel = (reason: string | null) => (reason ? (auditReasonLabels[reason] ?? reason) : null)

/** Thời điểm trong nhật ký, có cả giây vì nhiều việc xảy ra trong cùng một phút. */
export const logTime = (value: string) =>
  new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'medium' })

/** Ai làm: tên, email, hoặc giải thích vì sao không có. */
export function actorLabel(record: Pick<AuditRecord, 'actorName' | 'actorEmail' | 'actionCode'>) {
  if (record.actorName) return record.actorName
  if (record.actorEmail) return record.actorEmail
  return record.actionCode === 'LOGIN_FAILED' ? 'Chưa đăng nhập' : 'Hệ thống'
}

export const actorRoleLabel = (roles: AppRole[]) => roles.map((role) => roleLabels[role] ?? role).join(', ')

/** Vai trò lúc thao tác; dòng cũ không lưu thì nói rõ đang hiện vai trò hiện tại. */
export function recordRoleLabel(record: Pick<AuditRecord, 'actorRole' | 'actorRoles'>) {
  if (record.actorRole) return actorRoleLabel([record.actorRole])
  return record.actorRoles.length ? `${actorRoleLabel(record.actorRoles)} (vai trò hiện tại)` : ''
}

/** Các trường đổi giữa before và after; sự kiện chỉ có after (tạo mới) thì liệt kê hết. */
export function recordChanges(record: Pick<AuditRecord, 'before' | 'after'>) {
  const keys = [...new Set([...Object.keys(record.before ?? {}), ...Object.keys(record.after ?? {})])]
  return keys
    .map((key) => {
      const [before, after] = [record.before?.[key], record.after?.[key]]
      // Quyền của một vai trò có cả chục dòng; bỏ phần giống nhau để thấy ngay thêm gì, bớt gì.
      return key === 'permissions' && Array.isArray(before) && Array.isArray(after)
        ? {
            key,
            before: before.filter((item) => !after.includes(item)),
            after: after.filter((item) => !before.includes(item)),
          }
        : { key, before, after }
    })
    .filter((change) => JSON.stringify(change.before) !== JSON.stringify(change.after))
}

/** Mã phiếu để người đọc nhận ra; dòng không lưu mã (bình luận, tài liệu) thì dùng id của phiếu. */
export function ticketCode(record: Pick<AuditRecord, 'ticketId' | 'before' | 'after'>) {
  const code = record.after?.code ?? record.before?.code
  return typeof code === 'string' ? code : (record.ticketId ?? '')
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
    const events = filter.involving || filter.actorId || filter.ticketId ? [] : await listAuditEvents(filter)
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
  if (filter.actorRole) params.set('actorRole', filter.actorRole)
  if (filter.actorId) params.set('actorId', filter.actorId)
  if (filter.involving) params.set('involving', filter.involving)
  if (filter.ticketId) params.set('ticketId', filter.ticketId)
  if (filter.entityKey) params.set('entityKey', filter.entityKey)
  return apiRequest<AuditPage>(`/audit-events?${params}`, token)
}
