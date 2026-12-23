import { allLogs, markForReview, placeDrone, type ScheduledLog } from '@/features/manager/planning'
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

/** Drone ngưng sử dụng thì trả lại chỗ ở trạm. */
export function leaveStation(data: RequestsData, actor: Actor, drone: { id: string; name: string }) {
  const station = data.stations.find((item) => item.id === data.droneStations[drone.id])
  if (!station) return
  station.history.unshift({ at: actor.now, actor: actor.name, text: `Gỡ ${drone.name} khỏi trạm vì ngưng sử dụng.` })
  placeDrone(data, actor, drone.id, null)
}
