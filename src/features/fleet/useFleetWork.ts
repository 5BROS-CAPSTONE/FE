import { useRequests } from '@/features/requests/requestsContext'
import type { Actor } from '@/features/requests/ticketRules'
import type { RequestsData } from '@/features/requests/types'
import { useFleet } from '@/store/fleetContext'
import type { Drone } from '@/types'
import type { FleetActor, FleetData } from './fleetRules'
import { heldFlights } from './flightImpact'

/**
 * Đội drone nhìn cùng lịch bay: drone đang bay là drone có chuyến đang diễn ra, và thao tác nào
 * làm đổi drone thì sửa luôn các chuyến bị ảnh hưởng.
 */
export function useFleetWork() {
  const fleet = useFleet()
  const { data, userName, run } = useRequests()
  const flying = data.missionTickets
    .flatMap((ticket) => ticket.logs)
    .filter((log) => log.status === 'IN_FLIGHT')
    .map((log) => log.droneId)
  const live = (drone: Drone): Drone =>
    flying.includes(drone.id) && drone.status !== 'retired' ? { ...drone, status: 'in-mission' } : drone

  /** Trả câu lỗi, hoặc null khi xong. `impact` sửa lịch bay hoặc trạm sau khi đội drone đã lưu. */
  const act = <T>(
    action: (draft: FleetData, actor: FleetActor) => T,
    success: string,
    impact?: (draft: RequestsData, actor: Actor, value: T) => void,
    onDone?: (value: T) => void,
  ): string | null => {
    const result = fleet.apply(
      (draft) => action(draft, { name: userName, now: new Date().toISOString(), flying }),
      success,
    )
    if (!result.ok) return result.error
    const linked = impact && run((draft, actor) => impact(draft, actor, result.value))
    if (linked && !linked.ok) return linked.error
    onDone?.(result.value)
    return null
  }

  return {
    fleet: fleet.data,
    requests: data,
    flying,
    drones: fleet.drones.map(live),
    getProfile: fleet.getProfile,
    getDrone: (id: string) => {
      const drone = fleet.getDrone(id)
      return drone && live(drone)
    },
    held: (droneId: string) => heldFlights(data, droneId),
    act,
  }
}
