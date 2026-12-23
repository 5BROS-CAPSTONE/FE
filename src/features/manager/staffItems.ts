import { formatDay } from '@/features/requests/dates'
import { fieldIcons, missionIcons, type TicketItem, type TicketKind } from '@/features/requests/ticketItems'
import { closedStatuses } from '@/features/requests/ticketRules'
import type { FieldAction, FieldTicket, MissionTicket, RequestsData } from '@/features/requests/types'
import { customerName, fieldName, isMine, staffFieldTickets, staffMissionTickets } from './common'
import { managerFieldStep, managerMissionStep } from './managerSteps'

export type StaffGroup = 'action' | 'waiting' | 'others' | 'done'

/** Một dòng phiếu phía Manager, gộp từ hai loại phiếu. */
export interface StaffItem extends Omit<TicketItem, 'group' | 'facts'> {
  group: StaffGroup
  customer: string
  /** Người đang giữ phiếu. */
  holder: string
  action: FieldAction | null
}

export const staffGroupLabels: Record<StaffGroup | 'all', string> = {
  action: 'Cần tôi xử lý',
  waiting: 'Đang theo dõi',
  others: 'Người khác xử lý',
  done: 'Đã kết thúc',
  all: 'Tất cả',
}

const order: StaffGroup[] = ['action', 'waiting', 'others', 'done']

export function staffItems(data: RequestsData, me: string, kind?: TicketKind): StaffItem[] {
  const base = (ticket: FieldTicket | MissionTicket, step: StaffItem['step']) => ({
    code: ticket.code,
    title: ticket.title,
    status: ticket.status,
    step,
    updatedAt: ticket.updatedAt,
    customer: customerName(data, ticket.customerId),
    holder: ticket.assignee === 'customer' ? 'Khách hàng' : (ticket.handler ?? 'Chưa có'),
    group: closedStatuses.includes(ticket.status)
      ? ('done' as const)
      : step.needsYou || ticket.status === 'DRAFT'
        ? ('action' as const)
        : ticket.assignee === 'manager' && !isMine(ticket, me)
          ? ('others' as const)
          : ('waiting' as const),
  })
  const missions = staffMissionTickets(data).map((ticket): StaffItem => ({
    ...base(ticket, managerMissionStep(ticket, me)),
    kind: 'mission',
    icon: ticket.terms.type ? missionIcons[ticket.terms.type] : 'assignment',
    fieldName: fieldName(data, ticket.terms.fieldId),
    day: formatDay(ticket.terms.date),
    fieldId: ticket.terms.fieldId,
    action: null,
  }))
  const fields = staffFieldTickets(data).map((ticket): StaffItem => ({
    ...base(ticket, managerFieldStep(ticket, me)),
    kind: 'field',
    icon: ticket.action ? fieldIcons[ticket.action] : 'crop_free',
    fieldName: ticket.action === 'ADD_FIELD' ? ticket.proposal.name : fieldName(data, ticket.fieldId),
    day: ticket.submittedAt ? formatDay(ticket.submittedAt.slice(0, 10)) : undefined,
    fieldId: ticket.fieldId,
    action: ticket.action,
  }))
  return [...missions, ...fields]
    .filter((item) => !kind || item.kind === kind)
    .toSorted(
      (a, b) =>
        order.indexOf(a.group) - order.indexOf(b.group) ||
        b.updatedAt.localeCompare(a.updatedAt) ||
        b.code.localeCompare(a.code),
    )
}
