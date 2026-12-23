import type { FieldTicket, MissionTicket, RequestsData, TicketStatus } from './types'

/** Lỗi nghiệp vụ có câu chữ hiện thẳng cho người dùng. */
export class RuleError extends Error {}

export interface Actor {
  customerId: string
  name: string
  now: string
}

export const closedStatuses: TicketStatus[] = ['CLOSED', 'REJECTED', 'CANCELLED']

export const requireText = (value: string, message: string) => {
  const text = value.trim()
  if (!text) throw new RuleError(message)
  return text
}

export function requireStatus(status: TicketStatus, allowed: TicketStatus[]) {
  if (!allowed.includes(status)) throw new RuleError('Phiếu đã đổi trạng thái nên không làm được thao tác này nữa.')
}

export function nextCode(codes: string[], prefix: string, width: number) {
  const numbers = codes.filter((code) => code.startsWith(prefix)).map((code) => Number(code.slice(prefix.length)) || 0)
  return `${prefix}${String(Math.max(0, ...numbers) + 1).padStart(width, '0')}`
}

/** Dữ liệu của người khác coi như không tồn tại, không nói là "có nhưng bị cấm". */
export const ownFields = (data: RequestsData, customerId: string) =>
  data.fields.filter((field) => field.customerId === customerId)

export const ownFieldTickets = (data: RequestsData, customerId: string) =>
  data.fieldTickets.filter(
    (ticket) => ticket.customerId === customerId && !(ticket.status === 'DRAFT' && ticket.createdBy),
  )

export const ownMissionTickets = (data: RequestsData, customerId: string) =>
  data.missionTickets.filter((ticket) => ticket.customerId === customerId)

export const ownNotifications = (data: RequestsData, customerId: string) =>
  data.notifications.filter((item) => item.customerId === customerId)

export const staffNotifications = (data: RequestsData, name: string) =>
  data.notifications.filter((item) => !!item.staff && item.staff === name)

/** Báo cho nhân viên đang phụ trách phiếu. Không báo việc do chính họ vừa làm. */
export function notifyStaff(
  data: RequestsData,
  ticket: FieldTicket | MissionTicket,
  actor: Actor,
  text: string,
  staff = ticket.manager,
  log?: number,
) {
  if (!staff || staff === actor.name) return
  data.notifications.unshift({
    id: `TB-${ticket.code}-${actor.now}-${data.notifications.length}`,
    customerId: '',
    staff,
    kind: 'action' in ticket ? 'field' : 'mission',
    code: ticket.code,
    text,
    at: actor.now,
    read: false,
    ...(log !== undefined && { log }),
  })
}

export function requireOwn<T extends { code: string; customerId: string }>(
  tickets: T[],
  customerId: string,
  code: string,
) {
  const ticket = tickets.find((item) => item.code === code && item.customerId === customerId)
  if (!ticket) throw new RuleError('Không tìm thấy phiếu này trong danh sách của bạn.')
  return ticket
}

/** Đổi kết quả của `run` sang dạng "câu lỗi hoặc null" cho hộp thoại và ô nhập. */
export const problemOf = (result: { ok: true } | { ok: false; error: string }) => (result.ok ? null : result.error)
