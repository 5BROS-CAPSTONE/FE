import type { BadgeTone } from '@/components/ui/Badge'
import { vnDate } from './dates'
import { shiftLabels } from './labels'
import { missionTypeName } from './missionTypes'
import { closedStatuses, ownFields, ownMissionTickets } from './ticketRules'
import type { MissionTicket, RequestsData } from './types'

export interface UpcomingFlight {
  code: string
  title: string
  /** YYYY-MM-DD, là ngày khách mong muốn. */
  date: string
  shift: string
  fieldName: string
  state: { label: string; tone: BadgeTone }
  /** Nơi mở khi bấm vào; bỏ trống thì là phiếu của khách. */
  to?: string
}

/** Ngày trên phiếu là ngày khách mong muốn, nên phải nói rõ đội vận hành đã nhận hay chưa. */
function stateOf(ticket: MissionTicket): UpcomingFlight['state'] {
  if (ticket.cancelRequest?.status === 'PENDING') return { label: 'Chờ duyệt hủy', tone: 'danger' }
  if (ticket.accepted && ticket.status === 'IN_PROGRESS') return { label: 'Đã tiếp nhận', tone: 'success' }
  return { label: 'Chưa xác nhận', tone: 'warning' }
}

/** Nhiệm vụ từ hôm nay trở đi, gần nhất trước. Bỏ nháp, phiếu đã kết thúc và phiếu đã bay xong. */
export function upcomingFlights(data: RequestsData, customerId: string, now = new Date()): UpcomingFlight[] {
  const today = vnDate(now)
  const fields = ownFields(data, customerId)
  return ownMissionTickets(data, customerId)
    .filter(
      ({ status, terms }) =>
        status !== 'DRAFT' && status !== 'RESOLVED' && !closedStatuses.includes(status) && terms.date >= today,
    )
    .toSorted(
      (a, b) =>
        a.terms.date.localeCompare(b.terms.date) ||
        Number(a.terms.shift === 'AFTERNOON') - Number(b.terms.shift === 'AFTERNOON') ||
        a.code.localeCompare(b.code),
    )
    .map((ticket) => ({
      code: ticket.code,
      title: missionTypeName(ticket.terms) || ticket.title,
      date: ticket.terms.date,
      shift: ticket.terms.shift ? shiftLabels[ticket.terms.shift] : '',
      fieldName: fields.find((field) => field.id === ticket.terms.fieldId)?.name ?? '',
      state: stateOf(ticket),
    }))
}
