import type { Actor } from '@/features/requests/ticketRules'
import { notifyStaff, requireText, RuleError } from '@/features/requests/ticketRules'
import type { FieldTicket, MissionTicket, RequestsData, StaffMember } from '@/features/requests/types'
import { experts, managers } from '@/mocks/staff'
import { findTicket, isMine, record } from './common'

type Ticket = FieldTicket | MissionTicket

export const canHandOver = (ticket: Ticket, me: string) =>
  isMine(ticket, me) && ['UNDER_REVIEW', 'IN_PROGRESS', 'RE_OPEN'].includes(ticket.status)

/** Người có thể nhận phiếu: Manager khác hoặc Expert. */
export const recipients = (me: string, staff?: StaffMember[]) =>
  staff?.map(({ name, role }) => ({ name, role: role === 'EXPERT' ? 'Expert' : 'Manager' })) ?? [
    ...managers.filter((name) => name !== me).map((name) => ({ name, role: 'Manager' })),
    ...experts.map((name) => ({ name, role: 'Expert' })),
  ]

/** Giao phiếu chỉ đổi người xử lý; Manager đã tiếp nhận vẫn chịu trách nhiệm. */
export function handOver(data: RequestsData, actor: Actor, code: string, recipient: string, note: string) {
  const ticket = findTicket(data, code)
  if (!canHandOver(ticket, actor.name)) throw new RuleError('Phiếu đã đổi trạng thái hoặc đang do người khác xử lý.')
  if (!recipients(actor.name, data.staff).some((person) => person.name === recipient))
    throw new RuleError('Vui lòng chọn Manager hoặc Expert')
  ticket.handler = recipient
  if (note.trim()) ticket.messages.push({ at: actor.now, actor: actor.name, text: note.trim(), internal: true })
  record(ticket, actor, `Giao phiếu cho ${recipient}`, true)
  notifyStaff(data, ticket, actor, 'Bạn được giao xử lý phiếu.', recipient)
}

/** Phiếu đã tiếp nhận nhưng đang do người khác xử lý. */
export const isHandedOver = (ticket: Ticket) =>
  ticket.accepted && ticket.assignee === 'manager' && ticket.handler !== ticket.manager

/** Vì sao chưa thu hồi được; null nghĩa là thu hồi được ngay, không cần người đang giữ đồng ý. */
export function recallProblem(ticket: Ticket, me: string): string | null {
  if (!ticket.accepted) return 'Phiếu chưa được tiếp nhận.'
  if (ticket.manager !== me) return 'Chỉ Manager đã tiếp nhận được thu hồi về mình.'
  if (!['IN_PROGRESS', 'RE_OPEN'].includes(ticket.status))
    return 'Chỉ thu hồi khi phiếu Đang xử lý hoặc Yêu cầu xử lý lại.'
  if (ticket.assignee !== 'manager' || !ticket.handler) return 'Phiếu đang ở lượt khách hàng hoặc chưa giao nội bộ.'
  if (ticket.handler === me) return 'Bạn đang là người xử lý phiếu.'
  return null
}

/** Trạng thái, kế hoạch, log bay, Operator và yêu cầu hủy đang chờ đều giữ nguyên. */
export function recall(data: RequestsData, actor: Actor, code: string, reason: string) {
  const ticket = findTicket(data, code)
  const problem = recallProblem(ticket, actor.name)
  if (problem) throw new RuleError(problem)
  const text = requireText(reason, 'Nhập lý do thu hồi giao xử lý.')
  const previous = ticket.handler
  ticket.handler = actor.name
  record(ticket, actor, `Thu hồi giao xử lý từ ${previous}. Lý do: ${text}`, true)
  notifyStaff(data, ticket, actor, 'Phân công xử lý phiếu của bạn đã được thu hồi.', previous)
}
