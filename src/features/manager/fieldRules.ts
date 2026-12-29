import { messageLabels } from '@/features/requests/labels'
import {
  emptyProposal,
  fieldTicketErrors,
  pendingFieldAddition,
  proposedArea,
  saveFieldDraft,
  submitFieldTicket,
} from '@/features/requests/fieldTicketRules'
import type { Actor } from '@/features/requests/ticketRules'
import { closedStatuses, nextCode, requireText, RuleError } from '@/features/requests/ticketRules'
import type { FieldProposal, FieldRecord, FieldTicket, FieldTicketInput, RequestsData } from '@/features/requests/types'
import { canReview, isMine, notifyCustomer, record, requireTicket, resultReason } from './common'
import { canHandOver } from './handOver'
import { allLogs, markForReview } from './planning'

const find = (data: RequestsData, code: string) => requireTicket(data.fieldTickets, code)

/* ---- Phiếu cánh đồng ---- */

export function managerFieldActions(ticket: FieldTicket, me: string) {
  const { status } = ticket
  const mine = isMine(ticket, me)
  const pendingAdd = pendingFieldAddition(ticket)
  const inProgress = mine && status === 'IN_PROGRESS'
  return {
    edit: status === 'DRAFT' && ticket.createdBy === me,
    review: canReview(ticket, me),
    accept: mine && status === 'UNDER_REVIEW',
    reject: mine && status === 'UNDER_REVIEW',
    askInfo: mine && status === 'UNDER_REVIEW',
    perform: inProgress && !pendingAdd && !ticket.done,
    resolve: inProgress && (pendingAdd || !!ticket.done),
    correct: inProgress && (pendingAdd || !!ticket.done) && ticket.action !== 'DEACTIVATE_FIELD',
    // Máy chủ không cho đổi đề xuất hay hủy phiếu khi cánh đồng đã được cập nhật.
    askConfirm: inProgress && !(ticket.remote && ticket.done),
    handOver: canHandOver(ticket, me),
    cancel: inProgress && !(ticket.remote && ticket.done),
    restart: mine && status === 'RE_OPEN',
    comment: status !== 'DRAFT' && !closedStatuses.includes(status),
  }
}

export type ManagerFieldAction = keyof ReturnType<typeof managerFieldActions>

function allow(ticket: FieldTicket, actor: Actor, action: ManagerFieldAction) {
  if (!managerFieldActions(ticket, actor.name)[action])
    throw new RuleError('Phiếu đã đổi trạng thái hoặc đang do người khác xử lý.')
}

export function reviewFieldTicket(data: RequestsData, actor: Actor, code: string) {
  const ticket = find(data, code)
  allow(ticket, actor, 'review')
  ticket.status = 'UNDER_REVIEW'
  ticket.assignee = 'manager'
  ticket.handler = actor.name
  record(ticket, actor, 'Manager mở phiếu')
}

export function acceptFieldTicket(data: RequestsData, actor: Actor, code: string) {
  const ticket = find(data, code)
  allow(ticket, actor, 'accept')
  ticket.status = 'IN_PROGRESS'
  ticket.accepted = true
  ticket.manager = actor.name
  record(ticket, actor, 'Manager tiếp nhận')
  notifyCustomer(data, ticket, actor.now, 'Phiếu cánh đồng đã được tiếp nhận.')
}

export function rejectFieldTicket(data: RequestsData, actor: Actor, code: string, reason: string) {
  const ticket = find(data, code)
  allow(ticket, actor, 'reject')
  ticket.decisionReason = requireText(reason, 'Vui lòng nhập lý do từ chối')
  ticket.status = 'REJECTED'
  ticket.assignee = null
  record(ticket, actor, 'Manager từ chối')
  notifyCustomer(data, ticket, actor.now, 'Phiếu cánh đồng không được tiếp nhận.')
}

function sendToCustomer(data: RequestsData, ticket: FieldTicket, actor: Actor, phase: 'pre' | 'post', text: string) {
  ticket.needs = requireText(text, 'Vui lòng nhập nội dung gửi khách')
  if (phase === 'pre')
    ticket.messages.push({
      at: actor.now,
      actor: actor.name,
      text: ticket.needs,
      label: messageLabels.REQUEST_INFORMATION,
    })
  ticket.needPhase = phase
  ticket.status = 'NEEDS_INFO'
  ticket.assignee = 'customer'
  record(ticket, actor, phase === 'pre' ? 'Manager yêu cầu bổ sung' : 'Manager gửi khách xác nhận thay đổi')
  notifyCustomer(
    data,
    ticket,
    actor.now,
    phase === 'pre' ? 'Manager cần bạn bổ sung thông tin.' : 'Manager cần bạn xác nhận thay đổi.',
  )
}

export function askFieldInfo(data: RequestsData, actor: Actor, code: string, text: string) {
  const ticket = find(data, code)
  allow(ticket, actor, 'askInfo')
  sendToCustomer(data, ticket, actor, 'pre', text)
}

export function askFieldConfirm(data: RequestsData, actor: Actor, code: string, text: string) {
  const ticket = find(data, code)
  allow(ticket, actor, 'askConfirm')
  sendToCustomer(data, ticket, actor, 'post', text)
}

export function resolveFieldTicket(
  data: RequestsData,
  actor: Actor,
  code: string,
  level: string,
  text: string,
  reason = '',
) {
  const ticket = find(data, code)
  allow(ticket, actor, 'resolve')
  const content = `${level}. ${requireText(text, 'Vui lòng nhập nội dung kết quả')}`
  const why = resultReason(level, reason)
  ticket.createOnClose = pendingFieldAddition(ticket) && level === 'Hoàn tất'
  ticket.result = why ? `${content}\nLý do: ${why}` : content
  ticket.resultVersion += 1
  ticket.status = 'RESOLVED'
  ticket.assignee = 'customer'
  record(ticket, actor, `Manager xác nhận kết quả (phiên bản ${ticket.resultVersion})`)
  notifyCustomer(data, ticket, actor.now, 'Phiếu cánh đồng đã có kết quả, chờ bạn xác nhận.')
}

export function cancelFieldTicket(data: RequestsData, actor: Actor, code: string, reason: string) {
  const ticket = find(data, code)
  allow(ticket, actor, 'cancel')
  ticket.decisionReason = requireText(reason, 'Vui lòng nhập lý do hủy')
  ticket.status = 'CANCELLED'
  ticket.assignee = null
  record(ticket, actor, 'Manager hủy phiếu')
  notifyCustomer(data, ticket, actor.now, 'Manager đã hủy phiếu cánh đồng.')
}

export function restartFieldTicket(data: RequestsData, actor: Actor, code: string) {
  const ticket = find(data, code)
  allow(ticket, actor, 'restart')
  ticket.status = 'IN_PROGRESS'
  // Cánh đồng đã ngưng thì không còn gì để làm lại, chỉ cần gửi lại kết quả.
  const stopped = data.fields.find((field) => field.id === ticket.fieldId)?.active === false
  if (!(ticket.action === 'DEACTIVATE_FIELD' && stopped)) ticket.done = ''
  record(ticket, actor, 'Manager bắt đầu xử lý lại')
}

export function commentAsManager(data: RequestsData, actor: Actor, code: string, text: string, internal = false) {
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

/** Lập phiếu thay khách: phiếu vẫn thuộc về khách, chỉ ghi thêm ai là người lập. */
export function saveTicketForCustomer(
  data: RequestsData,
  actor: Actor,
  customerId: string,
  code: string | null,
  input: FieldTicketInput,
  submit: boolean,
) {
  if (!data.customers.some((customer) => customer.id === customerId)) throw new RuleError('Vui lòng chọn khách hàng')
  const owner = { ...actor, customerId }
  const existing = code ? find(data, code) : null
  if (existing) allow(existing, actor, 'edit')
  const saved = (submit ? submitFieldTicket : saveFieldDraft)(data, owner, code, input)
  const ticket = find(data, saved)
  ticket.createdBy = actor.name
  if (submit) {
    ticket.history[ticket.history.length - 1].label = 'Manager gửi phiếu thay khách'
    notifyCustomer(data, ticket, actor.now, 'Manager đã lập một phiếu cánh đồng thay bạn.')
  }
  return saved
}

/* ---- Cánh đồng ---- */

export interface FieldInput {
  customerId: string
  proposal: FieldProposal
  description: string
  latitude: string
  longitude: string
}

/** Mỗi lần đổi cánh đồng phải có căn cứ: mã phiếu đang xử lý hoặc lý do. */
export interface ChangeBasis {
  ticketCode: string
  reason: string
}

export const flyingOver = (data: RequestsData, fieldId: string) =>
  data.missionTickets.find(
    (ticket) => ticket.terms.fieldId === fieldId && ticket.logs.some((log) => log.status === 'IN_FLIGHT'),
  )

/** Nhiệm vụ có chuyến chưa bay trên cánh đồng, sẽ cần đánh giá lại khi cánh đồng thay đổi. */
export const plannedOver = (data: RequestsData, fieldId: string) =>
  data.missionTickets.filter(
    (ticket) => ticket.terms.fieldId === fieldId && ticket.logs.some((log) => log.status === 'PLANNED'),
  )

/** Phiếu dùng làm căn cứ được: của đúng khách, đang xử lý, do chính người này giữ. */
export const basisTickets = (data: RequestsData, customerId: string, me: string) =>
  data.fieldTickets.filter(
    (ticket) =>
      ticket.customerId === customerId &&
      ticket.status === 'IN_PROGRESS' &&
      isMine(ticket, me) &&
      (pendingFieldAddition(ticket) || !ticket.remote || !!ticket.done),
  )

/** Các chuyến bay trên cánh đồng, dùng khi cánh đồng thay đổi. */
const logsOver = (data: RequestsData, fieldId: string) =>
  allLogs(data).filter(({ ticket }) => ticket.terms.fieldId === fieldId)

/** Phiếu này có dùng để sửa đúng cánh đồng đó (hoặc thêm mới khi `id` rỗng) hay không. */
export const ticketFits = (ticket: FieldTicket, id: string | null) =>
  id ? ticket.action !== 'DEACTIVATE_FIELD' && ticket.fieldId === id : ticket.action === 'ADD_FIELD' && !ticket.fieldId

function readBasis(data: RequestsData, actor: Actor, customerId: string, basis: ChangeBasis) {
  const reason = basis.reason.trim()
  if (!basis.ticketCode && !reason) throw new RuleError('Hãy chọn mã phiếu hoặc nhập lý do')
  if (!basis.ticketCode) return { ticket: null, text: reason }
  const ticket = basisTickets(data, customerId, actor.name).find((item) => item.code === basis.ticketCode)
  if (!ticket) throw new RuleError('Phiếu này không còn ở trạng thái đang xử lý của bạn.')
  return { ticket, text: [ticket.code, reason].filter(Boolean).join(' · ') }
}

function finish(ticket: FieldTicket | null, actor: Actor, done: string) {
  if (!ticket) return
  ticket.done = done
  record(ticket, actor, done)
}

function parsePin(input: FieldInput): FieldRecord['pin'] {
  if (!input.latitude.trim() && !input.longitude.trim()) return null
  const latitude = Number(input.latitude.replace(',', '.'))
  const longitude = Number(input.longitude.replace(',', '.'))
  if (!input.latitude.trim() || !(Math.abs(latitude) <= 90)) throw new RuleError('Vĩ độ phải từ -90 đến 90')
  if (!input.longitude.trim() || !(Math.abs(longitude) <= 180)) throw new RuleError('Kinh độ phải từ -180 đến 180')
  return [longitude, latitude]
}

export function saveField(
  data: RequestsData,
  actor: Actor,
  id: string | null,
  input: FieldInput,
  basis: ChangeBasis,
): string {
  const { proposal } = input
  const customer = data.customers.find((item) => item.id === input.customerId)
  if (!customer) throw new RuleError('Vui lòng chọn khách sở hữu')
  const [problem] = Object.values(fieldTicketErrors({ title: 'x', action: 'ADD_FIELD', fieldId: null, proposal }, true))
  if (problem) throw new RuleError(problem)
  const { ticket, text } = readBasis(data, actor, input.customerId, basis)
  if (ticket && !ticketFits(ticket, id))
    throw new RuleError('Phiếu này yêu cầu việc khác, không dùng cho thao tác này được.')
  if (ticket && pendingFieldAddition(ticket)) {
    if (!proposal.address.trim()) throw new RuleError('Vui lòng nhập địa chỉ cánh đồng')
    ticket.proposal = { ...proposal }
    record(ticket, actor, 'Đã lưu đề xuất cánh đồng để gửi khách duyệt')
    return ticket.code
  }
  const polygon = proposal.areaMode === 'AREA' ? [] : proposal.polygon
  const pin = polygon.length ? null : parsePin(input)
  const areaHa = Math.round(proposedArea(proposal)! * 100) / 100
  const existing = id ? data.fields.find((field) => field.id === id) : undefined
  if (id && !existing?.active) throw new RuleError('Cánh đồng này không còn sử dụng nên không sửa được.')
  // Có ranh giới thì diện tích đi theo ranh giới, nên chỉ so diện tích khi cánh đồng chưa có bản vẽ.
  const sameShape = !!existing && JSON.stringify(existing.polygon) === JSON.stringify(polygon)
  const boundaryChanged = !!existing && (!sameShape || (!polygon.length && existing.areaHa !== areaHa))
  if (existing && boundaryChanged && flyingOver(data, existing.id))
    throw new RuleError('Đang có chuyến bay trên cánh đồng này nên chưa đổi được ranh giới hoặc diện tích.')
  const content = {
    customerId: input.customerId,
    name: proposal.name.trim(),
    address: proposal.address.trim(),
    description: input.description.trim(),
    polygon,
    // Sửa tên hay địa chỉ thì giữ nguyên diện tích đã xác minh, không tính lại từ bản vẽ.
    areaHa: sameShape && polygon.length ? existing.areaHa : areaHa,
    pin,
    source: polygon.length ? (proposal.areaMode === 'KML' ? ('KML' as const) : ('DRAW' as const)) : undefined,
  }
  const field: FieldRecord = existing ?? {
    ...content,
    id: nextCode(
      data.fields.map((item) => item.id),
      'CD-',
      3,
    ),
    active: true,
  }
  const pinMoved = !!existing && JSON.stringify(existing.pin) !== JSON.stringify(pin)
  if (sameShape) content.source = existing.source
  Object.assign(field, content)
  if (!existing) data.fields.push(field)
  const done = `${existing ? 'Đã cập nhật' : 'Đã thêm'} cánh đồng ${field.name} (${field.areaHa.toFixed(1)} ha)`
  field.changes = [{ at: actor.now, actor: actor.name, text: `${done}. Căn cứ: ${text}` }, ...(field.changes ?? [])]
  if (ticket && !existing) ticket.fieldId = field.id
  if (boundaryChanged || pinMoved)
    markForReview(data, actor, logsOver(data, field.id), `Ranh giới hoặc diện tích ${field.name} vừa thay đổi.`)
  finish(ticket, actor, done)
  return field.id
}

export function deactivateField(data: RequestsData, actor: Actor, id: string, basis: ChangeBasis) {
  const field = data.fields.find((item) => item.id === id)
  if (!field?.active) throw new RuleError('Cánh đồng này đã ngưng sử dụng.')
  const flying = flyingOver(data, id)
  if (flying) throw new RuleError(`Nhiệm vụ ${flying.code} đang bay trên cánh đồng này. Chờ chuyến bay kết thúc.`)
  const { ticket, text } = readBasis(data, actor, field.customerId, basis)
  if (ticket && (ticket.action !== 'DEACTIVATE_FIELD' || ticket.fieldId !== id))
    throw new RuleError('Phiếu này yêu cầu việc khác, không dùng cho thao tác này được.')
  field.active = false
  markForReview(data, actor, logsOver(data, id), `${field.name} đã ngưng sử dụng.`)
  const done = `Đã ngưng cánh đồng ${field.name}`
  field.changes = [{ at: actor.now, actor: actor.name, text: `${done}. Căn cứ: ${text}` }, ...(field.changes ?? [])]
  finish(ticket, actor, done)
}

export const emptyFieldInput = (customerId = ''): FieldInput => ({
  customerId,
  proposal: emptyProposal(),
  description: '',
  latitude: '',
  longitude: '',
})
