import type { Point } from '@/features/operations/geometry'

/** 10 trạng thái phiếu, trùng TicketStatus của BE. */
export type TicketStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'NEEDS_INFO'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'RE_OPEN'
  | 'CLOSED'
  | 'REJECTED'
  | 'CANCELLED'

export type Assignee = 'customer' | 'manager' | null

export interface HistoryEntry {
  at: string
  actor: string
  label: string
  status: TicketStatus
}

export interface Message {
  at: string
  actor: string
  text: string
}

export interface FieldRecord {
  id: string
  customerId: string
  name: string
  areaHa: number
  address: string
  /** Rỗng nghĩa là mới chỉ có điểm tham chiếu, chưa có ranh giới. */
  polygon: Point[]
  pin: Point | null
  active: boolean
}

export type FieldAction = 'ADD_FIELD' | 'EDIT_FIELD' | 'DEACTIVATE_FIELD'
export type AreaMode = 'KML' | 'DRAW' | 'AREA'

export interface FieldProposal {
  name: string
  address: string
  areaMode: AreaMode
  polygon: Point[]
  kmlName: string
  areaHa: string
  note: string
  /** Lý do ngưng, chỉ dùng cho DEACTIVATE_FIELD. */
  reason: string
}

export interface FieldTicketInput {
  title: string
  action: FieldAction | null
  fieldId: string | null
  proposal: FieldProposal
}

interface TicketBase {
  code: string
  title: string
  customerId: string
  status: TicketStatus
  /** Manager đã nhận phiếu; null khi chưa ai nhận. */
  manager: string | null
  accepted: boolean
  assignee: Assignee
  history: HistoryEntry[]
  messages: Message[]
  submittedAt: string | null
  updatedAt: string
}

export interface FieldTicket extends TicketBase, FieldTicketInput {
  /** pre: cần bổ sung trước khi tiếp nhận; post: cần xác nhận thay đổi sau khi tiếp nhận. */
  needPhase: 'pre' | 'post' | null
  needs: string
  decisionReason: string
  reopenReason: string
  result: string
  resultVersion: number
}

export type MissionType = 'SPRAY' | 'FERTILIZE' | 'SURVEY'
export type Shift = 'MORNING' | 'AFTERNOON'

export interface MissionTerms {
  type: MissionType | null
  fieldId: string | null
  /** YYYY-MM-DD theo giờ Việt Nam. */
  date: string
  shift: Shift | null
  crop: string
  purpose: string
  sprayVolumeL: string
  fertilizerMassKg: string
  output: string
  summary: string
}

export interface MissionInput {
  title: string
  terms: MissionTerms
}

export interface MissionChange {
  /** Phiên bản yêu cầu nếu khách đồng ý. */
  version: number
  terms: MissionTerms
  reason: string
  status: 'PENDING' | 'APPROVED' | 'REVISION_REQUESTED' | 'SUPERSEDED'
  proposedAt: string
  proposedBy: string
  respondedAt: string | null
  reply: string
  /** Nội dung đang có hiệu lực lúc khách phản hồi, giữ lại để so sánh về sau. */
  previous: { version: number; terms: MissionTerms } | null
}

export interface CancelRequest {
  reason: string
  at: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  response: string
}

export interface FlightLog {
  number: number
  operator: string
  date: string
  status: string
}

export interface MissionTicket extends TicketBase {
  terms: MissionTerms
  /** Phiên bản yêu cầu đang có hiệu lực, bắt đầu từ 1. */
  version: number
  pending: 'supplement' | 'change' | null
  requested: string
  changes: MissionChange[]
  cancelRequest: CancelRequest | null
  cancelReason: string
  results: Message[]
  logs: FlightLog[]
}

export interface CustomerNotification {
  id: string
  customerId: string
  kind: 'mission' | 'field'
  code: string
  text: string
  at: string
  read: boolean
}

export interface RequestsData {
  fields: FieldRecord[]
  fieldTickets: FieldTicket[]
  missionTickets: MissionTicket[]
  notifications: CustomerNotification[]
}
