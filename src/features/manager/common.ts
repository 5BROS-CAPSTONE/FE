import type { Actor } from '@/features/requests/ticketRules'
import { RuleError, requireText } from '@/features/requests/ticketRules'
import type { FieldTicket, MissionTicket, RequestsData } from '@/features/requests/types'

type Ticket = FieldTicket | MissionTicket

/** Manager không thấy bản nháp của khách, chỉ thấy nháp do nhân viên lập thay. */
export const staffFieldTickets = (data: RequestsData) =>
  data.fieldTickets.filter((ticket) => ticket.status !== 'DRAFT' || !!ticket.createdBy)

export const staffMissionTickets = (data: RequestsData) =>
  data.missionTickets.filter((ticket) => ticket.status !== 'DRAFT')

export function requireTicket<T extends Ticket>(tickets: T[], code: string): T {
  const ticket = tickets.find((item) => item.code === code)
  if (!ticket) throw new RuleError('Không tìm thấy phiếu này.')
  return ticket
}

export const findTicket = (data: RequestsData, code: string): Ticket =>
  requireTicket<Ticket>([...data.missionTickets, ...data.fieldTickets], code)

export const isMine = (ticket: Ticket, me: string) => ticket.assignee === 'manager' && ticket.handler === me

/** Khách bổ sung xong thì phiếu về đúng Manager đã hỏi, người khác không mở thay được. */
export const canReview = (ticket: Ticket, me: string) =>
  ticket.status === 'SUBMITTED' && (!ticket.remote || !ticket.handler || ticket.handler === me)

export function record(ticket: Ticket, actor: Actor, label: string, internal = false) {
  ticket.history.push({
    at: actor.now,
    actor: actor.name,
    label,
    status: ticket.status,
    ...(internal && { internal }),
  })
  ticket.updatedAt = actor.now
}

/** Báo cho khách ở chuông thông báo bên cổng khách hàng. */
export function notifyCustomer(data: RequestsData, ticket: Ticket, now: string, text: string) {
  data.notifications.unshift({
    id: `TB-${ticket.code}-${now}-${data.notifications.length}`,
    customerId: ticket.customerId,
    kind: 'action' in ticket ? 'field' : 'mission',
    code: ticket.code,
    text,
    at: now,
    read: false,
  })
}

export const customerName = (data: RequestsData, id: string) =>
  data.customers.find((customer) => customer.id === id)?.name ?? 'Chưa có tên khách'

/** Tên kèm số điện thoại, để Manager gọi lại ngay từ phiếu. */
export function customerContact(data: RequestsData, id: string) {
  const customer = data.customers.find((item) => item.id === id)
  return customer ? [customer.name, customer.phone].filter(Boolean).join(' · ') : 'Chưa có tên khách'
}

export const fieldName = (data: RequestsData, id: string | null) =>
  data.fields.find((field) => field.id === id)?.name ?? ''

/** Diện tích ghi kiểu Việt Nam, luôn một số lẻ: 8,0 ha. */
export const hectares = (value: number) =>
  `${value.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ha`

export const resultLevels = ['Hoàn tất', 'Hoàn tất một phần', 'Dừng xử lý'] as const
export type ResultLevel = (typeof resultLevels)[number]

/** Phiếu chưa xong hết thì phải nói lý do cho khách. */
export const resultReason = (level: string, reason: string) =>
  level === resultLevels[0] ? '' : requireText(reason, 'Vui lòng nhập lý do chưa hoàn tất')
