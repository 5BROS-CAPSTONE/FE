import { apiRequest } from '@/auth/api'
import type { Point } from '@/features/operations/geometry'
import type { TicketStatus } from './types'

/* Hình dạng dữ liệu phiếu BE trả về, xem TicketDtos bên BE. */

export type ServerRole = 'MANAGER' | 'EXPERT' | 'CUSTOMER' | 'ADMIN' | 'OPERATOR' | 'TECHNICIAN'
export type ServerFieldAction = 'ADD' | 'UPDATE' | 'DEACTIVATE'

export interface Boundary {
  type: string
  coordinates: Point[][]
}

export interface TicketSummary {
  id: string
  code: string
  title: string
  kind: 'FIELD_REQUEST' | 'MISSION_REQUEST'
  status: TicketStatus
  customerId: string
  assignedManagerId: string | null
  currentAssigneeId: string | null
  acceptedAt: string | null
  submittedAt: string | null
  /** Lần gửi kết quả gần nhất, vẫn còn khi khách yêu cầu làm lại. */
  resolvedAt?: string | null
  resolutionReason: string | null
  version: number
  customerName: string | null
  assignedManagerName: string | null
  currentAssigneeName: string | null
  currentAssigneeRole: ServerRole | null
  fieldId: string | null
  fieldName: string | null
  fieldAreaM2: number | null
  fieldAction: ServerFieldAction | null
  requestedStartAt: string | null
  requestedEndAt: string | null
  updatedAt: string
  missionTypeId: string | null
  missionTypeCode: string | null
  missionTypeName: string | null
  customerTask: 'INFORMATION' | 'CHANGE' | null
  customerTaskReason: string | null
  cancellationReason: string | null
}

export type Parameters = Record<string, unknown>

export interface MissionBody {
  fieldId: string | null
  missionTypeId: string | null
  objective: string | null
  requestedStartAt: string | null
  requestedEndAt: string | null
  parameters: Parameters | null
}

export interface FieldBody {
  action: ServerFieldAction
  targetFieldId: string | null
  name: string | null
  address: string | null
  boundary: Boundary | null
  deactivationReason: string | null
  declaredAreaM2: number | null
}

export interface TicketDetail {
  ticket: TicketSummary
  field: {
    action: ServerFieldAction | null
    targetFieldId: string | null
    name: string | null
    address: string | null
    boundary: Boundary | null
    areaM2: number | null
    createdFieldId: string | null
    deactivationReason: string | null
  } | null
  revisions: {
    number: number
    status: 'DRAFT' | 'WAITING_CUSTOMER' | 'APPLIED' | 'REJECTED' | 'SUPERSEDED'
    requirements: MissionBody | null
    field: FieldBody | null
    changeReason: string | null
  }[]
  currentField: {
    id: string
    name: string
    address: string | null
    boundary: Boundary | null
    areaM2: number
    active: boolean
    version: number
  } | null
}

export interface TicketEvent {
  id: string
  type: string
  actorId: string | null
  actorName: string | null
  recipientId: string | null
  recipientName: string | null
  occurredAt: string
  reason: string | null
  details: {
    toStatus?: TicketStatus
    content?: string
    outcome?: string
    revisionNo?: number
    requestedDate?: string
    requestedSlot?: 'MORNING' | 'AFTERNOON'
    action?: ServerFieldAction
    /** Nội dung phiếu lúc khách bấm gửi hoặc gửi bổ sung. */
    submitted?: { title: string; mission?: MissionBody; field?: NonNullable<TicketDetail['field']> }
  } | null
}

export interface TicketComment {
  authorId: string | null
  authorName: string | null
  content: string
  internal: boolean
  createdAt: string
}

export interface TicketCancellation {
  id: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  reason: string
  requestedAt: string
  decisionReason: string | null
}

export interface TicketFile {
  id: string
  fileName: string
  sizeBytes: number
  uploadedAt: string
  removed: boolean
}

export interface CustomerField {
  customerId: string
  address: string | null
  status: string
  deactivatedAt: string | null
  field: {
    id: string
    name: string
    description: string | null
    referenceLatitude: number | null
    referenceLongitude: number | null
    boundary: Boundary | null
    boundarySource: 'NONE' | 'MANUAL_COORDINATES' | 'KML' | null
    areaHa: number
    areaM2: number
    version: number
  }
}

export interface AvailableMissionType {
  id: string
  code: string
  name: string
  description: string | null
  requiredFields: string[]
}

export interface TicketNotice {
  id: string
  eventCode: string
  ticketId: string | null
  ticketCode?: string
  ticketKind?: 'FIELD_REQUEST' | 'MISSION_REQUEST'
  message?: string
  createdAt: string
  readAt: string | null
}

/** Một phiếu; các phần chi tiết chỉ có khi đã mở phiếu đó. */
export interface TicketRecord {
  summary: TicketSummary
  detail?: TicketDetail
  events?: TicketEvent[]
  comments?: TicketComment[]
  cancellations?: TicketCancellation[]
  files?: TicketFile[]
}

export type Viewer = 'CUSTOMER' | 'MANAGER' | 'EXPERT'

export interface CustomerOption {
  id: string
  name: string
  phoneSuffix: string | null
}

export interface TicketSnapshot {
  owners?: CustomerOption[]
  records: TicketRecord[]
  fields: CustomerField[]
  missionTypes: AvailableMissionType[]
  staff: { id: string; name: string; role: 'MANAGER' | 'EXPERT' }[]
  notices: TicketNotice[]
}

interface Page<T> {
  items: T[]
  totalPages: number
}

const pageSize = 100
const closed: TicketStatus[] = ['CLOSED', 'REJECTED', 'CANCELLED']

/**
 * Danh sách phiếu lấy bản gọn; phiếu đang mở (`code`) lấy thêm nội dung, lịch sử, trao đổi và file.
 * Quyền xem do máy chủ quyết định, FE chỉ gọi những API vai trò đó có.
 */
export async function loadTickets(
  token: string,
  viewer: Viewer,
  me: string,
  /** Admin có thể bỏ quyền xem cánh đồng của Manager; khi đó các trang phiếu vẫn phải mở được. */
  readFields: boolean,
  code: string | null,
  signal?: AbortSignal,
): Promise<TicketSnapshot> {
  const get = <T>(url: string) => apiRequest<T>(url, token, { signal })
  const all = async <T>(url: string) => {
    const at = (page: number) => get<Page<T>>(`${url}?page=${page}&size=${pageSize}`)
    const first = await at(0)
    const rest = await Promise.all(
      Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) => at(index + 1)),
    )
    return [first, ...rest].flatMap((page) => page.items)
  }
  const [summaries, fields, missionTypes, staff, notices, owners] = await Promise.all([
    all<TicketSummary>('/tickets'),
    !readFields ? [] : all<CustomerField>(viewer === 'CUSTOMER' ? '/me/fields' : '/fields'),
    get<AvailableMissionType[]>('/mission-types/available'),
    viewer === 'MANAGER' ? get<TicketSnapshot['staff']>('/tickets/assignees') : [],
    get<Page<TicketNotice>>(
      `${viewer === 'CUSTOMER' ? '/me/notifications' : '/internal-notifications'}?size=${pageSize}`,
    ).then((page) => page.items),
    viewer === 'MANAGER'
      ? get<CustomerOption[]>('/tickets/customers').catch((error: unknown) => {
          if (signal?.aborted) throw error
          return undefined
        })
      : undefined,
  ])
  // Danh sách cần lịch sử để biết: Expert đã trả lời chưa, cánh đồng theo phiếu đã làm xong chưa.
  const needsHistory = (item: TicketSummary) =>
    viewer === 'EXPERT'
      ? !closed.includes(item.status)
      : viewer === 'MANAGER' &&
        item.kind === 'FIELD_REQUEST' &&
        item.status === 'IN_PROGRESS' &&
        item.currentAssigneeId === me
  const records = await Promise.all(
    summaries.map(async (summary): Promise<TicketRecord> => {
      const root = `/tickets/${summary.id}`
      if (summary.code !== code)
        return needsHistory(summary) ? { summary, events: await get<TicketEvent[]>(`${root}/history`) } : { summary }
      const [detail, events, comments, files, cancellations] = await Promise.all([
        get<TicketDetail>(root),
        get<TicketEvent[]>(`${root}/history`),
        get<TicketComment[]>(`${root}/comments`),
        get<TicketFile[]>(`${root}/attachments`),
        viewer === 'EXPERT' ? undefined : get<TicketCancellation[]>(`${root}/cancellation-requests`),
      ])
      return {
        summary: detail.ticket,
        detail,
        events,
        comments,
        files: files.filter((file) => !file.removed),
        cancellations,
      }
    }),
  )
  return { records, fields, missionTypes, staff, notices, owners }
}
