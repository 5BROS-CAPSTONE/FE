import { findTicket, isMine, record } from '@/features/manager/common'
import { fieldActionLabels } from '@/features/requests/labels'
import { missionTypeName } from '@/features/requests/missionTypes'
import type { NextStep } from '@/features/requests/nextStep'
import { closedStatuses, notifyStaff, requireText, RuleError, type Actor } from '@/features/requests/ticketRules'
import type { FieldTicket, MissionTicket, RequestsData } from '@/features/requests/types'
import { expertPaths } from './paths'

type Ticket = FieldTicket | MissionTicket

const returnedLabel = 'Expert trả phiếu về Manager'

/** Đang chờ chính người này cho ý kiến. */
export const awaitsOpinion = (ticket: Ticket, me: string) =>
  isMine(ticket, me) && !closedStatuses.includes(ticket.status)

const handOverTo = (ticket: Ticket, me: string) =>
  ticket.history.findLast((entry) => entry.label === `Giao phiếu cho ${me}`)

/** Expert chỉ thấy phiếu đang hoặc đã từng giao cho mình, kể cả khi Manager đã thu hồi. */
export const expertTickets = (data: RequestsData, me: string): Ticket[] =>
  [...data.missionTickets, ...data.fieldTickets]
    // Máy chủ chỉ trả đúng các phiếu đó, còn lịch sử thì không tải cho mọi phiếu.
    .filter((ticket) => ticket.remote || ticket.handler === me || handOverTo(ticket, me))
    .toSorted(
      (a, b) => Number(awaitsOpinion(b, me)) - Number(awaitsOpinion(a, me)) || b.updatedAt.localeCompare(a.updatedAt),
    )

export const ticketTypeLabel = (ticket: Ticket) =>
  'terms' in ticket ? missionTypeName(ticket.terms) : ticket.action && fieldActionLabels[ticket.action]

/** Ai đang giữ phiếu, viết theo góc nhìn của Expert. */
export const holderText = (ticket: Ticket, me: string) =>
  ticket.assignee === 'customer' ? 'Khách hàng' : ticket.handler === me ? 'Bạn' : (ticket.handler ?? 'Chưa có')

export function expertStep(ticket: Ticket, me: string): NextStep {
  const to = expertPaths.ticket(ticket.code)
  if (awaitsOpinion(ticket, me)) {
    const handed = handOverTo(ticket, me)
    // Ghi chú Manager gửi kèm được lưu cùng lúc với lần giao.
    const note = ticket.messages.find((message) => message.internal && message.at === handed?.at)
    return {
      needsYou: true,
      badge: 'Chờ ý kiến',
      title: `${handed?.actor ?? ticket.manager ?? 'Manager'} cần ý kiến của bạn`,
      detail: note?.text ?? 'Xem yêu cầu rồi gửi ý kiến chuyên môn cho Manager.',
      cta: 'Cho ý kiến',
      to,
    }
  }
  // Lần giao gần nhất bị thu hồi trước khi trả lời thì không tính ý kiến của lần giao cũ.
  const last = ticket.history.findLast(
    (entry) => entry === handOverTo(ticket, me) || (entry.actor === me && entry.label === returnedLabel),
  )
  const answered = last?.label === returnedLabel
  return {
    needsYou: false,
    title: closedStatuses.includes(ticket.status)
      ? 'Phiếu đã kết thúc'
      : answered
        ? 'Đã gửi ý kiến cho Manager'
        : 'Phiếu không còn giao cho bạn',
    detail: 'Bạn có thể xem phiếu, không cần làm gì thêm.',
    to,
  }
}

/** Phiếu luôn về Manager đang chịu trách nhiệm, không phải người vừa chuyển tiếp. */
export function returnToManager(data: RequestsData, actor: Actor, code: string, opinion: string) {
  const ticket = findTicket(data, code)
  if (!awaitsOpinion(ticket, actor.name)) throw new RuleError('Phiếu này không còn chờ ý kiến của bạn.')
  const text = requireText(opinion, 'Vui lòng nhập ý kiến chuyên môn')
  const manager = ticket.manager ?? handOverTo(ticket, actor.name)?.actor
  if (!manager) throw new RuleError('Phiếu chưa có Manager phụ trách để trả về.')
  ticket.messages.push({ at: actor.now, actor: actor.name, text, internal: true })
  ticket.handler = manager
  record(ticket, actor, returnedLabel, true)
  notifyStaff(data, ticket, actor, 'Expert đã trả phiếu để bạn xử lý.', manager)
}

/** Expert chỉ trao đổi nội bộ, không nhắn cho khách. */
export function noteAsExpert(data: RequestsData, actor: Actor, code: string, text: string) {
  const ticket = expertTickets(data, actor.name).find((item) => item.code === code)
  if (!ticket) throw new RuleError('Phiếu này không được giao cho bạn.')
  if (closedStatuses.includes(ticket.status)) throw new RuleError('Phiếu đã kết thúc nên không gửi trao đổi được.')
  ticket.messages.push({
    at: actor.now,
    actor: actor.name,
    text: requireText(text, 'Vui lòng nhập nội dung trao đổi'),
    internal: true,
  })
  ticket.updatedAt = actor.now
}
