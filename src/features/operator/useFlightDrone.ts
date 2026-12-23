import { useFleet } from '@/store/fleetContext'
import type { FlightDrone } from './preflight'

/** Drone của chuyến bay kèm pin đang gắn và giới hạn trong UAV Profile. */
export function useFlightDrone(id: string): FlightDrone {
  const { getDrone, getProfile, batteriesOf } = useFleet()
  const drone = getDrone(id)
  const profile = drone && getProfile(drone.profileId)
  return {
    name: drone?.name ?? id,
    model: profile?.model ?? 'Chưa rõ loại',
    batteries: batteriesOf(id).map((battery) => battery.code),
    maxFlightTimeMin: profile?.maxFlightTimeMin ?? 15,
    maxWindMs: profile?.maxWindMs ?? 6,
    minTempC: profile?.minTempC ?? 0,
    maxTempC: profile?.maxTempC ?? 45,
  }
}
