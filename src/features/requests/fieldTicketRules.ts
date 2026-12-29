import { measurePolygon, validatePolygon } from '@/features/operations/geometry'
import { addDocuments } from './documentRules'
import {
  closedStatuses,
  nextCode,
  notifyStaff,
  ownFields,
  requireOwn,
  requireStatus,
  requireText,
  RuleError,
} from './ticketRules'
import type { Actor } from './ticketRules'
import type { FieldProposal, FieldRecord, FieldTicket, FieldTicketInput, RequestsData } from './types'

export const titleMax = 160
export const reasonMax = 500

export const emptyProposal = (): FieldProposal => ({
  name: '',
  address: '',
  areaMode: 'DRAW',
  polygon: [],
  kmlName: '',
  areaHa: '',
  note: '',
  reason: '',
})

/** Sửa cánh đồng thì điền sẵn thông tin đang có để khách chỉ đổi phần cần đổi. */
export const proposalFromField = (field: FieldRecord): FieldProposal => ({
  ...emptyProposal(),
  name: field.name,
  address: field.address,
  areaMode: field.polygon.length ? 'DRAW' : 'AREA',
  polygon: field.polygon,
  areaHa: field.polygon.length ? '' : String(field.areaHa),
})

export function proposedArea(proposal: FieldProposal) {
  if (proposal.drawing) return null
  if (proposal.areaMode !== 'AREA') return proposal.polygon.length >= 3 ? measurePolygon(proposal.polygon).area : null
  const area = Number(proposal.areaHa.replace(',', '.'))
  return proposal.areaHa.trim() && Number.isFinite(area) && area > 0 ? area : null
}

export type FieldTicketErrors = Partial<
  Record<'title' | 'action' | 'field' | 'name' | 'address' | 'area' | 'reason' | 'attachments', string>
>

/** Cần giấy tờ đất khi thêm cánh đồng, hoặc khi sửa mà đổi ranh giới hay diện tích. Cùng luật với BE. */
export function needsLandDocument({ action, proposal }: FieldTicketInput, field?: FieldRecord) {
  if (action === 'ADD_FIELD') return true
  if (action !== 'EDIT_FIELD' || !field) return false
  if (proposal.areaMode !== 'AREA')
    return proposal.polygon.length > 0 && JSON.stringify(proposal.polygon) !== JSON.stringify(field.polygon)
  return field.polygon.length > 0 || proposedArea(proposal) !== field.areaHa
}

/** Lưu nháp chỉ cần tên phiếu và hành động; gửi phiếu thì kiểm tra đủ. */
export function fieldTicketErrors(input: FieldTicketInput, submit: boolean, field?: FieldRecord): FieldTicketErrors {
  const { proposal, action } = input
  const errors: FieldTicketErrors = {}
  if (!input.title.trim()) errors.title = 'Vui lòng nhập Tên phiếu'
  else if (input.title.trim().length > titleMax) errors.title = `Tên phiếu dài tối đa ${titleMax} ký tự`
  if (!action) errors.action = 'Vui lòng chọn Hành động'
  if (proposal.reason.trim().length > reasonMax) errors.reason = `Lý do ngưng dài tối đa ${reasonMax} ký tự`
  if (proposal.drawing && action !== 'DEACTIVATE_FIELD') errors.area = 'Bấm điểm 1 để khép ranh giới trước khi lưu.'
  if (!submit || !action) return errors
  if (action !== 'ADD_FIELD' && !input.fieldId) errors.field = 'Vui lòng chọn Cánh đồng'
  if (action === 'DEACTIVATE_FIELD') {
    if (!proposal.reason.trim()) errors.reason = 'Vui lòng nhập Lý do ngưng'
    return errors
  }
  if (!proposal.name.trim()) errors.name = 'Vui lòng nhập Tên cánh đồng'
  if (!errors.area && proposal.areaMode !== 'AREA' && proposal.polygon.length) {
    const problem = validatePolygon(proposal.polygon)
    if (problem) errors.area = problem
  }
  if (!errors.area && proposedArea(proposal) === null) errors.area = 'Cần nhập diện tích hoặc ranh giới cánh đồng'
  if (input.attachments?.length === 0 && needsLandDocument(input, field))
    errors.attachments = 'Vui lòng đính kèm giấy tờ đất'
  return errors
}

function checkInput(data: RequestsData, input: FieldTicketInput, customerId: string, submit: boolean) {
  const field = ownFields(data, customerId).find((item) => item.id === input.fieldId)
  const [error] = Object.values(fieldTicketErrors(input, submit, field))
  if (error) throw new RuleError(error)
  if (!input.fieldId) return
  if (!field?.active) throw new RuleError('Chỉ chọn được cánh đồng đang sử dụng của bạn.')
}

const log = (ticket: FieldTicket, actor: Actor, label: string) => {
  ticket.history.push({ at: actor.now, actor: actor.name, label, status: ticket.status })
  ticket.updatedAt = actor.now
}

const own = (data: RequestsData, actor: Actor, code: string) => requireOwn(data.fieldTickets, actor.customerId, code)

/** Tạo hoặc cập nhật bản nháp, trả về mã phiếu. Mã cấp ở lần lưu đầu tiên và không đổi. */
export function saveFieldDraft(data: RequestsData, actor: Actor, code: string | null, input: FieldTicketInput) {
  checkInput(data, input, actor.customerId, false)
  const content = structuredClone({
    title: input.title.trim(),
    action: input.action,
    fieldId: input.action === 'ADD_FIELD' ? null : input.fieldId,
    proposal: input.proposal,
    // Phiếu ngưng không kèm giấy tờ đất.
    ...(input.attachments && { attachments: input.action === 'DEACTIVATE_FIELD' ? [] : input.attachments }),
  })
  if (code) {
    const ticket = own(data, actor, code)
    requireStatus(ticket.status, ['DRAFT'])
    Object.assign(ticket, content, { updatedAt: actor.now })
    return code
  }
  const codes = data.fieldTickets.map((ticket) => ticket.code)
  const ticket: FieldTicket = {
    ...content,
    code: nextCode(codes, `FT-${actor.now.slice(0, 4)}-`, 4),
    customerId: actor.customerId,
    status: 'DRAFT',
    manager: null,
    accepted: false,
    assignee: 'customer',
    handler: null,
    done: '',
    needPhase: null,
    needs: '',
    decisionReason: '',
    reopenReason: '',
    result: '',
    resultVersion: 0,
    history: [],
    messages: [],
    submittedAt: null,
    updatedAt: actor.now,
  }
  log(ticket, actor, 'Tạo bản nháp')
  data.fieldTickets.unshift(ticket)
  return ticket.code
}

export function submitFieldTicket(data: RequestsData, actor: Actor, code: string | null, input: FieldTicketInput) {
  checkInput(data, input, actor.customerId, true)
  const savedCode = saveFieldDraft(data, actor, code, input)
  const ticket = own(data, actor, savedCode)
  ticket.status = 'SUBMITTED'
  ticket.assignee = null
  ticket.submittedAt = actor.now
  // Gửi thẳng thì phiếu chưa từng là bản nháp.
  if (!code) ticket.history = []
  log(ticket, actor, 'Khách gửi phiếu')
  return savedCode
}

/** Trả lời yêu cầu bổ sung trước khi Manager tiếp nhận. */
export function supplementFieldTicket(
  data: RequestsData,
  actor: Actor,
  code: string,
  text: string,
  files: string[] = [],
) {
  const ticket = own(data, actor, code)
  requireStatus(ticket.status, ['NEEDS_INFO'])
  if (ticket.needPhase !== 'pre') throw new RuleError('Phiếu này đang chờ xác nhận thay đổi, không phải bổ sung.')
  ticket.messages.push({ at: actor.now, actor: actor.name, text: requireText(text, 'Vui lòng nhập nội dung bổ sung') })
  addDocuments(ticket, files)
  ticket.status = 'SUBMITTED'
  ticket.assignee = null
  ticket.needPhase = null
  log(ticket, actor, 'Khách gửi bổ sung')
  notifyStaff(data, ticket, actor, 'Khách đã bổ sung thông tin.', ticket.handler ?? ticket.manager)
}

/** Đồng ý thay đổi Manager đề xuất sau khi đã tiếp nhận. */
export function confirmFieldChange(data: RequestsData, actor: Actor, code: string) {
  const ticket = own(data, actor, code)
  requireStatus(ticket.status, ['NEEDS_INFO'])
  if (ticket.needPhase !== 'post') throw new RuleError('Phiếu này đang chờ bổ sung, không phải xác nhận thay đổi.')
  ticket.status = 'IN_PROGRESS'
  ticket.assignee = 'manager'
  ticket.handler ??= ticket.manager
  ticket.needPhase = null
  log(ticket, actor, 'Khách xác nhận thay đổi')
  notifyStaff(data, ticket, actor, 'Khách đã xác nhận thay đổi.', ticket.handler)
}

export const pendingFieldAddition = (ticket: FieldTicket) => ticket.action === 'ADD_FIELD' && !ticket.fieldId

function createApprovedField(data: RequestsData, ticket: FieldTicket, actor: Actor) {
  const proposal = ticket.proposal
  const area = proposedArea(proposal)
  if (!area || proposal.drawing) throw new RuleError('Ranh giới hoặc diện tích chưa hợp lệ.')
  const polygon = proposal.areaMode === 'AREA' ? [] : proposal.polygon
  const field: FieldRecord = {
    id: nextCode(
      data.fields.map((item) => item.id),
      'CD-',
      3,
    ),
    customerId: ticket.customerId,
    name: proposal.name.trim(),
    address: proposal.address.trim(),
    areaHa: Math.round(area * 100) / 100,
    polygon,
    pin: null,
    active: true,
    source: polygon.length ? (proposal.areaMode === 'KML' ? 'KML' : 'DRAW') : undefined,
    changes: [{ at: actor.now, actor: actor.name, text: `Đồng ý tạo cánh đồng theo phiếu ${ticket.code}` }],
  }
  data.fields.push(field)
  ticket.fieldId = field.id
  ticket.done = `Đã thêm cánh đồng ${field.name}`
}

export function closeFieldTicket(data: RequestsData, actor: Actor, code: string) {
  const ticket = own(data, actor, code)
  requireStatus(ticket.status, ['RESOLVED'])
  if (pendingFieldAddition(ticket) && ticket.createOnClose) createApprovedField(data, ticket, actor)
  ticket.status = 'CLOSED'
  ticket.assignee = null
  log(ticket, actor, 'Khách đồng ý và đóng phiếu')
}

export function reopenFieldTicket(data: RequestsData, actor: Actor, code: string, reason: string) {
  const ticket = own(data, actor, code)
  requireStatus(ticket.status, ['RESOLVED'])
  ticket.reopenReason = requireText(reason, 'Vui lòng nhập lý do yêu cầu xử lý lại')
  ticket.status = 'RE_OPEN'
  ticket.assignee = 'manager'
  ticket.handler ??= ticket.manager
  log(ticket, actor, 'Khách yêu cầu xử lý lại')
  notifyStaff(data, ticket, actor, 'Khách yêu cầu xử lý lại.', ticket.handler)
}

export const canCommentFieldTicket = (ticket: FieldTicket) =>
  ticket.status !== 'DRAFT' && !closedStatuses.includes(ticket.status)

/** Trao đổi không làm đổi trạng thái phiếu. */
export function commentFieldTicket(data: RequestsData, actor: Actor, code: string, text: string) {
  const ticket = own(data, actor, code)
  if (!canCommentFieldTicket(ticket)) throw new RuleError('Phiếu đã kết thúc nên không gửi thêm trao đổi được.')
  ticket.messages.push({ at: actor.now, actor: actor.name, text: requireText(text, 'Vui lòng nhập nội dung trao đổi') })
  ticket.updatedAt = actor.now
}
