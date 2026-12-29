import { formatDay, pastSlotProblem, vnDate } from './dates'
import { addDocuments } from './documentRules'
import { messageLabels } from './labels'
import { nextCode, notifyStaff, ownFields, requireOwn, requireStatus, requireText, RuleError } from './ticketRules'
import type { Actor } from './ticketRules'
import { amountKeys, extraLabels } from './missionTypes'
import type { ExtraKey, MissionInput, MissionTerms, MissionTicket, RequestsData, TicketStatus } from './types'

export const emptyTerms = (): MissionTerms => ({
  type: null,
  fieldId: null,
  date: '',
  shift: null,
  crop: '',
  purpose: '',
  sprayVolumeL: '',
  waterVolumeL: '',
  output: '',
  summary: '',
})

export type MissionErrors = Partial<Record<'title' | keyof MissionTerms | ExtraKey, string>>

const positive = (value: string) => Number(value.replace(',', '.')) > 0

/**
 * Lưu nháp chỉ cần tên phiếu và loại nhiệm vụ; rà soát để gửi thì kiểm tra đủ.
 * `sentDate` là ngày trên phiếu đã gửi: khách không đổi ngày thì không bắt chọn lại dù ngày đã qua.
 */
export function missionErrors(
  { title, terms }: MissionInput,
  submit: boolean,
  now = new Date(),
  sentDate?: string,
): MissionErrors {
  const errors: MissionErrors = {}
  if (!title.trim()) errors.title = 'Vui lòng nhập Tên phiếu'
  if (!terms.type) errors.type = 'Vui lòng chọn Loại nhiệm vụ'
  if (!submit) return errors
  if (!terms.fieldId) errors.fieldId = 'Vui lòng chọn Cánh đồng'
  const past = terms.date ? pastSlotProblem(terms.date, terms.shift, now) : 'Vui lòng chọn Ngày mong muốn'
  if (past && !(terms.date && terms.date === sentDate)) errors.date = past
  if (!terms.shift) errors.shift = 'Vui lòng chọn Khung giờ'
  if (terms.type && !terms.purpose.trim()) errors.purpose = 'Vui lòng nhập Mục đích'
  if (terms.type === 'SPRAY' || terms.type === 'IRRIGATE') {
    if (!terms.crop.trim()) errors.crop = 'Vui lòng nhập Cây trồng'
  }
  if (terms.type === 'SPRAY' && !positive(terms.sprayVolumeL))
    errors.sprayVolumeL = 'Lượng dung dịch phải lớn hơn 0 lít'
  if (terms.type === 'IRRIGATE' && !positive(terms.waterVolumeL)) errors.waterVolumeL = 'Lượng nước phải lớn hơn 0 lít'
  if (terms.type === 'SURVEY' && !terms.output.trim()) errors.output = 'Vui lòng nhập Kết quả mong muốn'
  for (const key of terms.extraKeys ?? []) {
    const value = terms.extras?.[key] ?? ''
    if (amountKeys.includes(key) ? !positive(value) : !value.trim())
      errors[key] = amountKeys.includes(key)
        ? `${extraLabels[key]} phải lớn hơn 0`
        : `Vui lòng nhập ${extraLabels[key]}`
  }
  if (!terms.summary.trim()) errors.summary = 'Vui lòng nhập Nội dung yêu cầu'
  return errors
}

/** Bỏ những ô không thuộc loại nhiệm vụ đang chọn để không gửi kèm dữ liệu thừa. */
export function cleanTerms(terms: MissionTerms): MissionTerms {
  const survey = terms.type === 'SURVEY'
  return {
    ...terms,
    crop: survey ? '' : terms.crop.trim(),
    purpose: terms.purpose.trim(),
    sprayVolumeL: terms.type === 'SPRAY' ? terms.sprayVolumeL.trim() : '',
    waterVolumeL: terms.type === 'IRRIGATE' ? terms.waterVolumeL.trim() : '',
    output: survey ? terms.output.trim() : '',
    summary: terms.summary.trim(),
  }
}

function checkInput(data: RequestsData, input: MissionInput, actor: Actor, submit: boolean, sentDate?: string) {
  const [error] = Object.values(missionErrors(input, submit, new Date(actor.now), sentDate))
  if (error) throw new RuleError(error)
  if (!input.terms.fieldId) return
  const field = ownFields(data, actor.customerId).find((item) => item.id === input.terms.fieldId)
  if (!field?.active) throw new RuleError('Chỉ chọn được cánh đồng đang sử dụng của bạn.')
}

const log = (ticket: MissionTicket, actor: Actor, label: string) => {
  ticket.history.push({ at: actor.now, actor: actor.name, label, status: ticket.status })
  ticket.updatedAt = actor.now
}

const own = (data: RequestsData, actor: Actor, code: string) => requireOwn(data.missionTickets, actor.customerId, code)

export function saveMissionDraft(data: RequestsData, actor: Actor, code: string | null, input: MissionInput) {
  checkInput(data, input, actor, false)
  const content = {
    title: input.title.trim(),
    terms: cleanTerms(input.terms),
    attachments: [...(input.attachments ?? [])],
  }
  if (code) {
    const ticket = own(data, actor, code)
    requireStatus(ticket.status, ['DRAFT'])
    Object.assign(ticket, content, { updatedAt: actor.now })
    return code
  }
  const codes = data.missionTickets.map((ticket) => ticket.code)
  const ticket: MissionTicket = {
    ...content,
    code: nextCode(codes, 'S8-', 3),
    customerId: actor.customerId,
    status: 'DRAFT',
    manager: null,
    accepted: false,
    assignee: 'customer',
    handler: null,
    planDraft: null,
    version: 1,
    pending: null,
    requested: '',
    changes: [],
    cancelRequest: null,
    cancelReason: '',
    results: [],
    logs: [],
    history: [],
    messages: [],
    submittedAt: null,
    updatedAt: actor.now,
  }
  log(ticket, actor, 'Tạo bản nháp')
  data.missionTickets.unshift(ticket)
  return ticket.code
}

const sentNow = ({ title, terms }: MissionTicket, at: string) => ({ at, title, terms: structuredClone(terms) })

export function submitMissionTicket(data: RequestsData, actor: Actor, code: string | null, input: MissionInput) {
  checkInput(data, input, actor, true)
  const savedCode = saveMissionDraft(data, actor, code, input)
  const ticket = own(data, actor, savedCode)
  ticket.status = 'SUBMITTED'
  ticket.assignee = 'manager'
  ticket.submittedAt = actor.now
  ticket.sent = [sentNow(ticket, actor.now)]
  // Gửi thẳng thì phiếu chưa từng là bản nháp.
  if (!code) ticket.history = []
  log(ticket, actor, 'Khách gửi phiếu')
  return savedCode
}

const cancelPending = (ticket: MissionTicket) => ticket.cancelRequest?.status === 'PENDING'

function requireNoPendingCancel(ticket: MissionTicket) {
  if (cancelPending(ticket))
    throw new RuleError('Phiếu đang chờ Manager duyệt yêu cầu hủy nên chưa làm được việc khác.')
}

const awaitsCustomer = (ticket: MissionTicket, status: TicketStatus) =>
  ticket.status === status && ticket.assignee === 'customer' && !cancelPending(ticket)

/** Những việc khách được làm trên phiếu lúc này. Màn hình và rule cùng dùng một nguồn. */
export function missionActions(ticket: MissionTicket) {
  return {
    edit: ticket.status === 'DRAFT',
    supplement: awaitsCustomer(ticket, 'NEEDS_INFO') && ticket.pending === 'supplement',
    /** Tiếp nhận rồi thì nội dung chỉ đổi qua đề xuất của Manager. */
    revise: awaitsCustomer(ticket, 'NEEDS_INFO') && ticket.pending === 'supplement' && !ticket.accepted,
    respondChange: awaitsCustomer(ticket, 'NEEDS_INFO') && ticket.pending === 'change',
    decideResult: awaitsCustomer(ticket, 'RESOLVED'),
    cancel: !ticket.accepted && ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'NEEDS_INFO'].includes(ticket.status),
    requestCancel:
      ticket.accepted && !cancelPending(ticket) && ['IN_PROGRESS', 'NEEDS_INFO', 'RE_OPEN'].includes(ticket.status),
    comment: ticket.assignee === 'customer' && ['NEEDS_INFO', 'RESOLVED'].includes(ticket.status),
  }
}

export function supplementMissionTicket(
  data: RequestsData,
  actor: Actor,
  code: string,
  text: string,
  files: string[] = [],
) {
  const ticket = own(data, actor, code)
  requireNoPendingCancel(ticket)
  if (!missionActions(ticket).supplement) throw new RuleError('Phiếu này không chờ bạn bổ sung thông tin.')
  ticket.messages.push({ at: actor.now, actor: actor.name, text: requireText(text, 'Vui lòng nhập nội dung bổ sung') })
  addDocuments(ticket, files)
  ticket.status = ticket.accepted ? 'IN_PROGRESS' : 'SUBMITTED'
  ticket.assignee = 'manager'
  ticket.handler ??= ticket.manager
  ticket.pending = null
  log(ticket, actor, 'Khách gửi bổ sung thông tin')
  notifyStaff(data, ticket, actor, 'Khách đã bổ sung thông tin.', ticket.handler)
}

/** Bổ sung kèm sửa các ô của phiếu, chỉ trước khi Manager tiếp nhận. Bản đã gửi trước đó được giữ lại. */
export function reviseMissionTicket(data: RequestsData, actor: Actor, code: string, input: MissionInput, text: string) {
  const ticket = own(data, actor, code)
  requireNoPendingCancel(ticket)
  if (!missionActions(ticket).revise) throw new RuleError('Phiếu này không còn sửa được. Hãy tải lại trang.')
  checkInput(data, input, actor, true, ticket.terms.date)
  requireText(text, 'Vui lòng nhập nội dung bổ sung')
  const before = ticket.sent ?? [sentNow(ticket, ticket.submittedAt ?? ticket.updatedAt)]
  Object.assign(ticket, { title: input.title.trim(), terms: cleanTerms(input.terms) })
  ticket.sent = [...before, sentNow(ticket, actor.now)]
  supplementMissionTicket(data, actor, code, text, input.attachments)
}

function pendingChange(ticket: MissionTicket, version: number) {
  requireNoPendingCancel(ticket)
  const change = ticket.changes.find((item) => item.version === version && item.status === 'PENDING')
  if (!missionActions(ticket).respondChange || !change)
    throw new RuleError('Đề xuất này không còn hiệu lực. Hãy mở bản mới nhất của phiếu.')
  return change
}

/** Đồng ý: áp dụng nội dung mới, tăng phiên bản và giao lại cho Manager. */
export function approveChange(data: RequestsData, actor: Actor, code: string, version: number) {
  const ticket = own(data, actor, code)
  const change = pendingChange(ticket, version)
  change.status = 'APPROVED'
  change.respondedAt = actor.now
  change.previous = structuredClone({ version: ticket.version, terms: ticket.terms })
  ticket.terms = structuredClone(change.terms)
  ticket.version = change.version
  ticket.status = 'IN_PROGRESS'
  ticket.assignee = 'manager'
  ticket.handler ??= ticket.manager
  ticket.pending = null
  log(ticket, actor, `Khách đồng ý thay đổi (phiên bản ${change.version})`)
  notifyStaff(data, ticket, actor, 'Khách đồng ý thay đổi, bạn lập kế hoạch tiếp.', ticket.handler)
}

export interface ChangeRevision {
  date: string
  shift: MissionTerms['shift']
  content: string
  reason: string
}

/** Yêu cầu chỉnh lại: giữ nguyên phiên bản đang có hiệu lực, gửi mong muốn của khách cho Manager. */
export function requestChangeRevision(
  data: RequestsData,
  actor: Actor,
  code: string,
  version: number,
  revision: ChangeRevision,
) {
  const ticket = own(data, actor, code)
  const change = pendingChange(ticket, version)
  const content = revision.content.trim()
  if (!revision.date && !revision.shift && !content)
    throw new RuleError('Hãy cho biết ngày, khung giờ hoặc nội dung bạn muốn đổi')
  const now = new Date(actor.now)
  // Chỉ đổi khung giờ thì vẫn là ngày trong đề xuất; nếu ngày đó là hôm nay thì cũng phải còn giờ nhận đặt.
  const keepsToday = revision.shift && change.terms.date === vnDate(now)
  const day = revision.date || (keepsToday ? change.terms.date : '')
  const past = day && pastSlotProblem(day, revision.shift, now)
  if (past) throw new RuleError(past)
  const reason = requireText(revision.reason, 'Vui lòng nhập lý do cần điều chỉnh')
  const wishes = [
    revision.date && `Ngày: ${formatDay(revision.date)}`,
    revision.shift && `Khung giờ: ${revision.shift === 'MORNING' ? 'ca sáng' : 'ca chiều'}`,
    content && `Nội dung: ${content}`,
  ].filter(Boolean)
  change.status = 'REVISION_REQUESTED'
  change.respondedAt = actor.now
  change.previous = structuredClone({ version: ticket.version, terms: ticket.terms })
  change.reply = `${wishes.join('. ')}. Lý do: ${reason}`
  ticket.messages.push({ at: actor.now, actor: actor.name, text: change.reply })
  ticket.status = 'IN_PROGRESS'
  ticket.assignee = 'manager'
  ticket.handler ??= ticket.manager
  ticket.pending = null
  log(ticket, actor, `Khách yêu cầu chỉnh lại đề xuất phiên bản ${change.version}`)
  notifyStaff(data, ticket, actor, 'Khách chưa đồng ý đề xuất và muốn chỉnh lại.', ticket.handler)
}

/** Trước khi tiếp nhận thì hủy được ngay. */
export function cancelMissionTicket(data: RequestsData, actor: Actor, code: string, reason: string) {
  const ticket = own(data, actor, code)
  if (!missionActions(ticket).cancel) throw new RuleError('Phiếu đã được tiếp nhận, bạn cần gửi yêu cầu hủy.')
  ticket.cancelReason = requireText(reason, 'Vui lòng nhập lý do hủy')
  ticket.status = 'CANCELLED'
  ticket.assignee = null
  ticket.pending = null
  log(ticket, actor, 'Khách hủy phiếu')
  notifyStaff(data, ticket, actor, 'Khách đã hủy phiếu.')
}

/** Sau khi tiếp nhận: trạng thái giữ nguyên cho tới khi Manager duyệt. */
export function requestMissionCancel(data: RequestsData, actor: Actor, code: string, reason: string) {
  const ticket = own(data, actor, code)
  requireNoPendingCancel(ticket)
  if (!missionActions(ticket).requestCancel) throw new RuleError('Phiếu này không gửi yêu cầu hủy được.')
  ticket.cancelRequest = {
    reason: requireText(reason, 'Vui lòng nhập lý do hủy'),
    at: actor.now,
    status: 'PENDING',
    response: '',
  }
  log(ticket, actor, 'Khách gửi yêu cầu hủy')
  notifyStaff(data, ticket, actor, 'Khách xin hủy phiếu, chờ bạn duyệt.')
}

export function closeMissionTicket(data: RequestsData, actor: Actor, code: string) {
  const ticket = own(data, actor, code)
  if (!missionActions(ticket).decideResult) throw new RuleError('Phiếu chưa có kết quả chờ bạn xác nhận.')
  ticket.status = 'CLOSED'
  ticket.assignee = null
  log(ticket, actor, 'Khách đồng ý và đóng phiếu')
}

export function reopenMissionTicket(data: RequestsData, actor: Actor, code: string, reason: string) {
  const ticket = own(data, actor, code)
  if (!missionActions(ticket).decideResult) throw new RuleError('Phiếu chưa có kết quả chờ bạn xác nhận.')
  const text = requireText(reason, 'Vui lòng nhập lý do yêu cầu xử lý lại')
  ticket.messages.push({ at: actor.now, actor: actor.name, text, label: messageLabels.REOPEN })
  ticket.status = 'RE_OPEN'
  ticket.assignee = 'manager'
  ticket.handler ??= ticket.manager
  log(ticket, actor, 'Khách yêu cầu xử lý lại')
  notifyStaff(data, ticket, actor, 'Khách yêu cầu xử lý lại.', ticket.handler)
}

export function commentMissionTicket(data: RequestsData, actor: Actor, code: string, text: string) {
  const ticket = own(data, actor, code)
  if (!missionActions(ticket).comment) throw new RuleError('Bạn chỉ có thể xem trao đổi trên phiếu ở trạng thái này.')
  ticket.messages.push({ at: actor.now, actor: actor.name, text: requireText(text, 'Vui lòng nhập nội dung trao đổi') })
  ticket.updatedAt = actor.now
}
