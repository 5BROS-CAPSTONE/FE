import { formatDay } from './dates'
import { fieldActionLabels } from './labels'
import { missionTypeName } from './missionTypes'
import { fieldStep, missionStep, type NextStep } from './nextStep'
import { closedStatuses, ownFields, ownFieldTickets, ownMissionTickets } from './ticketRules'
import type { FieldAction, MissionType, RequestsData, TicketStatus } from './types'

export type TicketKind = 'mission' | 'field'
export type TicketGroup = 'all' | 'action' | 'working' | 'draft' | 'done'

/** Một dòng phiếu trên trang chủ và danh sách, gộp từ hai loại phiếu. */
export interface TicketItem {
  code: string
  kind: TicketKind
  title: string
  icon: string
  /** Để tìm kiếm. */
  facts: string[]
  fieldName?: string
  /** Ngày bay mong muốn, hoặc ngày gửi với phiếu cánh đồng. */
  day?: string
  status: TicketStatus
  /** Mỗi phiếu thuộc đúng một nhóm. */
  group: Exclude<TicketGroup, 'all'>
  fieldId: string | null
  step: NextStep
  updatedAt: string
}

export const ticketGroupLabels: Record<TicketGroup, string> = {
  all: 'Tất cả',
  action: 'Cần bạn xử lý',
  working: 'Đang xử lý',
  draft: 'Bản nháp',
  done: 'Đã kết thúc',
}

export const missionIcons: Record<MissionType, string> = {
  SPRAY: 'water_drop',
  FERTILIZE: 'compost',
  SURVEY: 'photo_camera',
}
export const fieldIcons: Record<FieldAction, string> = {
  ADD_FIELD: 'add_circle',
  EDIT_FIELD: 'edit',
  DEACTIVATE_FIELD: 'pause_circle',
}

const groupOf = (status: TicketStatus, step: NextStep): TicketItem['group'] => {
  if (status === 'DRAFT') return 'draft'
  if (closedStatuses.includes(status)) return 'done'
  return step.needsYou ? 'action' : 'working'
}

const order: TicketItem['group'][] = ['action', 'working', 'draft', 'done']

/** Phiếu của khách: việc cần khách làm lên trước, sau đó mới tới phiếu vừa cập nhật. */
export function ticketItems(data: RequestsData, customerId: string): TicketItem[] {
  const fields = ownFields(data, customerId)
  const nameOf = (id: string | null) => fields.find((field) => field.id === id)?.name
  const missions = ownMissionTickets(data, customerId).map((ticket): TicketItem => {
    const step = missionStep(ticket)
    const { terms } = ticket
    return {
      code: ticket.code,
      kind: 'mission',
      title: ticket.title,
      icon: terms.type ? missionIcons[terms.type] : 'assignment',
      facts: [missionTypeName(terms), nameOf(terms.fieldId), terms.date && formatDay(terms.date)]
        .filter((fact) => !!fact)
        .map(String),
      fieldName: nameOf(terms.fieldId),
      day: terms.date ? formatDay(terms.date) : undefined,
      status: ticket.status,
      group: groupOf(ticket.status, step),
      fieldId: terms.fieldId,
      step,
      updatedAt: ticket.updatedAt,
    }
  })
  const fieldTickets = ownFieldTickets(data, customerId).map((ticket): TicketItem => {
    const step = fieldStep(ticket)
    const fieldName = (ticket.action === 'ADD_FIELD' ? ticket.proposal.name : nameOf(ticket.fieldId)) || undefined
    return {
      code: ticket.code,
      kind: 'field',
      title: ticket.title,
      icon: ticket.action ? fieldIcons[ticket.action] : 'crop_free',
      facts: [ticket.action && fieldActionLabels[ticket.action], fieldName].filter((fact) => !!fact).map(String),
      fieldName,
      day: ticket.submittedAt ? formatDay(ticket.submittedAt.slice(0, 10)) : undefined,
      status: ticket.status,
      group: groupOf(ticket.status, step),
      fieldId: ticket.fieldId,
      step,
      updatedAt: ticket.updatedAt,
    }
  })
  return [...missions, ...fieldTickets].toSorted(
    (a, b) =>
      order.indexOf(a.group) - order.indexOf(b.group) ||
      b.updatedAt.localeCompare(a.updatedAt) ||
      b.code.localeCompare(a.code),
  )
}
