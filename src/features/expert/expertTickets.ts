import { isMine, record, requireTicket } from '@/features/manager/common'
import { commentMission } from '@/features/manager/missionRules'
import type { NextStep } from '@/features/requests/nextStep'
import { closedStatuses, notifyStaff, requireText, RuleError, type Actor } from '@/features/requests/ticketRules'
import type { MissionTicket, RequestsData } from '@/features/requests/types'
import { expertPaths } from './paths'

const returnedLabel = 'Expert gửi ý kiến và trả Manager'

/** Đang chờ chính người này cho ý kiến. */
export const awaitsOpinion = (ticket: MissionTicket, me: string) =>
  isMine(ticket, me) && !closedStatuses.includes(ticket.status)

const hasAnswered = (ticket: MissionTicket, me: string) =>
  ticket.history.some((entry) => entry.actor === me && entry.label === returnedLabel)

/** Expert chỉ thấy phiếu đang giao cho mình và phiếu mình đã cho ý kiến. */
export const expertTickets = (data: RequestsData, me: string) =>
  data.missionTickets
    .filter((ticket) => ticket.handler === me || hasAnswered(ticket, me))
    .toSorted(
      (a, b) => Number(awaitsOpinion(b, me)) - Number(awaitsOpinion(a, me)) || b.updatedAt.localeCompare(a.updatedAt),
    )

/** Ai đang giữ phiếu, viết theo góc nhìn của Expert. */
export const holderText = (ticket: MissionTicket, me: string) =>
  ticket.assignee === 'customer' ? 'Khách hàng' : ticket.handler === me ? 'Bạn' : (ticket.handler ?? 'Chưa có')

/** Người vừa giao phiếu; ý kiến trả về đúng người đó. */
const handedBy = (ticket: MissionTicket, me: string) =>
  ticket.history.findLast((entry) => entry.label === `Giao phiếu cho ${me}`)?.actor ?? ticket.manager

/** Ghi chú Manager gửi kèm lúc giao. */
export const handOverNote = (ticket: MissionTicket, me: string) => {
  const sender = handedBy(ticket, me)
  return ticket.messages.findLast((message) => message.internal && message.actor === sender)
}

export function expertStep(ticket: MissionTicket, me: string): NextStep {
  const to = expertPaths.ticket(ticket.code)
  if (awaitsOpinion(ticket, me))
    return {
      needsYou: true,
      badge: 'Chờ ý kiến',
      title: `${handedBy(ticket, me) ?? 'Manager'} cần ý kiến của bạn`,
      detail: handOverNote(ticket, me)?.text ?? 'Xem yêu cầu rồi gửi ý kiến chuyên môn cho Manager.',
      cta: 'Cho ý kiến',
      to,
    }
  return {
    needsYou: false,
    title: closedStatuses.includes(ticket.status) ? 'Phiếu đã kết thúc' : 'Đã gửi ý kiến cho Manager',
    detail: 'Bạn xem lại được, không cần làm gì thêm.',
    to,
  }
}

function requireAwaiting(data: RequestsData, actor: Actor, code: string) {
  const ticket = requireTicket(data.missionTickets, code)
  if (!awaitsOpinion(ticket, actor.name)) throw new RuleError('Phiếu này không còn chờ ý kiến của bạn.')
  return ticket
}

export function returnToManager(data: RequestsData, actor: Actor, code: string, opinion: string) {
  const ticket = requireAwaiting(data, actor, code)
  const text = requireText(opinion, 'Vui lòng nhập ý kiến chuyên môn')
  const manager = handedBy(ticket, actor.name)
  if (!manager) throw new RuleError('Phiếu chưa có Manager phụ trách để trả về.')
  ticket.messages.push({ at: actor.now, actor: actor.name, text, internal: true })
  ticket.handler = manager
  record(ticket, actor, returnedLabel)
  notifyStaff(data, ticket, actor, `${actor.name} đã gửi ý kiến chuyên môn.`, manager)
}

/** Expert chỉ trao đổi nội bộ, không nhắn cho khách. */
export function noteAsExpert(data: RequestsData, actor: Actor, code: string, text: string) {
  requireAwaiting(data, actor, code)
  commentMission(data, actor, code, text, true)
}
