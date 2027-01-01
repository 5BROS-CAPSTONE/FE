import { useFleetWork } from '@/features/fleet/useFleetWork'
import { slotText } from '@/features/manager/planning'
import { formatMoment } from '@/features/requests/dates'
import { flightStatusLabels } from '@/features/requests/labels'
import type { Drone } from '@/types'

export interface DroneFlight {
  code: string
  number: number
  when: string
  status: string
}

/** Các nhiệm vụ đang giữ chỗ một drone, cùng một dạng cho dữ liệu mẫu và dữ liệu từ máy chủ. */
export function useDroneFlights() {
  const { held } = useFleetWork()
  return (drone: Drone): DroneFlight[] =>
    drone.reservations
      ? drone.reservations.map((item) => ({
          code: item.ticketCode,
          number: item.attemptNo,
          when: `${formatMoment(item.startsAt)} – ${formatMoment(item.endsAt)}`,
          status: flightStatusLabels[item.status as keyof typeof flightStatusLabels] ?? item.status,
        }))
      : held(drone.id).map(({ ticket, log }) => ({
          code: ticket.code,
          number: log.number,
          when: slotText(log),
          status: flightStatusLabels[log.status],
        }))
}
