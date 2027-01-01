import type { SafetyPolicy } from '@/features/expert/policyTypes'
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

/** Bên đang giữ phiếu; 'manager' là phía nhân viên, tên người cụ thể nằm ở `handler`. */
export type Assignee = 'customer' | 'manager' | null

export interface HistoryEntry {
  at: string
  actor: string
  label: string
  status: TicketStatus
  /** Việc giao qua lại giữa nhân viên, không hiện cho khách. */
  internal?: boolean
}

export interface Message {
  at: string
  actor: string
  text: string
  /** Câu gửi kèm một thao tác thì ghi rõ đó là gì, ví dụ yêu cầu bổ sung. */
  label?: string
  /** Trao đổi nội bộ giữa nhân viên, không hiện cho khách. */
  internal?: boolean
}

/** Kết quả Manager gửi khách; phiếu chưa xong hết thì kèm lý do. */
export interface MissionResult extends Message {
  level?: string
  reason?: string
}

export interface Customer {
  selectable?: boolean
  id: string
  name: string
  phone?: string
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
  /** Ranh giới lấy từ đâu; bỏ trống khi chưa có ranh giới hoặc không rõ. */
  source?: 'KML' | 'DRAW'
  description?: string
  /** Các lần nhân viên thay đổi, kèm mã phiếu hoặc lý do. */
  changes?: { at: string; actor: string; text: string }[]
}

export type FieldAction = 'ADD_FIELD' | 'EDIT_FIELD' | 'DEACTIVATE_FIELD'
export type AreaMode = 'KML' | 'DRAW' | 'AREA'

export interface FieldProposal {
  name: string
  address: string
  areaMode: AreaMode
  polygon: Point[]
  /** Đang chấm điểm thủ công, chưa khép ranh giới. */
  drawing?: boolean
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
  /** Tên giấy tờ đất gửi kèm; bỏ trống khi nhân viên lập phiếu thay, vì chỉ khách tải file lên được. */
  attachments?: string[]
}

interface TicketBase {
  /** Mã máy của phiếu, chỉ có khi lấy từ máy chủ. */
  id?: string
  code: string
  title: string
  customerId: string
  status: TicketStatus
  /** Manager đã nhận phiếu; null khi chưa ai nhận. */
  manager: string | null
  accepted: boolean
  assignee: Assignee
  /** Nhân viên đang xử lý; null khi chưa ai mở phiếu. */
  handler: string | null
  /** Vai trò người đang xử lý; chỉ có khi phiếu lấy từ máy chủ. */
  handlerRole?: 'MANAGER' | 'EXPERT'
  /** Phiếu lấy từ máy chủ, nơi phần kế hoạch và chuyến bay chưa có. */
  remote?: true
  /** File tải về được, chỉ có khi đã mở phiếu lấy từ máy chủ. */
  documents?: { ticketId: string; id: string; name: string }[]
  /** Nhân viên lập phiếu thay khách. Bản nháp loại này không hiện cho khách. */
  createdBy?: string
  history: HistoryEntry[]
  messages: Message[]
  submittedAt: string | null
  /** Lần gửi kết quả gần nhất từ máy chủ, có cả ở danh sách. */
  resolvedAt?: string | null
  updatedAt: string
}

/** Nội dung khách đã bấm gửi, giữ lại từng lần để xem được bản ban đầu. */
export interface SentMission {
  at: string
  title: string
  terms: MissionTerms
}

export interface SentField {
  at: string
  title: string
  name: string
  address: string
  areaHa: number
  polygon: Point[]
  reason: string
}

export interface FieldTicket extends TicketBase, FieldTicketInput {
  sent?: SentField[]
  pendingProposal?: FieldProposal
  /** pre: cần bổ sung trước khi tiếp nhận; post: cần xác nhận thay đổi sau khi tiếp nhận. */
  needPhase: 'pre' | 'post' | null
  needs: string
  decisionReason: string
  reopenReason: string
  result: string
  resultVersion: number
  createOnClose?: boolean
  /** Manager đã cập nhật cánh đồng theo phiếu; rỗng khi chưa làm. */
  done: string
}

export type MissionType = 'SPRAY' | 'IRRIGATE' | 'SURVEY'
export type Shift = 'MORNING' | 'AFTERNOON'

export type ExtraKey =
  | 'cropType'
  | 'cropStage'
  | 'material'
  | 'purpose'
  | 'expectedOutput'
  | 'sprayVolumeL'
  | 'waterVolumeL'
  | 'fertilizerMassKg'

/** Một loại nhiệm vụ khách chọn được. */
export interface MissionTypeOption {
  id: string
  name: string
  description: string
  kind: MissionType
  extraKeys: ExtraKey[]
}

/** Người nhận được phiếu khi giao xử lý. */
export interface StaffMember {
  id: string
  name: string
  role: 'MANAGER' | 'EXPERT'
}

export interface MissionTerms {
  type: MissionType | null
  /** Loại do Admin khai báo trên máy chủ; `type` khi đó chỉ quyết định các ô cần điền. */
  typeId?: string
  typeName?: string
  /** Các ô loại nhiệm vụ này bắt buộc thêm, và giá trị khách điền. */
  extraKeys?: ExtraKey[]
  extras?: Partial<Record<ExtraKey, string>>
  fieldId: string | null
  /** YYYY-MM-DD theo giờ Việt Nam. */
  date: string
  shift: Shift | null
  crop: string
  purpose: string
  sprayVolumeL: string
  waterVolumeL: string
  output: string
  summary: string
  /** Diện tích thực hiện khi khác diện tích cánh đồng; rỗng thì làm cả cánh đồng. */
  areaHa?: string
}

export interface MissionInput {
  title: string
  terms: MissionTerms
  attachments?: string[]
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

export type FlightStatus = 'PLANNED' | 'IN_FLIGHT' | 'COMPLETED' | 'ABORTED' | 'CANCELLED'

export interface FlightPlan {
  date: string
  /** Mã điểm tại cánh đồng. */
  takeoff: string
  landing: string
  /** HH:MM */
  start: string
  droneId: string
  operator: string
}

/** Kế hoạch đang soạn; chưa giữ lịch của drone hay Operator. */
export interface PlanDraft extends FlightPlan {
  step: number
  /** Số log đang sửa; null khi lập log mới. */
  editing: number | null
  reason: string
  /** Phiên bản yêu cầu của phiếu lúc soạn. */
  requirement: number
  waiting: string
}

/** Đánh giá trước bay Operator gửi kèm khi xin bay có điều kiện. Số mẫu cho tới khi có DSS thật. */
export interface PreflightCheck {
  at: string
  result: DssDecision
  /** Phút bay tương đương. */
  neededMin: number
  availableMin: number
  reservePct: number
  /** Số đo tại ruộng: gió, pin, nhiệt độ. */
  inputs: [label: string, value: string][]
  /** Luật cứng bị vi phạm. */
  blocks: string[]
  warnings: string[]
  /** Cách bay an toàn hơn mà Operator cam kết áp dụng. */
  actions: string[]
  fixes?: string[]
  /** Điều làm tăng năng lượng cần dùng, để Operator hiểu kết quả. */
  factors?: string[]
  /** Số vừa nhập, để điền lại khi chỉ sửa một ô. */
  entered?: {
    batteries: string[]
    batteryAt: string
    wind: string
    rain: 'yes' | 'no'
    rainfall: string
    source: string
    temperature: string
    weatherAt: string
  }
  /** Phiên bản kế hoạch và người đo; kế hoạch hoặc Operator đổi thì phải đo lại. */
  planVersion?: number
  operator?: string
  validUntil?: string
  /** Lý do đo lại khi số đo trước còn hiệu lực. */
  correction?: string
}

/** Operator ghi lại sau khi hạ cánh. */
export interface FlightExecution {
  areaHa: number
  minutes: number
  summary: string
  /** Chỉ có khi dừng giữa chừng. */
  stopReason: string
  battery: string
  /** Lượng dung dịch hoặc phân đã dùng; rỗng khi khảo sát. */
  material: string
  evidence: string
  /** Vùng thực tế đã làm, khi khác cả cánh đồng. */
  areaNote?: string
  batteryAt?: string
}

export interface FlightIncident {
  type: string
  severe: boolean
  at: string
  details: string
  action: string
  result: string
  actedAt?: string
  evidence?: string
}

export interface FlightLog extends FlightPlan {
  number: number
  end: string
  status: FlightStatus
  version: number
  requirement: number
  history: { version: number; at: string; text: string; reason: string }[]
  conditional: {
    reason: string
    at: string
    status: 'PENDING' | 'APPROVED' | 'REJECTED'
    response: string
  } | null
  /** Operator báo không cất cánh, chờ Manager xác nhận hủy log. */
  returned: { reason: string; at: string } | null
  cancelReason: string
  landed: { place: string; at: string } | null
  /** Cánh đồng hoặc drone vừa thay đổi nên phải xem lại kế hoạch; rỗng là không vướng. */
  review?: string
  /** Drone không dùng được nữa nên đã trả lại, Manager phải chọn drone khác. */
  released?: boolean
  /** Mới nhất đứng đầu. */
  checks?: PreflightCheck[]
  /** Operator báo đang tạm chờ, chuyến vẫn giữ lịch. */
  hold?: { reason: string; at: string } | null
  takeoffAt?: string
  /** Operator xác nhận đã hạ cánh an toàn, chưa phải lúc lưu kết quả. */
  safeAt?: string
  execution?: FlightExecution
  /** Kết quả đã lưu nhưng `at` còn trống nghĩa là chưa giao cho Manager. */
  handover?: { at: string | null }
  incidents?: FlightIncident[]
}

export interface MissionTicket extends TicketBase {
  sent?: SentMission[]
  terms: MissionTerms
  /** Phiên bản yêu cầu đang có hiệu lực, bắt đầu từ 1. */
  version: number
  pending: 'supplement' | 'change' | null
  requested: string
  changes: MissionChange[]
  cancelRequest: CancelRequest | null
  cancelReason: string
  results: MissionResult[]
  /** Tên các tài liệu khách gửi kèm. */
  attachments?: string[]
  logs: FlightLog[]
  planDraft: PlanDraft | null
}

export interface AppNotification {
  id: string
  /** Khách nhận; rỗng khi gửi cho nhân viên. */
  customerId: string
  /** Tên nhân viên nhận. */
  staff?: string
  /** Số chuyến bay cần mở, bỏ trống thì mở phiếu. */
  log?: number
  kind: 'mission' | 'field' | 'override' | 'fleet'
  /** Màn cần mở, dùng cho việc của Kỹ thuật viên. */
  to?: string
  code: string
  text: string
  at: string
  read: boolean
}

export type DssDecision = 'FLY' | 'DEGRADED' | 'NO_FLY'
export type ReviewConclusion = 'REASONABLE' | 'RULE_ISSUE' | 'THRESHOLD_ISSUE' | 'OPERATOR_ISSUE'

/** Một quyết định của Manager khác khuyến nghị DSS, hoặc nhiệm vụ bị chặn, chờ rà soát. */
export interface OverrideCase {
  code: string
  type: MissionType
  fieldName: string
  day: string
  kind: 'OVERRIDE' | 'BLOCK'
  recommended: DssDecision
  decided: string
  reason: string
  outcome: string
  /** Nhãn sau chuyến bay; chưa có thì bỏ trống. */
  label?: 'Nên bay' | 'Không nên bay'
  score: string
  /** Bộ ngưỡng đã dùng lúc đánh giá. */
  threshold: { code: string; version: number }
  inputs: [label: string, value: string][]
  rules: { code: string; name: string; passed: boolean; detail: string }[]
  review: {
    conclusion: ReviewConclusion
    note: string
    /** Mã luật hoặc mã bộ ngưỡng nghi chưa đúng; rỗng khi kết luận không cần sửa. */
    rule: string
    threshold: string
    proposal: string
    actor: string
    at: string
    /** Expert đã xử lý đề xuất: sửa chính sách hoặc giữ nguyên. */
    handled?: { changed: boolean; note: string; actor: string; at: string }
  } | null
}

export interface RequestsData {
  /** Chỉ có khi lấy từ máy chủ. */
  staff?: StaffMember[]
  missionTypes?: MissionTypeOption[]
  customers: Customer[]
  overrides: OverrideCase[]
  /** Luật an toàn, bộ ngưỡng và hành động khi bay có điều kiện. */
  policy: SafetyPolicy
  fields: FieldRecord[]
  fieldTickets: FieldTicket[]
  missionTickets: MissionTicket[]
  notifications: AppNotification[]
}
