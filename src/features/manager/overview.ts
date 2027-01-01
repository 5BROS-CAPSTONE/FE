import { shiftEnd, vnDate } from '@/features/requests/dates'
import { closedStatuses } from '@/features/requests/ticketRules'
import type { FieldTicket, MissionTicket, RequestsData, TicketStatus } from '@/features/requests/types'
import { fieldActionLabels } from '@/features/requests/labels'
import { missionTypeName } from '@/features/requests/missionTypes'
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
  values: number[]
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

const inRange = (day: string, now: Date, days: number, back = 0) =>
  !!day && day > vnDate(now, -days - back) && day <= vnDate(now, -back)

/** Số phiếu khách gửi trong kỳ nhiều hơn (dương) hay ít hơn (âm) kỳ liền trước cùng độ dài. */
export function sentChange(data: RequestsData, now: Date, days: number) {
  const sent = allTickets(data).map((ticket) => dayOf(ticket.submittedAt))
  const count = (back: number) => sent.filter((day) => inRange(day, now, days, back)).length
  return count(0) - count(days)
}

/** Ngày phiếu hết phải chờ: đã gửi kết quả, hoặc bị từ chối, hủy. Phiếu đang làm lại thì vẫn đang chờ. */
function answeredDay(ticket: Ticket) {
  if (ticket.status === 'REJECTED' || ticket.status === 'CANCELLED') return dayOf(ticket.updatedAt)
  if (ticket.status === 'RESOLVED' || ticket.status === 'CLOSED') return dayOf(resolvedAt(ticket) ?? ticket.updatedAt)
  return ''
}

/** Cuối mỗi ngày còn bao nhiêu phiếu khách đã gửi mà chưa có kết quả. */
export function waitingByDay(data: RequestsData, now: Date, days: number): DayCount[] {
  const spans = allTickets(data)
    .map((ticket) => ({ from: dayOf(ticket.submittedAt), to: answeredDay(ticket) }))
    .filter(({ from }) => from)
  return Array.from({ length: days }, (_, index) => {
    const day = vnDate(now, index - days + 1)
    return { day, values: [spans.filter(({ from, to }) => from <= day && !(to && to <= day)).length] }
  })
}

/** Phiếu khách gửi trong kỳ hiện đã ra sao. */
export function sentOutcome(data: RequestsData, now: Date, days: number) {
  const sent = allTickets(data).filter((ticket) => inRange(dayOf(ticket.submittedAt), now, days))
  const count = (status: TicketStatus) => sent.filter((ticket) => ticket.status === status).length
  const done = count('CLOSED')
  const rejected = count('REJECTED')
  const cancelled = count('CANCELLED')
  return { done, rejected, cancelled, open: sent.length - done - rejected - cancelled, total: sent.length }
}

export interface RankItem {
  label: string
  value: number
}

/** Nhiều nhất đứng đầu; quá `max` dòng thì gộp phần còn lại. */
function rank(labels: string[], max: number, rest: string): RankItem[] {
  const counts = new Map<string, number>()
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1)
  const sorted = [...counts]
    .map(([label, value]) => ({ label, value }))
    .toSorted((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'vi'))
  if (sorted.length <= max) return sorted
  const tail = sorted.slice(max - 1).reduce((sum, item) => sum + item.value, 0)
  return [...sorted.slice(0, max - 1), { label: rest, value: tail }]
}

/** Khách gửi phiếu để làm gì, trong kỳ. */
export function requestKinds(data: RequestsData, now: Date, days: number) {
  const sent = (ticket: Ticket) => inRange(dayOf(ticket.submittedAt), now, days)
  return rank(
    [
      ...staffMissionTickets(data)
        .filter(sent)
        .map(({ terms }) => missionTypeName(terms) || 'Chưa rõ loại'),
      ...staffFieldTickets(data)
        .filter(sent)
        .map(({ action }) => (action ? fieldActionLabels[action] : 'Chưa rõ loại')),
    ],
    5,
    'Loại khác',
  )
}

const dayMs = 86_400_000
const waits = [
  { label: 'Trong 1 ngày', under: 1 },
  { label: 'Từ 1 đến 3 ngày', under: 3 },
  { label: 'Từ 3 đến 7 ngày', under: 7 },
  { label: 'Hơn 7 ngày', under: Infinity },
]

/** Phiếu có kết quả trong kỳ đã mất bao lâu, tính từ lúc khách gửi tới lần gửi kết quả gần nhất. */
export function answerTimes(data: RequestsData, now: Date, days: number) {
  const spent = allTickets(data).flatMap((ticket) => {
    const end = resolvedAt(ticket)
    if (!end || !ticket.submittedAt || !inRange(dayOf(end), now, days)) return []
    return [(Date.parse(end) - Date.parse(ticket.submittedAt)) / dayMs]
  })
  return {
    average: spent.length ? spent.reduce((sum, value) => sum + value, 0) / spent.length : null,
    groups: waits.map(({ label, under }, index): RankItem => ({
      label,
      value: spent.filter((value) => value < under && value >= (waits[index - 1]?.under ?? -Infinity)).length,
    })),
  }
}

/** Phiếu đang mở nằm trong tay ai. Chưa ai nhận thì tách riêng để thấy ngay. */
export function openByHolder(data: RequestsData) {
  const open = allTickets(data).filter(({ status }) => status !== 'DRAFT' && !closedStatuses.includes(status))
  return rank(
    open.map((ticket) => (ticket.assignee === 'customer' ? 'Khách hàng' : (ticket.handler ?? 'Chưa ai nhận'))),
    6,
    'Người khác',
  )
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

const comingMissions = (data: RequestsData, now: Date) =>
  staffMissionTickets(data).filter(
    ({ status, terms }) =>
      awaitingFlight(status) && terms.date && terms.shift && shiftEnd(terms.date, terms.shift) > now.getTime(),
  )

/** Các cánh đồng có ca sắp tới, ca gần nhất đứng đầu. */
export const bookedFields = (data: RequestsData, now: Date) =>
  comingMissions(data, now)
    .toSorted((a, b) => shiftEnd(a.terms.date, a.terms.shift!) - shiftEnd(b.terms.date, b.terms.shift!))
    .flatMap(({ terms }) => terms.fieldId ?? [])

/** Số ca khách đặt trong những ngày tới, tách ca sáng và ca chiều; ca hôm nay đã hết thì bỏ. */
export function bookedShifts(data: RequestsData, now: Date, days = 7): DayCount[] {
  const coming = comingMissions(data, now)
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
