import { formatDay } from '@/features/requests/dates'
import { fieldActionLabels, ticketStatuses } from '@/features/requests/labels'
import { missionTypeName } from '@/features/requests/missionTypes'
import { fieldIcons, missionIcons, type TicketItem, type TicketKind } from '@/features/requests/ticketItems'
import { closedStatuses } from '@/features/requests/ticketRules'
import type { FieldAction, FieldTicket, MissionTicket, RequestsData, TicketStatus } from '@/features/requests/types'
import { customerName, fieldName, isMine, staffFieldTickets, staffMissionTickets } from './common'
import { missionDeadline, type Deadline } from './deadline'
import { managerFieldStep, managerMissionStep } from './managerSteps'
import { staffPaths } from './paths'

export type StaffGroup = 'action' | 'waiting' | 'others' | 'done'

/** Một dòng phiếu phía Manager, gộp từ hai loại phiếu. */
export interface StaffItem extends Omit<TicketItem, 'group' | 'facts'> {
  group: StaffGroup
  customer: string
  /** Người đang giữ phiếu. */
  holder: string
  action: FieldAction | null
  /** Loại nhiệm vụ, hoặc hành động với cánh đồng. */
  typeLabel: string
  manager: string
  submittedAt: string | null
  /** Ca khách đặt sắp tới hoặc đã qua mà chưa bay; phiếu cánh đồng không có. */
  deadline: Deadline | null
  /** Trang của phiếu; `step.to` có thể dẫn thẳng tới việc cần làm. */
  page: string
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
    submittedAt: ticket.submittedAt,
    manager: ticket.manager ?? 'Chưa có',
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
    deadline: missionDeadline(ticket),
    typeLabel: missionTypeName(ticket.terms),
    page: staffPaths.missionTicket(ticket.code),
  }))
  const fields = staffFieldTickets(data).map((ticket): StaffItem => ({
    ...base(ticket, managerFieldStep(ticket, me)),
    kind: 'field',
    icon: ticket.action ? fieldIcons[ticket.action] : 'crop_free',
    fieldName: ticket.action === 'ADD_FIELD' ? ticket.proposal.name : fieldName(data, ticket.fieldId),
    day: ticket.submittedAt ? formatDay(ticket.submittedAt.slice(0, 10)) : undefined,
    fieldId: ticket.fieldId,
    action: ticket.action,
    deadline: null,
    typeLabel: ticket.action ? fieldActionLabels[ticket.action] : '',
    page: managerFieldStep(ticket, me).to,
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

/** Bốn thẻ lọc của phiếu nhiệm vụ, chia theo chặng xử lý. */
export const ticketStages: { value: string; label: string; statuses: TicketStatus[] }[] = [
  { value: '', label: 'Tất cả phiếu', statuses: ticketStatuses },
  { value: 'xem-xet', label: 'Cần xem xét', statuses: ['SUBMITTED', 'UNDER_REVIEW'] },
  { value: 'xu-ly', label: 'Đang xử lý', statuses: ['IN_PROGRESS', 'NEEDS_INFO', 'RE_OPEN'] },
  { value: 'cho-xac-nhan', label: 'Chờ xác nhận kết quả', statuses: ['RESOLVED'] },
]
