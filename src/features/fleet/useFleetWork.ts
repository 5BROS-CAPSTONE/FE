import { useRequests } from '@/features/requests/requestsContext'
import type { Actor } from '@/features/requests/ticketRules'
import type { RequestsData } from '@/features/requests/types'
import { useFleet } from '@/store/fleetContext'
import type { Drone } from '@/types'
import type { FleetCommand } from './fleetCommands'
import { errorMessage } from '@/auth/api'
import { heldFlights } from './flightImpact'

/**
 * Đội drone nhìn cùng lịch bay: drone đang bay là drone có chuyến đang diễn ra, và thao tác nào
 * làm đổi drone thì sửa luôn các chuyến bị ảnh hưởng.
 */
export function useFleetWork() {
  const fleet = useFleet()
  const { data, userName, run } = useRequests()
  const flying = fleet.send
    ? fleet.drones.filter((d) => d.status === 'in-mission').map((d) => d.id)
    : data.missionTickets
        .flatMap((ticket) => ticket.logs)
        .filter((log) => log.status === 'IN_FLIGHT')
        .map((log) => log.droneId)
  const live = (drone: Drone): Drone =>
    flying.includes(drone.id) && drone.status !== 'retired' ? { ...drone, status: 'in-mission' } : drone

  /** Trả câu lỗi, hoặc null khi xong. `impact` sửa lịch bay sau khi đội drone đã lưu. */
  const act = <T>(
    action: FleetCommand<T>,
    success: string,
    impact?: (draft: RequestsData, actor: Actor, value: T) => void,
    onDone?: (value: T) => void,
  ): string | null | Promise<string | null> => {
    if (fleet.send) {
      return fleet.send(action, success).then((value) => {
        onDone?.(value)
        return null
      }, errorMessage)
    }
    const result = fleet.apply(
      (draft) => action.demo(draft, { name: userName, now: new Date().toISOString(), flying }),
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
    remote: !!fleet.send,
    refreshing: !!fleet.refreshing,
    requests: data,
    flying,
    drones: fleet.drones.map(live),
    getProfile: fleet.getProfile,
    getDrone: (id: string) => {
      const drone = fleet.getDrone(id)
      return drone && live(drone)
    },
    held: (droneId: string) => (fleet.send ? [] : heldFlights(data, droneId)),
    act,
  }
}
