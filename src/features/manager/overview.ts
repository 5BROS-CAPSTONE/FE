import { shiftEnd, vnDate } from '@/features/requests/dates'
import { closedStatuses } from '@/features/requests/ticketRules'
import type { FieldTicket, MissionTicket, RequestsData, TicketStatus } from '@/features/requests/types'
import type { Drone } from '@/types'
import { staffFieldTickets, staffMissionTickets } from './common'

type Ticket = MissionTicket | FieldTicket

const allTickets = (data: RequestsData): Ticket[] => [...staffMissionTickets(data), ...staffFieldTickets(data)]
const dayOf = (iso: string | null | undefined) => (iso ? vnDate(new Date(iso)) : '')

/** Lần gửi kết quả gần nhất cho khách; phiếu làm lại chỉ tính lần cuối. */
const resolvedAt = (ticket: Ticket) =>
  ticket.resolvedAt ?? ticket.history.findLast((entry) => entry.status === 'RESOLVED')?.at

export interface DayCount {
  /** YYYY-MM-DD theo giờ Việt Nam. */
  day: string
  values: [number, number]
}

/** Mỗi ngày có bao nhiêu phiếu khách gửi và bao nhiêu phiếu đã gửi kết quả; ngày cuối là hôm nay. */
export function dailyTickets(data: RequestsData, now: Date, days: number): DayCount[] {
  const tickets = allTickets(data)
  const sent = tickets.map((ticket) => dayOf(ticket.submittedAt))
  const resolved = tickets.map((ticket) => dayOf(resolvedAt(ticket)))
  return Array.from({ length: days }, (_, index) => {
    const day = vnDate(now, index - days + 1)
    return { day, values: [sent.filter((item) => item === day).length, resolved.filter((item) => item === day).length] }
  })
}

const steps: { label: string; statuses: TicketStatus[] }[] = [
  { label: 'Chờ tiếp nhận', statuses: ['SUBMITTED'] },
  { label: 'Đang xem xét', statuses: ['UNDER_REVIEW'] },
  { label: 'Chờ khách trả lời', statuses: ['NEEDS_INFO'] },
  { label: 'Đang xử lý', statuses: ['IN_PROGRESS', 'RE_OPEN'] },
  { label: 'Chờ khách xác nhận', statuses: ['RESOLVED'] },
]

/** Phiếu chưa kết thúc đang nằm ở bước nào. Bản nháp chưa gửi nên không tính. */
export function openBySteps(data: RequestsData) {
  const count = (tickets: Ticket[], statuses: TicketStatus[]) =>
    tickets.filter((ticket) => statuses.includes(ticket.status)).length
  return steps.map(({ label, statuses }) => ({
    label,
    missions: count(staffMissionTickets(data), statuses),
    fields: count(staffFieldTickets(data), statuses),
  }))
}

/** Phiếu làm lại không tính vì ca khách đặt đã qua từ lần trước. */
const awaitingFlight = (status: TicketStatus) =>
  !closedStatuses.includes(status) && !['DRAFT', 'RESOLVED', 'RE_OPEN'].includes(status)

/** Số ca khách đặt trong những ngày tới, tách ca sáng và ca chiều; ca hôm nay đã hết thì bỏ. */
export function bookedShifts(data: RequestsData, now: Date, days = 7): DayCount[] {
  const coming = staffMissionTickets(data).filter(
    ({ status, terms }) =>
      awaitingFlight(status) && terms.date && terms.shift && shiftEnd(terms.date, terms.shift) > now.getTime(),
  )
  return Array.from({ length: days }, (_, index) => {
    const day = vnDate(now, index)
    const count = (shift: string) => coming.filter(({ terms }) => terms.date === day && terms.shift === shift).length
    return { day, values: [count('MORNING'), count('AFTERNOON')] }
  })
}

/** Đội drone chưa ngưng sử dụng, chia theo dùng được hay không. */
export function droneSplit(drones: Drone[]) {
  const count = (status: Drone['status']) => drones.filter((drone) => drone.status === status).length
  const ready = count('available')
  const flying = count('in-mission')
  const off = count('unavailable')
  return { ready, flying, off, total: ready + flying + off }
}

/** Các mốc tròn của trục đứng, từ 0; luôn là số nguyên vì đếm phiếu. */
export function axisTicks(max: number): number[] {
  if (max <= 4) return [0, 1, 2, 3, 4].slice(0, Math.max(2, max) + 1)
  const rough = max / 4
  const unit = 10 ** Math.floor(Math.log10(rough))
  const step = Math.max(
    1,
    [1, 2, 5, 10].map((value) => value * unit).find((value) => value >= rough)!,
  )
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, index) => index * step)
}
