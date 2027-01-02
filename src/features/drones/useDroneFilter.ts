import { fleetOrder } from '@/features/fleet/fleetOrder'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'

/** Bộ lọc drone trên địa chỉ: `matching` chưa xét trạng thái, `rows` là danh sách cuối. */
export function useDroneFilter() {
  const { drones, fleet } = useFleetWork()
  const { get } = useListParams()
  const [status, profileId, search] = [get('tinhTrang'), get('profile'), get('tim')]
  const keyword = search.trim().toLowerCase()
  const matching = drones.filter(
    (drone) =>
      (!profileId || drone.profileId === profileId) && `${drone.name} ${drone.serial}`.toLowerCase().includes(keyword),
  )
  const kept = new URLSearchParams(
    Object.entries({ tinhTrang: status, profile: profileId, tim: search }).filter(([, value]) => value),
  ).toString()
  return {
    status,
    profileId,
    search,
    query: kept && `?${kept}`,
    matching,
    rows: matching.filter((drone) => !status || drone.status === status).sort(fleetOrder(fleet.profiles).drones),
  }
}
