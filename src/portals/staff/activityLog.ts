import { roleLabels, type AppRole } from '@/auth/model'
import { flightStatusLabels, ticketStatusLabels } from '@/features/requests/labels'
import { outcomeLabels } from '@/features/requests/ticketMapping'
import type { RequestsData } from '@/features/requests/types'
import type { FleetData } from '@/features/fleet/fleetRules'
import {
  actionLabel,
  actorLabel,
  auditFieldLabels,
  auditValueLabels,
  entityLabel,
  logTime,
  reasonLabel,
  recordChanges,
  type AuditFilter,
  type AuditRecord,
} from '@/portals/admin/auditApi'

/** Một đối tượng đã biết tên. Nhật ký của máy chủ chỉ lưu mã máy, nên phải tra tên từ dữ liệu trang đang có. */
interface KnownItem {
  name: string
  /** Trang chi tiết để mở, chỉ có với phiếu. */
  path?: string
  /** Gõ đúng tên này vào ô tìm thì lọc theo đối tượng. */
  find?: 'ticket' | 'entity'
}
export type Names = Map<string, KnownItem>

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function namesFrom(
  requests: Pick<RequestsData, 'staff' | 'customers' | 'fields' | 'fieldTickets' | 'missionTickets'> | undefined,
  fleet: Partial<Pick<FleetData, 'drones' | 'batteries' | 'profiles'>> | undefined,
  records: AuditRecord[],
): Names {
  const names: Names = new Map()
  // Dòng mới đứng trước, nên duyệt ngược để tên mới nhất thắng.
  for (const record of [...records].reverse()) {
    const name = ownName(record)
    if (name) names.set(record.entityKey, { name })
  }
  for (const person of [...(requests?.customers ?? []), ...(requests?.staff ?? [])])
    names.set(person.id, { name: person.name })
  for (const field of requests?.fields ?? []) names.set(field.id, { name: field.name, find: 'entity' })
  for (const profile of fleet?.profiles ?? [])
    names.set(profile.id, { name: `${profile.manufacturer} ${profile.model}`, find: 'entity' })
  for (const drone of fleet?.drones ?? []) names.set(drone.id, { name: drone.serial, find: 'entity' })
  for (const battery of fleet?.batteries ?? [])
    if (battery.id) names.set(battery.id, { name: battery.code, find: 'entity' })
  const ticket = (folder: string) => (item: { id?: string; code: string }) =>
    item.id && names.set(item.id, { name: item.code, path: `/staff/${folder}/${item.code}`, find: 'ticket' })
  requests?.missionTickets.forEach(ticket('quan-ly-phieu'))
  requests?.fieldTickets.forEach(ticket('phieu-canh-dong'))
  return names
}

/** Tên nằm ngay trong nội dung dòng nhật ký. */
function ownName({ before, after }: Pick<AuditRecord, 'before' | 'after'>) {
  for (const data of [after, before]) {
    if (!data) continue
    for (const key of ['code', 'serial', 'name', 'fullName', 'email'])
      if (typeof data[key] === 'string' && data[key]) return data[key]
    if (typeof data.modelName === 'string') return [data.manufacturer, data.modelName].filter(Boolean).join(' ')
  }
  return ''
}

const nouns: Record<string, string> = {
  TICKET: 'phiếu',
  FIELD: 'cánh đồng',
  FARM: 'trang trại',
  DRONE: 'drone',
  BATTERY: 'pin',
  FLIGHT_RECORD: 'lượt bay',
  MISSION_TYPE: 'loại nhiệm vụ',
  OPERATING_CONFIG: 'thiết lập vận hành',
  USER_ACCOUNT: 'tài khoản',
  CUSTOMER_PROFILE: 'hồ sơ khách hàng',
  DSS_MODEL_VERSION: 'model',
  DSS_MODEL_DEPLOYMENT: 'cấu hình model',
}

/** Động từ đứng trước tên đối tượng, để mỗi dòng đọc thành một câu. */
const verbs: Record<string, string> = {
  CREATE: 'tạo',
  UPDATE: 'cập nhật',
  DEACTIVATE: 'ngưng sử dụng',
  DEACTIVATE_FIELD: 'ngưng sử dụng',
  REACTIVATE: 'dùng lại',
  ACTIVATE: 'kích hoạt',
  RETIRE: 'ngừng áp dụng',
  REPLACE_BOUNDARY: 'thay ranh giới',
  MIGRATE_MISSION_FIELDS: 'chuyển dữ liệu',
  FIELD_PROPOSAL_SAVED: 'lưu đề xuất cánh đồng trong',
  SUBMIT: 'gửi',
  START_REVIEW: 'bắt đầu xem xét',
  REQUEST_INFORMATION: 'yêu cầu bổ sung thông tin cho',
  PROVIDE_INFORMATION: 'bổ sung thông tin cho',
  ACCEPT: 'tiếp nhận',
  REJECT: 'từ chối',
  ASSIGN: 'giao',
  RECALL: 'thu hồi',
  RETURN_TO_MANAGER: 'trả về Manager',
  PROPOSE_CHANGE: 'đề xuất thay đổi cho',
  ACCEPT_CHANGE: 'đồng ý thay đổi của',
  REQUEST_CHANGES: 'yêu cầu chỉnh lại đề xuất của',
  RESOLVE: 'gửi kết quả',
  CLOSE: 'đóng',
  REOPEN: 'mở lại',
  START_REWORK: 'bắt đầu làm lại',
  CANCEL: 'hủy',
  REQUEST_CANCELLATION: 'xin hủy',
  APPROVE_CANCELLATION: 'duyệt yêu cầu hủy',
  REJECT_CANCELLATION: 'từ chối yêu cầu hủy',
  COMMENT: 'bình luận trong',
  UPLOAD_DOCUMENT: 'tải tài liệu lên',
  REMOVE_DOCUMENT: 'gỡ tài liệu khỏi',
  DOWNLOAD_DOCUMENT: 'mở tài liệu của',
  DRONE_STATUS_CHANGE: 'đổi trạng thái',
  MAINTENANCE_START: 'bắt đầu bảo trì',
  MAINTENANCE_CLOSE: 'kết thúc bảo trì',
  BATTERY_INSTALL: 'gắn pin vào',
  BATTERY_REPLACE: 'thay pin trên',
  BATTERY_DETACH: 'tháo pin khỏi',
  RECORD_SOH: 'ghi độ chai của',
  RECORD_PREFLIGHT_SOC: 'ghi mức pin trước bay của',
  LOCK: 'khóa',
  UNLOCK: 'mở khóa',
  ASSIGN_ROLES: 'đổi vai trò của',
  RESET_PASSWORD: 'đặt lại mật khẩu cho',
  ISSUE_ACTIVATION_LINK: 'cấp link kích hoạt cho',
}

/** Việc tự nói đủ nghĩa, không cần kèm tên đối tượng. */
const plainSentences: Record<string, string> = {
  IMPORT_SOH: 'nhập độ chai pin từ file',
  LOGIN: 'đăng nhập',
  LOGOUT: 'đăng xuất',
  CHANGE_PASSWORD: 'tự đổi mật khẩu',
  ACTIVATE_ACCOUNT: 'kích hoạt tài khoản của mình',
  ACCESS_DENIED: 'bị chặn vì không có quyền',
  CONSENT_GIVEN: 'đồng ý cung cấp thông tin',
  CONSENT_DECLINED: 'không đồng ý cung cấp thông tin',
}

export const isMachineId = (text: string) => uuid.test(text)

/** Người đứng đầu câu. Đăng nhập sai thì chưa biết là ai, chỉ biết email họ gõ. */
export const rowActor = (record: AuditRecord) =>
  record.actionCode === 'LOGIN_FAILED' && !record.actorId ? 'Ai đó' : actorLabel(record)

/** Phần sau tên người làm: động từ cùng loại đối tượng, rồi tên đối tượng khi biết. */
export function sentence(record: AuditRecord, names: Names) {
  const plain = plainSentences[record.actionCode]
  if (plain) return { text: plain, name: '' }
  if (record.actionCode === 'LOGIN_FAILED') {
    const email = ownName(record) || names.get(record.entityKey)?.name || ''
    return { text: email ? 'đăng nhập thất bại bằng' : 'đăng nhập thất bại', name: email }
  }
  if (record.entityType === 'ROLE')
    return { text: 'đổi quyền của vai trò', name: roleLabels[record.entityKey as AppRole] ?? record.entityKey }
  if (record.entityType === 'SYSTEM_SETTING') return { text: 'đổi cấu hình hệ thống', name: '' }
  if (record.entityType === 'NOTIFICATION') {
    const about = record.ticketId && names.get(record.ticketId)?.name
    return { text: about ? 'đọc thông báo của phiếu' : 'đọc thông báo', name: about || '' }
  }
  if (record.entityType === 'USER_ACCOUNT' && record.actionCode === 'UPDATE' && record.entityKey === record.actorId)
    return { text: 'cập nhật hồ sơ của mình', name: '' }
  const noun = nouns[record.entityType] ?? entityLabel(record.entityType)
  const verb = verbs[record.actionCode] ?? `${actionLabel(record.actionCode).toLowerCase()}:`
  // Tên lúc thao tác đúng hơn tên hiện tại, vì đối tượng có thể đã đổi tên.
  const known = ownName(record) || names.get(record.entityKey)?.name
  if (known) return { text: `${verb} ${noun}`, name: known }
  const ticket = record.ticketId && names.get(record.ticketId)
  if (ticket && record.entityType !== 'TICKET') return { text: `${verb} ${noun} của phiếu`, name: ticket.name }
  return { text: `${verb} ${noun}`, name: uuid.test(record.entityKey) ? '' : record.entityKey }
}

/** Mã máy và số đếm nội bộ, người đọc không dùng tới. */
const hiddenFields = new Set([
  'id',
  'version',
  'commentId',
  'attachmentId',
  'batchId',
  'preflightCheckId',
  'customerId',
])

const fieldLabels: Record<string, string> = {
  ...auditFieldLabels,
  address: 'Địa chỉ',
  specifications: 'Thông số kỹ thuật',
  referenceLatitude: 'Vĩ độ',
  referenceLongitude: 'Kinh độ',
  internal: 'Chỉ nội bộ thấy',
  changeReason: 'Lý do thay đổi',
}

const valueLabels: Record<string, Record<string, string>> = {
  kind: { MISSION_REQUEST: 'Phiếu nhiệm vụ', FIELD_REQUEST: 'Phiếu cánh đồng' },
  resolutionOutcome: outcomeLabels,
  boundarySource: {
    NONE: 'Chưa có',
    MANUAL_COORDINATES: 'Nhập tọa độ',
    KML: 'File KML',
  },
  roles: roleLabels,
  areaSource: { MANUAL: 'Tự khai', BOUNDARY: 'Tính từ ranh giới' },
}
const statusLabels: Record<string, Record<string, string>> = {
  TICKET: ticketStatusLabels,
  FLIGHT_RECORD: { ...flightStatusLabels, CANCELLED: 'Đã hủy' },
  FIELD: { ACTIVE: 'Đang sử dụng', INACTIVE: 'Ngưng sử dụng' },
  USER_ACCOUNT: { ACTIVE: 'Đang hoạt động', DISABLED: 'Đã khóa' },
}

const isoTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

export function valueText(value: unknown, key: string, entityType: string, names: Names): string {
  if (value === undefined || value === null || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Có' : 'Không'
  if (Array.isArray(value)) return value.map((item) => valueText(item, key, entityType, names)).join(' · ') || '—'
  if (typeof value === 'object')
    return (
      Object.entries(value as Record<string, unknown>)
        .filter(([name]) => !hiddenFields.has(name))
        .map(([name, item]) => `${fieldLabels[name] ?? name}: ${valueText(item, name, entityType, names)}`)
        .join(', ') || '—'
    )
  if (typeof value === 'number') return value.toLocaleString('vi-VN', { maximumFractionDigits: 6 })
  const text = String(value)
  if (uuid.test(text)) return names.get(text)?.name ?? 'Không rõ tên'
  if (typeof value === 'string' && isoTime.test(text)) return logTime(text)
  const labels = key === 'status' ? statusLabels[entityType] : valueLabels[key]
  return labels?.[text] ?? auditValueLabels[text] ?? text
}

export interface Change {
  key: string
  label: string
  before: string
  after: string
}

/** Các trường đổi, đã dịch hết sang chữ người đọc hiểu. */
export function changesOf(record: AuditRecord, names: Names): Change[] {
  return recordChanges(record)
    .filter(({ key }) => !hiddenFields.has(key))
    .map(({ key, before, after }) => ({
      key,
      label: fieldLabels[key] ?? key,
      before: valueText(before, key, record.entityType, names),
      after: valueText(after, key, record.entityType, names),
    }))
    .filter((change) => change.before !== change.after)
}

const systemReasons: Record<string, string> = {
  UAV_PROFILE_REVISED: 'UAV Profile vừa đổi',
  DRONE_PROFILE_CHANGED: 'Drone đổi UAV Profile',
  DRONE_RETIRED: 'Drone đã ngưng sử dụng',
  DRONE_UNAVAILABLE: 'Drone không khả dụng',
  MAINTENANCE_STARTED: 'Drone vào bảo trì',
  BATTERY_SOH_CHANGED: 'Độ chai pin vừa đổi',
}
export const reasonText = (record: AuditRecord) =>
  record.reason ? (systemReasons[record.reason] ?? reasonLabel(record.reason)) : null

/** Một dòng tóm tắt dưới câu: lý do, không có thì tối đa hai thay đổi. Tạo mới thì không liệt kê. */
export function summaryOf(record: AuditRecord, changes: Change[]) {
  const reason = reasonText(record)
  if (reason) return `Lý do: ${reason}`
  if (!record.before) return ''
  const shown = changes.slice(0, 2).map((change) => `${change.label}: ${change.before} → ${change.after}`)
  const more = changes.length - shown.length
  return [...shown, ...(more > 0 ? [`và ${more} thay đổi khác`] : [])].join(' · ')
}

/** Gõ đúng mã phiếu, tên cánh đồng hoặc serial thì lọc theo đối tượng, vì máy chủ chỉ tìm theo người và lý do. */
export function resolveSearch(filter: AuditFilter, names: Names): AuditFilter {
  const term = filter.search.trim().toLowerCase()
  if (!term || filter.ticketId) return filter
  for (const [id, item] of names)
    if (item.find && item.name.toLowerCase() === term)
      return { ...filter, search: '', ...(item.find === 'ticket' ? { ticketId: id } : { entityKey: id }) }
  return filter
}

export type Period = 'today' | 'week' | 'month' | 'all'
const periodDays: Record<Exclude<Period, 'all'>, number> = { today: 0, week: 6, month: 29 }

const pad = (value: number) => String(value).padStart(2, '0')
export const dayOf = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
const daysAgo = (now: Date, days: number) =>
  dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, 12))

export const periodStart = (period: Period, now: Date) => (period === 'all' ? '' : daysAgo(now, periodDays[period]))

/** Khoảng đang chọn; null khi người dùng tự chọn ngày. */
export function periodOf(filter: Pick<AuditFilter, 'from' | 'to'>, now: Date): Period | null {
  if (filter.to) return null
  return (['all', 'today', 'week', 'month'] as const).find((item) => periodStart(item, now) === filter.from) ?? null
}

export const timeOnly = (value: string) =>
  new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

/** Gom theo ngày, giữ thứ tự mới trước của máy chủ. */
export function groupByDay(records: AuditRecord[], now: Date) {
  const groups: { day: string; label: string; records: AuditRecord[] }[] = []
  for (const record of records) {
    const date = new Date(record.occurredAt)
    const day = dayOf(date)
    if (groups.at(-1)?.day !== day) {
      const full = date.toLocaleDateString('vi-VN', {
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
      const near = day === daysAgo(now, 0) ? 'Hôm nay' : day === daysAgo(now, 1) ? 'Hôm qua' : ''
      groups.push({ day, label: near ? `${near} · ${full}` : full, records: [] })
    }
    groups.at(-1)!.records.push(record)
  }
  return groups
}
