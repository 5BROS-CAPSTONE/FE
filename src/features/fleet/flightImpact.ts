import { allLogs, markForReview, type ScheduledLog } from '@/features/manager/planning'
import { formatDay } from '@/features/requests/dates'
import type { Actor } from '@/features/requests/ticketRules'
import type { RequestsData } from '@/features/requests/types'

const startOf = ({ log }: ScheduledLog) => `${log.date} ${log.start}`

/** Chuyến đang giữ chỗ drone, gần nhất trước: đang bay, hoặc đã xếp lịch mà drone chưa bị trả lại. */
export const heldFlights = (data: RequestsData, droneId: string) =>
  allLogs(data)
    .filter(
      ({ log }) =>
        log.droneId === droneId && (log.status === 'IN_FLIGHT' || (log.status === 'PLANNED' && !log.released)),
    )
    .toSorted((a, b) => startOf(a).localeCompare(startOf(b)))

/** Chuyến chưa bay sẽ bị ảnh hưởng khi các drone này thay đổi. */
export const plannedFlights = (data: RequestsData, droneIds: string[]) =>
  droneIds.flatMap((id) => heldFlights(data, id)).filter(({ log }) => log.status === 'PLANNED')

export const flightText = ({ ticket, log }: ScheduledLog) =>
  `${ticket.code} · ${formatDay(log.date)}, ${log.start} · Lần ${log.number}`

/** Drone vẫn dùng được nhưng thông số đã đổi: giữ drone, báo Manager xem lại kế hoạch. */
export const reviewFlights = (data: RequestsData, actor: Actor, droneIds: string[], reason: string) =>
  markForReview(data, actor, plannedFlights(data, droneIds), reason)

/** Drone không dùng được nữa: trả drone và báo Manager chọn drone khác. */
export function releaseFlights(data: RequestsData, actor: Actor, droneId: string, reason: string) {
  const flights = plannedFlights(data, [droneId])
  markForReview(data, actor, flights, `${reason} Cần chọn drone khác.`)
  for (const { log } of flights) log.released = true
}
