import { earliestMissionDate, formatDay } from '@/features/requests/dates'
import type { Actor } from '@/features/requests/ticketRules'
import { closedStatuses, notifyStaff, requireText, RuleError } from '@/features/requests/ticketRules'
import type { MissionTicket, RequestsData, Shift } from '@/features/requests/types'
import { experts, managers } from '@/mocks/staff'
import { isMine, notifyCustomer, record, requireTicket } from './common'

const find = (data: RequestsData, code: string) => requireTicket(data.missionTickets, code)

export const isFlying = (ticket: MissionTicket) => ticket.logs.some((log) => log.status === 'IN_FLIGHT')

export const hasFlown = (ticket: MissionTicket) => ticket.logs.some((log) => log.status === 'COMPLETED')

/** Những việc Manager được làm trên phiếu lúc này. Màn hình và luật cùng dùng một nguồn. */
export function managerMissionActions(ticket: MissionTicket, me: string) {
  const { status } = ticket
  const mine = isMine(ticket, me)
  const cancelPending = ticket.cancelRequest?.status === 'PENDING'
  const free = mine && !cancelPending
  const inProgress = free && status === 'IN_PROGRESS'
  return {
    review: status === 'SUBMITTED',
    accept: free && status === 'UNDER_REVIEW',
    reject: free && status === 'UNDER_REVIEW',
    ask: free && (status === 'UNDER_REVIEW' || status === 'IN_PROGRESS'),
    assign: mine && ['UNDER_REVIEW', 'IN_PROGRESS', 'RE_OPEN'].includes(status),
    plan: inProgress,
    propose: inProgress,
    resolve: inProgress,
    restart: free && status === 'RE_OPEN',
    cancel: free && ['UNDER_REVIEW', 'IN_PROGRESS', 'RE_OPEN'].includes(status),
    // Phiếu có thể đang nằm ở khách lúc họ xin hủy, nên người phụ trách vẫn duyệt được.
    decideCancel: cancelPending && (mine || ticket.manager === me),
    comment: !closedStatuses.includes(status),
  }
}

export type ManagerMissionAction = keyof ReturnType<typeof managerMissionActions>

function allow(ticket: MissionTicket, actor: Actor, action: ManagerMissionAction) {
  if (managerMissionActions(ticket, actor.name)[action]) return
  throw new RuleError(
    ticket.cancelRequest?.status === 'PENDING'
      ? 'Hãy duyệt yêu cầu hủy của khách trước khi làm việc khác.'
      : 'Phiếu đã đổi trạng thái hoặc đang do người khác xử lý.',
  )
}

export function reviewMission(data: RequestsData, actor: Actor, code: string) {
  const ticket = find(data, code)
  allow(ticket, actor, 'review')
  ticket.status = 'UNDER_REVIEW'
  ticket.assignee = 'manager'
  ticket.handler = actor.name
  ticket.manager ??= actor.name
  record(ticket, actor, 'Manager mở phiếu')
}

export function acceptMission(data: RequestsData, actor: Actor, code: string) {
  const ticket = find(data, code)
  allow(ticket, actor, 'accept')
  ticket.status = 'IN_PROGRESS'
  ticket.accepted = true
  ticket.manager = actor.name
  record(ticket, actor, 'Manager tiếp nhận')
  notifyCustomer(data, ticket, actor.now, 'Phiếu đã được tiếp nhận.')
}

export function rejectMission(data: RequestsData, actor: Actor, code: string, reason: string) {
  const ticket = find(data, code)
  allow(ticket, actor, 'reject')
  ticket.cancelReason = requireText(reason, 'Vui lòng nhập lý do từ chối')
  ticket.status = 'REJECTED'
  ticket.assignee = null
  record(ticket, actor, 'Manager từ chối')
  notifyCustomer(data, ticket, actor.now, 'Phiếu không được tiếp nhận.')
}

export function askMission(data: RequestsData, actor: Actor, code: string, request: string) {
  const ticket = find(data, code)
  allow(ticket, actor, 'ask')
  ticket.requested = requireText(request, 'Vui lòng nhập thông tin cần bổ sung')
  ticket.pending = 'supplement'
  ticket.status = 'NEEDS_INFO'
  ticket.assignee = 'customer'
  record(ticket, actor, 'Manager yêu cầu bổ sung thông tin')
  notifyCustomer(data, ticket, actor.now, 'Manager cần bạn bổ sung thông tin.')
}

/** Người có thể nhận phiếu: Manager khác hoặc Expert. */
export const missionRecipients = (me: string) => [
  ...managers.filter((name) => name !== me).map((name) => ({ name, role: 'Manager' })),
  ...experts.map((name) => ({ name, role: 'Expert' })),
]

export function assignMission(data: RequestsData, actor: Actor, code: string, recipient: string, note: string) {
  const ticket = find(data, code)
  allow(ticket, actor, 'assign')
  if (!missionRecipients(actor.name).some((person) => person.name === recipient))
    throw new RuleError('Vui lòng chọn người nhận')
  ticket.handler = recipient
  if (note.trim()) ticket.messages.push({ at: actor.now, actor: actor.name, text: note.trim(), internal: true })
  record(ticket, actor, `Giao phiếu cho ${recipient}`)
  notifyStaff(data, ticket, actor, `${actor.name} giao phiếu này cho bạn.`, recipient)
}

export interface MissionProposal {
  date: string
  shift: Shift | null
  summary: string
  areaHa: string
  reason: string
}

/** Đề xuất thay đổi: nội dung đang có hiệu lực giữ nguyên cho tới khi khách đồng ý. */
export function proposeMission(data: RequestsData, actor: Actor, code: string, proposal: MissionProposal) {
  const ticket = find(data, code)
  allow(ticket, actor, 'propose')
  const { terms } = ticket
  const fieldArea = data.fields.find((field) => field.id === terms.fieldId)?.areaHa ?? 0
  const currentArea = Number(terms.areaHa || fieldArea)
  const area = proposal.areaHa.trim() ? Number(proposal.areaHa.replace(',', '.')) : currentArea
  if (!(area > 0)) throw new RuleError('Diện tích đề xuất phải lớn hơn 0')
  if (fieldArea && area > fieldArea) throw new RuleError('Diện tích đề xuất không được lớn hơn diện tích cánh đồng')
  const next = {
    ...terms,
    date: proposal.date || terms.date,
    shift: proposal.shift ?? terms.shift,
    summary: proposal.summary.trim() || terms.summary,
    areaHa: area === currentArea ? (terms.areaHa ?? '') : String(area),
  }
  const earliest = earliestMissionDate(new Date(actor.now))
  if (next.date !== terms.date && next.date < earliest) throw new RuleError(`Ngày sớm nhất là ${formatDay(earliest)}`)
  if (next.date === terms.date && next.shift === terms.shift && next.summary === terms.summary && area === currentArea)
    throw new RuleError('Hãy đổi ít nhất một mục để khách xác nhận')
  const reason = requireText(proposal.reason, 'Vui lòng nhập lý do thay đổi')
  const version = Math.max(ticket.version, ...ticket.changes.map((change) => change.version)) + 1
  ticket.changes.push({
    version,
    terms: next,
    reason,
    status: 'PENDING',
    proposedAt: actor.now,
    proposedBy: actor.name,
    respondedAt: null,
    reply: '',
    previous: null,
  })
  ticket.pending = 'change'
  ticket.status = 'NEEDS_INFO'
  ticket.assignee = 'customer'
  record(ticket, actor, `Manager đề xuất thay đổi (phiên bản ${version})`)
  notifyCustomer(data, ticket, actor.now, 'Manager đề xuất thay đổi yêu cầu, chờ bạn xác nhận.')
}

export function resolveMission(data: RequestsData, actor: Actor, code: string, result: string) {
  const ticket = find(data, code)
  allow(ticket, actor, 'resolve')
  if (isFlying(ticket)) throw new RuleError('Chờ chuyến đang bay kết thúc trước khi gửi kết quả.')
  if (ticket.logs.some((log) => log.status === 'PLANNED'))
    throw new RuleError('Còn chuyến bay chưa thực hiện. Hãy chờ bay xong hoặc hủy chuyến đó trước.')
  if (ticket.logs.some((log) => log.handover?.at === null))
    throw new RuleError('Operator chưa giao kết quả chuyến bay. Hãy chờ họ giao rồi mới gửi khách.')
  if (!hasFlown(ticket)) throw new RuleError('Phiếu chưa có chuyến bay hoàn thành nên chưa có kết quả để gửi.')
  ticket.results.push({
    at: actor.now,
    actor: actor.name,
    text: requireText(result, 'Vui lòng nhập nội dung kết quả gửi khách'),
  })
  ticket.status = 'RESOLVED'
  ticket.assignee = 'customer'
  record(ticket, actor, 'Xác nhận kết quả và giao khách')
  notifyCustomer(data, ticket, actor.now, 'Phiếu đã có kết quả, chờ bạn xác nhận.')
}

export function restartMission(data: RequestsData, actor: Actor, code: string) {
  const ticket = find(data, code)
  allow(ticket, actor, 'restart')
  ticket.status = 'IN_PROGRESS'
  record(ticket, actor, 'Manager bắt đầu xử lý lại')
}

/** Hủy cả phiếu thì trả lại lịch của các chuyến chưa bay. */
function cancelWhole(data: RequestsData, actor: Actor, ticket: MissionTicket, reason: string) {
  if (isFlying(ticket)) throw new RuleError('Chờ chuyến đang bay kết thúc trước khi hủy phiếu.')
  for (const log of ticket.logs)
    if (log.status === 'PLANNED') {
      Object.assign(log, { status: 'CANCELLED', cancelReason: reason, returned: null })
      notifyStaff(data, ticket, actor, `Chuyến ${log.number} đã hủy theo phiếu.`, log.operator, log.number)
    }
  for (const change of ticket.changes) if (change.status === 'PENDING') change.status = 'SUPERSEDED'
  ticket.cancelReason = reason
  ticket.status = 'CANCELLED'
  ticket.assignee = null
  ticket.pending = null
  ticket.planDraft = null
}

export function cancelMission(data: RequestsData, actor: Actor, code: string, reason: string) {
  const ticket = find(data, code)
  allow(ticket, actor, 'cancel')
  cancelWhole(data, actor, ticket, requireText(reason, 'Vui lòng nhập lý do hủy'))
  record(ticket, actor, 'Manager hủy phiếu')
  notifyCustomer(data, ticket, actor.now, 'Manager đã hủy phiếu.')
}

export function decideMissionCancel(
  data: RequestsData,
  actor: Actor,
  code: string,
  approve: boolean,
  response: string,
) {
  const ticket = find(data, code)
  allow(ticket, actor, 'decideCancel')
  const request = ticket.cancelRequest!
  if (approve) cancelWhole(data, actor, ticket, request.reason)
  request.response = approve ? response.trim() : requireText(response, 'Vui lòng nhập lý do không duyệt')
  request.status = approve ? 'APPROVED' : 'REJECTED'
  record(ticket, actor, approve ? 'Manager duyệt yêu cầu hủy' : 'Manager không duyệt yêu cầu hủy')
  notifyCustomer(
    data,
    ticket,
    actor.now,
    approve ? 'Yêu cầu hủy phiếu đã được duyệt.' : 'Yêu cầu hủy phiếu không được duyệt.',
  )
}

export function commentMission(data: RequestsData, actor: Actor, code: string, text: string, internal = false) {
  const ticket = find(data, code)
  allow(ticket, actor, 'comment')
  ticket.messages.push({
    at: actor.now,
    actor: actor.name,
    text: requireText(text, 'Vui lòng nhập nội dung trao đổi'),
    ...(internal && { internal }),
  })
  ticket.updatedAt = actor.now
}
