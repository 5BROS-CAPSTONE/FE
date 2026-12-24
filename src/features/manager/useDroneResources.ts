import { useFleetWork } from '@/features/fleet/useFleetWork'
import type { DroneResource } from './planning'

/** Đội drone chưa ngưng sử dụng, kèm lý do chưa dùng được nếu có. */
export function useDroneResources(): DroneResource[] {
  const { drones, getProfile } = useFleetWork()
  return drones
    .filter((drone) => drone.status !== 'retired')
    .map((drone) => {
      const profile = getProfile(drone.profileId)
      return {
        id: drone.id,
        name: drone.name,
        serial: drone.serial,
        model: profile?.model ?? 'Chưa rõ loại',
        maxFlightTimeMin: profile?.maxFlightTimeMin ?? 15,
        problem:
          drone.status === 'in-mission'
            ? 'Đang bay'
            : drone.status === 'unavailable'
              ? (drone.unavailableReason ?? 'Không khả dụng')
              : '',
      }
    })
}
