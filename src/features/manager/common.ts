import type { Actor } from '@/features/requests/ticketRules'
import { RuleError } from '@/features/requests/ticketRules'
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

export const isMine = (ticket: Ticket, me: string) => ticket.assignee === 'manager' && ticket.handler === me

export function record(ticket: Ticket, actor: Actor, label: string) {
  ticket.history.push({ at: actor.now, actor: actor.name, label, status: ticket.status })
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
  data.customers.find((customer) => customer.id === id)?.name ?? id

/** Tên kèm số điện thoại, để Manager gọi lại ngay từ phiếu. */
export function customerContact(data: RequestsData, id: string) {
  const customer = data.customers.find((item) => item.id === id)
  return customer ? [customer.name, customer.phone].filter(Boolean).join(' · ') : id
}

export const fieldName = (data: RequestsData, id: string | null) =>
  data.fields.find((field) => field.id === id)?.name ?? ''
